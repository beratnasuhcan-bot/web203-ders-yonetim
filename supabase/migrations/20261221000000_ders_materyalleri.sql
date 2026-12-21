-- =====================================================================
-- DERS MATERYALLERİ (ek bölüm)
-- Dersin öğretmeni (ve yönetici) derse slayt, PDF, sunum gibi dosyalar
-- yükler ve siler. Derse kayıtlı öğrenciler bu dosyaları görür ve indirir;
-- derse kayıtlı olmayan öğrenci ve başka dersin öğretmeni göremez.
-- Dosyalar private bir bucket'ta tutulur; tabloda yalnızca yolu saklanır.
-- =====================================================================

-- 1) TABLO -------------------------------------------------------------

create table public.ders_materyalleri (
  id              bigint generated always as identity primary key,
  ders_id         bigint not null references public.dersler (id) on delete cascade,
  baslik          text not null check (length(trim(baslik)) > 0),
  aciklama        text,
  dosya_yolu      text not null,
  yuklenme_tarihi timestamptz not null default now(),

  constraint ders_materyalleri_dosya_yolu_tekil unique (dosya_yolu),
  -- dosya dersin klasöründe olmalıdır: <ders_id>/<dosya>
  constraint ders_materyalleri_dosya_klasoru
    check (split_part(dosya_yolu, '/', 1) = ders_id::text)
);

create index ders_materyalleri_ders_id_idx on public.ders_materyalleri (ders_id);

alter table public.ders_materyalleri enable row level security;


-- 2) YARDIMCI FONKSİYON: Storage'daki dosya yolundan dersi bulur
--    ("12/1734…-hafta1.pdf" → 12). Yol bir ders numarasıyla başlamıyorsa null.

create function private.materyal_dersi(p_yol text)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_yol, '/', 1) ~ '^[0-9]{1,18}$' then split_part(p_yol, '/', 1)::bigint
  end
$$;

revoke execute on function private.materyal_dersi(text) from public, anon;
grant execute on function private.materyal_dersi(text) to authenticated;


-- 3) YETKİLER (yeni tablolar Data API'ye kendiliğinden açılmaz) ---------

revoke all on public.ders_materyalleri from anon, authenticated;
grant select, delete on public.ders_materyalleri to authenticated;
grant insert (ders_id, baslik, aciklama, dosya_yolu) on public.ders_materyalleri to authenticated;


-- 4) RLS POLİTİKALARI ---------------------------------------------------

create policy "Öğretmen kendi derslerinin materyallerini görür"
on public.ders_materyalleri
for select
to authenticated
using (private.dersin_ogretmeni_mi(ders_id));

create policy "Öğrenci kayıtlı olduğu derslerin materyallerini görür"
on public.ders_materyalleri
for select
to authenticated
using (private.derse_kayitli_mi(ders_id));

create policy "Yönetici bütün materyalleri görür"
on public.ders_materyalleri
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

create policy "Öğretmen ve yönetici derse materyal ekler"
on public.ders_materyalleri
for insert
to authenticated
with check (
  (private.dersin_ogretmeni_mi(ders_id) or (select public.rolum()) = 'yonetici')
  -- dosya gerçekten yüklenmiş olmalıdır
  and exists (
    select 1 from storage.objects o
    where o.bucket_id = 'ders-materyalleri' and o.name = dosya_yolu
  )
);

create policy "Öğretmen ve yönetici materyal siler"
on public.ders_materyalleri
for delete
to authenticated
using (private.dersin_ogretmeni_mi(ders_id) or (select public.rolum()) = 'yonetici');


-- 5) DOSYALAR: private bucket (PDF, sunum, Word; en fazla 20 MB) --------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ders-materyalleri', 'ders-materyalleri', false, 20971520,
  array[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Öğretmen ve yönetici ders klasörüne materyal yükler"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'ders-materyalleri'
  and (
    private.dersin_ogretmeni_mi(private.materyal_dersi(name))
    or ((select public.rolum()) = 'yonetici' and private.materyal_dersi(name) is not null)
  )
);

create policy "Dersin öğretmeni ve kayıtlı öğrencileri materyali açar"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'ders-materyalleri'
  and (
    private.dersin_ogretmeni_mi(private.materyal_dersi(name))
    or private.derse_kayitli_mi(private.materyal_dersi(name))
    or (select public.rolum()) = 'yonetici'
  )
);

create policy "Öğretmen ve yönetici materyal dosyasını siler"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'ders-materyalleri'
  and (
    private.dersin_ogretmeni_mi(private.materyal_dersi(name))
    or (select public.rolum()) = 'yonetici'
  )
);
