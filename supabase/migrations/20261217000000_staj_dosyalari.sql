-- =====================================================================
-- STAJ DOSYALARI (ek sayfa)
-- Öğrenci staj belgelerini (başvuru formu, staj defteri, staj raporu…)
-- PDF olarak yükler. Yönetici bütün öğrencilerin dosyalarını görür,
-- açar ve onaylar / reddeder. Öğretmenin bu dosyalara erişimi yoktur.
-- Dosyalar private bir bucket'ta tutulur; tabloda yalnızca yolu saklanır.
-- =====================================================================

-- 1) TABLO -------------------------------------------------------------

create table public.staj_dosyalari (
  id               bigint generated always as identity primary key,
  ogrenci_id       uuid not null references public.kullanicilar (id) on delete cascade,
  tur              text not null
                   check (tur in ('basvuru_formu', 'staj_defteri', 'staj_raporu',
                                  'degerlendirme_formu', 'diger')),
  aciklama         text,
  dosya_yolu       text not null,
  durum            text not null default 'bekliyor'
                   check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  yonetici_notu    text,
  yuklenme_tarihi  timestamptz not null default now(),
  incelenme_tarihi timestamptz,

  constraint staj_dosyalari_dosya_yolu_tekil unique (dosya_yolu),
  -- dosya öğrencinin kendi klasöründe olmalıdır: <ogrenci_id>/<dosya>
  constraint staj_dosyalari_dosya_klasoru
    check (split_part(dosya_yolu, '/', 1) = ogrenci_id::text)
);

create index staj_dosyalari_ogrenci_id_idx on public.staj_dosyalari (ogrenci_id);

alter table public.staj_dosyalari enable row level security;


-- 2) TETİKLEYİCİ: yeni dosya her zaman "bekliyor" olarak başlar;
--    yönetici durumu değiştirince inceleme zamanı yazılır.

create or replace function public.staj_dosyasi_kontrol()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.durum := 'bekliyor';
    new.yonetici_notu := null;
    new.incelenme_tarihi := null;
    new.yuklenme_tarihi := now();
  elsif new.durum is distinct from old.durum or new.yonetici_notu is distinct from old.yonetici_notu then
    new.incelenme_tarihi := now();
  end if;
  return new;
end;
$$;

create trigger staj_dosyasi_kontrol
before insert or update on public.staj_dosyalari
for each row execute function public.staj_dosyasi_kontrol();

revoke execute on function public.staj_dosyasi_kontrol() from public, anon, authenticated;


-- 3) YETKİLER (yeni tablolar Data API'ye kendiliğinden açılmaz) ---------

revoke all on public.staj_dosyalari from anon, authenticated;
grant select, delete on public.staj_dosyalari to authenticated;
grant insert (ogrenci_id, tur, aciklama, dosya_yolu) on public.staj_dosyalari to authenticated;
grant update (durum, yonetici_notu) on public.staj_dosyalari to authenticated;


-- 4) RLS POLİTİKALARI ---------------------------------------------------

create policy "Öğrenci kendi staj dosyalarını görür"
on public.staj_dosyalari
for select
to authenticated
using (ogrenci_id = (select auth.uid()));

create policy "Yönetici bütün staj dosyalarını görür"
on public.staj_dosyalari
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

create policy "Öğrenci kendi adına staj dosyası ekler"
on public.staj_dosyalari
for insert
to authenticated
with check (
  (select public.rolum()) = 'ogrenci'
  and ogrenci_id = (select auth.uid())
  -- dosya gerçekten yüklenmiş olmalıdır (öğrenci kendi dosyasını görebilir)
  and exists (
    select 1 from storage.objects o
    where o.bucket_id = 'staj-dosyalari' and o.name = dosya_yolu
  )
);

create policy "Öğrenci incelenmemiş staj dosyasını siler"
on public.staj_dosyalari
for delete
to authenticated
using (ogrenci_id = (select auth.uid()) and durum = 'bekliyor');

create policy "Yönetici staj dosyalarını inceler"
on public.staj_dosyalari
for update
to authenticated
using ((select public.rolum()) = 'yonetici')
with check ((select public.rolum()) = 'yonetici');


-- 5) DOSYALAR: private bucket (yalnızca PDF, en fazla 10 MB) -----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staj-dosyalari', 'staj-dosyalari', false, 10485760, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Öğrenci kendi klasörüne staj dosyası yükler"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'staj-dosyalari'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.rolum()) = 'ogrenci'
);

create policy "Öğrenci kendi staj dosyalarını açar"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'staj-dosyalari'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Yönetici bütün staj dosyalarını açar"
on storage.objects
for select
to authenticated
using (bucket_id = 'staj-dosyalari' and (select public.rolum()) = 'yonetici');

-- İncelenmiş (onaylanmış / reddedilmiş) bir dosyanın kaydı durduğu sürece
-- öğrenci o dosyayı silemez.
create policy "Öğrenci incelenmemiş staj dosyasını kaldırır"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'staj-dosyalari'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.staj_dosyalari s
    where s.dosya_yolu = name and s.durum <> 'bekliyor'
  )
);
