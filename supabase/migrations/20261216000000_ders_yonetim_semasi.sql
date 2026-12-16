-- =====================================================================
--  WEB 203 – Ders Yönetim Sistemi (Final projesi)
--  Tablolar, kısıtlar, tetikleyiciler, izinler (grant), satır güvenliği
--  (RLS) kuralları ve Storage (dosya) kuralları.
--
--  Bu dosyanın tamamı Supabase'te SQL Editor'a yapıştırılıp bir kez
--  Run ile çalıştırılır.
-- =====================================================================


-- =====================================================================
-- 1) TABLOLAR VE KISITLAR
-- =====================================================================

-- Her Supabase Auth hesabına karşılık gelen kullanıcı profili.
-- E-posta ve şifreyi Supabase kendisi tutar (auth.users); burada ad,
-- soyad ve rol durur. Rol hesap açılırken her zaman 'ogrenci' olur.
create table public.kullanicilar (
  id uuid primary key references auth.users (id) on delete cascade,
  ad text not null check (length(trim(ad)) > 0),
  soyad text not null check (length(trim(soyad)) > 0),
  rol text not null default 'ogrenci' check (rol in ('ogrenci', 'ogretmen', 'yonetici')),
  olusturulma timestamptz not null default now()
);

-- Dersler ve her derse atanmış öğretmen.
-- Kural 1: Her dersin bir öğretmeni olmalıdır -> ogretmen_id NOT NULL.
-- on delete restrict: dersi olan öğretmenin hesabı silinemez; ders
-- öğretmensiz kalmaz.
create table public.dersler (
  id bigint generated always as identity primary key,
  kod text not null unique check (length(trim(kod)) > 0),
  ad text not null check (length(trim(ad)) > 0),
  aciklama text,
  ogretmen_id uuid not null references public.kullanicilar (id) on delete restrict,
  olusturulma timestamptz not null default now()
);

-- Öğrencilerin ders kayıtları.
-- Kural 2: Bir öğrencinin aynı ders için en fazla bir kaydı -> unique.
create table public.kayitlar (
  id bigint generated always as identity primary key,
  ogrenci_id uuid not null references public.kullanicilar (id) on delete cascade,
  ders_id bigint not null references public.dersler (id) on delete cascade,
  kayit_tarihi timestamptz not null default now(),
  constraint kayitlar_ogrenci_ders_tekil unique (ogrenci_id, ders_id)
);

-- Derslere verilen ödevler.
-- Kural 3: Her ödev bir derse ait (ders_id NOT NULL); başlık ve son
-- teslim tarihi boş bırakılamaz.
create table public.odevler (
  id bigint generated always as identity primary key,
  ders_id bigint not null references public.dersler (id) on delete cascade,
  baslik text not null check (length(trim(baslik)) > 0),
  aciklama text,
  son_teslim timestamptz not null,
  olusturulma timestamptz not null default now()
);

-- Öğrencilerin ödev teslimleri, eklenen dosyanın yolu ve puanlar.
-- Kural 4: Bir öğrencinin aynı ödev için en fazla bir teslimi -> unique.
-- Kural 5: Puan 0-100 arası (dahil) -> check; oluşturulurken boş
--          olması 3. bölümdeki tetikleyiciyle sağlanır.
-- Dosyanın kendisi Storage'da durur; burada yalnızca yolu saklanır.
create table public.teslimler (
  id bigint generated always as identity primary key,
  odev_id bigint not null references public.odevler (id) on delete cascade,
  ogrenci_id uuid not null references public.kullanicilar (id) on delete cascade,
  metin text,
  baglanti text,
  dosya_yolu text,
  puan integer check (puan between 0 and 100),
  teslim_tarihi timestamptz not null default now(),
  puanlanma_tarihi timestamptz,
  constraint teslimler_odev_ogrenci_tekil unique (odev_id, ogrenci_id),
  -- teslim metin veya bağlantı içermelidir
  constraint teslimler_metin_veya_baglanti check (
    nullif(trim(metin), '') is not null or nullif(trim(baglanti), '') is not null
  ),
  constraint teslimler_baglanti_bicimi check (baglanti is null or baglanti ~* '^https?://')
);

-- Sık kullanılan sorgular için indeksler
create index dersler_ogretmen_idx on public.dersler (ogretmen_id);
create index kayitlar_ders_idx on public.kayitlar (ders_id);
create index odevler_ders_idx on public.odevler (ders_id);
create index teslimler_ogrenci_idx on public.teslimler (ogrenci_id);
create index teslimler_dosya_idx on public.teslimler (dosya_yolu);


-- =====================================================================
-- 2) ROLÜ VEREN FONKSİYON VE YARDIMCI FONKSİYONLAR
--    security definer: fonksiyon onu yazanın (postgres) yetkisiyle
--    çalışır; içindeki sorguda kural çalışmaz. Böylece bir tablonun
--    kuralı kendi tablosunu (ya da onu okuyan başka bir tabloyu)
--    okuduğunda "infinite recursion" hatası çıkmaz.
-- =====================================================================

-- Sorguyu gönderen kullanıcının rolü
create function public.rolum()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select rol from public.kullanicilar where id = (select auth.uid())
$$;

-- Aşağıdaki yardımcılar "private" şemasında durur. Bu şema Supabase'in
-- Data API'sine açık değildir; fonksiyonlar sayfadan çağrılamaz,
-- yalnızca kuralların içinde kullanılır.
create schema private;
grant usage on schema private to authenticated;

-- Sorguyu gönderen, bu dersin ŞU ANDA atanmış öğretmeni mi?
create function private.dersin_ogretmeni_mi(p_ders_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.rolum() = 'ogretmen' and exists (
    select 1 from public.dersler d
    where d.id = p_ders_id and d.ogretmen_id = (select auth.uid())
  )
$$;

-- Sorguyu gönderen bu derse kayıtlı mı?
create function private.derse_kayitli_mi(p_ders_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kayitlar k
    where k.ders_id = p_ders_id and k.ogrenci_id = (select auth.uid())
  )
$$;

-- Ödevin ait olduğu ders
create function private.odevin_dersi(p_odev_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select ders_id from public.odevler where id = p_odev_id
$$;

-- Sorguyu gönderen bu ödeve teslim yapmış mı?
create function private.odeve_teslim_yapti_mi(p_odev_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.teslimler t
    where t.odev_id = p_odev_id and t.ogrenci_id = (select auth.uid())
  )
$$;

-- Öğretmen bu öğrencinin adını ve rolünü görebilir mi? Öğrenci,
-- öğretmenin derslerinden birine kayıtlıysa (ya da kaydı silinmeden önce
-- o derse teslim yapmışsa; teslim listesinde adı görünsün diye) evet.
create function private.ogretmenin_ogrencisi_mi(p_ogrenci_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.kayitlar k
    join public.dersler d on d.id = k.ders_id
    where k.ogrenci_id = p_ogrenci_id and d.ogretmen_id = (select auth.uid())
  ) or exists (
    select 1
    from public.teslimler t
    join public.odevler o on o.id = t.odev_id
    join public.dersler d on d.id = o.ders_id
    where t.ogrenci_id = p_ogrenci_id and d.ogretmen_id = (select auth.uid())
  )
$$;

-- Storage: öğrenci bu yola dosya yükleyebilir mi?
-- Yol: <kullanici_id>/<odev_id>/<dosya_adi>
-- Klasör kendisinin olmalı, ödevin dersine kayıtlı olmalı ve o ödeve
-- henüz teslim yapmamış olmalı.
create function private.dosya_yuklenebilir_mi(p_yol text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parcalar text[] := string_to_array(p_yol, '/');
  v_odev_id bigint;
begin
  if public.rolum() is distinct from 'ogrenci'
     or array_length(parcalar, 1) <> 3
     or parcalar[1] <> (select auth.uid())::text
     or parcalar[2] !~ '^[0-9]{1,18}$'
     or length(parcalar[3]) = 0 then
    return false;
  end if;
  v_odev_id := parcalar[2]::bigint;
  return coalesce(private.derse_kayitli_mi(private.odevin_dersi(v_odev_id)), false)
     and not private.odeve_teslim_yapti_mi(v_odev_id);
end;
$$;

-- Storage: öğretmen bu dosyayı görebilir mi? (kendi dersindeki bir
-- teslime eklenmiş dosyaysa)
create function private.ogretmen_dosyayi_gorebilir_mi(p_yol text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.rolum() = 'ogretmen' and exists (
    select 1
    from public.teslimler t
    join public.odevler o on o.id = t.odev_id
    join public.dersler d on d.id = o.ders_id
    where t.dosya_yolu = p_yol and d.ogretmen_id = (select auth.uid())
  )
$$;

-- Teslime yazılan dosya yolu geçerli mi? Boş olabilir; doluysa
-- öğrencinin bu ödev klasöründe gerçekten yüklenmiş bir dosya olmalı.
create function private.teslim_dosya_yolu_gecerli_mi(p_yol text, p_odev_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_yol is null or (
    starts_with(p_yol, (select auth.uid())::text || '/' || p_odev_id::text || '/')
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'teslim-dosyalari' and o.name = p_yol
    )
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;


-- =====================================================================
-- 3) TETİKLEYİCİLER
-- =====================================================================

-- 3.1 Hesap açılınca kullanicilar'a öğrenci rolüyle satır eklenir.
-- Rol, kayıt formundan gelen veriden okunmaz; kimse kendini öğretmen
-- ya da yönetici yapamaz.
create function public.yeni_kullanici()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.kullanicilar (id, ad, soyad, rol)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'ad'), ''), 'Adsız'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'soyad'), ''), 'Kullanıcı'),
    'ogrenci'
  );
  return new;
end;
$$;

create trigger kullanici_acildi
after insert on auth.users
for each row execute function public.yeni_kullanici();

-- 3.2 Rol değişikliği kuralları
create function public.rol_degisikligi_kontrol()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rol is distinct from old.rol then
    -- Supabase panelinden (SQL Editor / Table Editor) yapılan
    -- değişiklikte auth.uid() boştur; ilk yönetici böyle atanır.
    if (select auth.uid()) is not null and public.rolum() is distinct from 'yonetici' then
      raise exception 'Rolleri yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
    if old.rol = 'ogretmen' and exists (select 1 from public.dersler where ogretmen_id = old.id) then
      raise exception 'Bu öğretmene atanmış dersler var. Önce bu derslere başka bir öğretmen atayın.';
    end if;
    if old.rol = 'ogrenci' and exists (select 1 from public.kayitlar where ogrenci_id = old.id) then
      raise exception 'Bu öğrencinin ders kayıtları var. Önce kayıtlarını silin.';
    end if;
    if old.rol = 'yonetici' and not exists (
      select 1 from public.kullanicilar where rol = 'yonetici' and id <> old.id
    ) then
      raise exception 'Sistemde en az bir yönetici kalmalıdır.';
    end if;
  end if;
  return new;
end;
$$;

create trigger kullanicilar_rol_kontrol
before update on public.kullanicilar
for each row execute function public.rol_degisikligi_kontrol();

-- 3.3 Derse yalnızca öğretmen rolündeki kullanıcı atanır; dersin
-- öğretmenini yalnızca yönetici değiştirir.
create function public.ders_ogretmen_kontrol()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Öğretmeni boş bırakılan dersi NOT NULL kısıtı reddeder (Kural 1).
  if new.ogretmen_id is null then
    return new;
  end if;
  if not exists (
    select 1 from public.kullanicilar where id = new.ogretmen_id and rol = 'ogretmen'
  ) then
    raise exception 'Derse yalnızca öğretmen rolündeki bir kullanıcı atanabilir.';
  end if;
  if tg_op = 'UPDATE'
     and new.ogretmen_id is distinct from old.ogretmen_id
     and (select auth.uid()) is not null
     and public.rolum() is distinct from 'yonetici' then
    raise exception 'Dersin öğretmenini yalnızca yönetici değiştirebilir.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger dersler_ogretmen_kontrol
before insert or update on public.dersler
for each row execute function public.ders_ogretmen_kontrol();

-- 3.4 Derse yalnızca öğrenci rolündeki kullanıcı kaydedilir.
create function public.kayit_ogrenci_kontrol()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.kullanicilar where id = new.ogrenci_id and rol = 'ogrenci'
  ) then
    raise exception 'Derse yalnızca öğrenci rolündeki bir kullanıcı kaydedilebilir.';
  end if;
  return new;
end;
$$;

create trigger kayitlar_ogrenci_kontrol
before insert or update on public.kayitlar
for each row execute function public.kayit_ogrenci_kontrol();

-- 3.5 Kural 5: Teslim oluşturulurken puan boş olmalıdır. Teslim zamanı
-- sunucunun saatiyle yazılır. Son tarih denetlenmez: geç teslim kabul
-- edilir (arayüzde "Geç teslim" diye işaretlenir).
create function public.teslim_olusturma_kontrol()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.puan is not null or new.puanlanma_tarihi is not null then
    raise exception 'Teslim oluşturulurken puan boş olmalıdır.';
  end if;
  new.teslim_tarihi := now();
  return new;
end;
$$;

create trigger teslimler_olusturma_kontrol
before insert on public.teslimler
for each row execute function public.teslim_olusturma_kontrol();

-- 3.6 Puan verildiğinde puanlanma zamanı yazılır.
create function public.teslim_puanlama_zamani()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.puan is distinct from old.puan then
    new.puanlanma_tarihi := case when new.puan is null then null else now() end;
  end if;
  return new;
end;
$$;

create trigger teslimler_puanlama_zamani
before update on public.teslimler
for each row execute function public.teslim_puanlama_zamani();


-- =====================================================================
-- 4) İZİNLER (GRANT)
--    anon (giriş yapmamış ziyaretçi) hiçbir tabloya erişemez.
--    authenticated yalnızca bir role izin verilen komutları alır;
--    kimseye izin verilmeyen işlem (ör. teslim silmek) veritabanında
--    "permission denied" hatasıyla reddedilir. Hangi satırların
--    etkileneceğine 5. bölümdeki kurallar karar verir.
-- =====================================================================

revoke all on public.kullanicilar, public.dersler, public.kayitlar,
  public.odevler, public.teslimler from anon, authenticated;

grant select on public.kullanicilar to authenticated;
grant update (rol) on public.kullanicilar to authenticated;          -- yalnızca rol sütunu

grant select, insert on public.dersler to authenticated;
grant update (kod, ad, aciklama, ogretmen_id) on public.dersler to authenticated;

grant select, insert, delete on public.kayitlar to authenticated;

grant select, insert on public.odevler to authenticated;

grant select on public.teslimler to authenticated;
grant insert (odev_id, ogrenci_id, metin, baglanti, dosya_yolu, puan) on public.teslimler to authenticated;
grant update (puan) on public.teslimler to authenticated;            -- yalnızca puan sütunu


-- =====================================================================
-- 5) SATIR GÜVENLİĞİ (RLS) VE KURALLAR
--    Aynı komutun kuralları "or" ile birleşir: satır, kurallardan biri
--    açarsa görünür.
-- =====================================================================

alter table public.kullanicilar enable row level security;
alter table public.dersler enable row level security;
alter table public.kayitlar enable row level security;
alter table public.odevler enable row level security;
alter table public.teslimler enable row level security;

-- ---------------------------------------------------------------------
-- kullanicilar
-- ---------------------------------------------------------------------
create policy "Kullanıcı kendi satırını okur"
on public.kullanicilar
for select
to authenticated
using ((select auth.uid()) = id);

create policy "Öğrenci ve öğretmen öğretmenleri görür"
on public.kullanicilar
for select
to authenticated
using (rol = 'ogretmen');

create policy "Öğretmen kendi derslerindeki öğrencileri görür"
on public.kullanicilar
for select
to authenticated
using ((select public.rolum()) = 'ogretmen' and private.ogretmenin_ogrencisi_mi(id));

create policy "Yönetici bütün kullanıcıları görür"
on public.kullanicilar
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

-- Öğrenci ve öğretmen kendi rolünü değiştiremez: update kuralı yalnızca
-- yöneticiye açık (ayrıca grant yalnızca rol sütununa).
create policy "Yönetici rolleri değiştirir"
on public.kullanicilar
for update
to authenticated
using ((select public.rolum()) = 'yonetici')
with check ((select public.rolum()) = 'yonetici');

-- ---------------------------------------------------------------------
-- dersler
-- ---------------------------------------------------------------------
create policy "Herkes dersleri görür"
on public.dersler
for select
to authenticated
using (true);

create policy "Öğretmen kendi adına ders açar"
on public.dersler
for insert
to authenticated
with check ((select public.rolum()) = 'ogretmen' and ogretmen_id = (select auth.uid()));

create policy "Yönetici ders açar ve öğretmen atar"
on public.dersler
for insert
to authenticated
with check ((select public.rolum()) = 'yonetici');

-- with check: güncellenen satırın öğretmeni yine kendisi olmalı;
-- öğretmen dersin öğretmenini değiştiremez.
create policy "Öğretmen kendi dersinin bilgilerini günceller"
on public.dersler
for update
to authenticated
using ((select public.rolum()) = 'ogretmen' and ogretmen_id = (select auth.uid()))
with check ((select public.rolum()) = 'ogretmen' and ogretmen_id = (select auth.uid()));

create policy "Yönetici dersleri günceller ve öğretmen değiştirir"
on public.dersler
for update
to authenticated
using ((select public.rolum()) = 'yonetici')
with check ((select public.rolum()) = 'yonetici');

-- ---------------------------------------------------------------------
-- kayitlar
-- ---------------------------------------------------------------------
create policy "Öğrenci kendi kayıtlarını görür"
on public.kayitlar
for select
to authenticated
using (ogrenci_id = (select auth.uid()));

create policy "Öğretmen kendi derslerinin kayıtlarını görür"
on public.kayitlar
for select
to authenticated
using ((select public.rolum()) = 'ogretmen' and exists (
  select 1 from public.dersler d
  where d.id = kayitlar.ders_id and d.ogretmen_id = (select auth.uid())
));

create policy "Yönetici bütün kayıtları görür"
on public.kayitlar
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

create policy "Öğrenci yalnızca kendisini kaydeder"
on public.kayitlar
for insert
to authenticated
with check ((select public.rolum()) = 'ogrenci' and ogrenci_id = (select auth.uid()));

create policy "Yönetici öğrenciyi derse kaydeder"
on public.kayitlar
for insert
to authenticated
with check ((select public.rolum()) = 'yonetici');

create policy "Yönetici ders kaydını siler"
on public.kayitlar
for delete
to authenticated
using ((select public.rolum()) = 'yonetici');

-- ---------------------------------------------------------------------
-- odevler
-- ---------------------------------------------------------------------
create policy "Öğrenci kayıtlı olduğu derslerin ödevlerini görür"
on public.odevler
for select
to authenticated
using ((select public.rolum()) = 'ogrenci' and exists (
  select 1 from public.kayitlar k
  where k.ders_id = odevler.ders_id and k.ogrenci_id = (select auth.uid())
));

-- Kaydı silinen öğrenci, teslim yaptığı ödevi (adını, puanını) görmeye
-- devam eder; teslim yapmadığı ödevleri göremez.
create policy "Öğrenci teslim yaptığı ödevleri görür"
on public.odevler
for select
to authenticated
using (private.odeve_teslim_yapti_mi(id));

create policy "Öğretmen kendi derslerinin ödevlerini görür"
on public.odevler
for select
to authenticated
using ((select public.rolum()) = 'ogretmen' and exists (
  select 1 from public.dersler d
  where d.id = odevler.ders_id and d.ogretmen_id = (select auth.uid())
));

create policy "Yönetici bütün ödevleri görür"
on public.odevler
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

create policy "Öğretmen kendi derslerine ödev ekler"
on public.odevler
for insert
to authenticated
with check ((select public.rolum()) = 'ogretmen' and exists (
  select 1 from public.dersler d
  where d.id = odevler.ders_id and d.ogretmen_id = (select auth.uid())
));

-- ---------------------------------------------------------------------
-- teslimler
-- ---------------------------------------------------------------------
create policy "Öğrenci kendi teslimlerini görür"
on public.teslimler
for select
to authenticated
using (ogrenci_id = (select auth.uid()));

create policy "Öğretmen kendi derslerindeki teslimleri görür"
on public.teslimler
for select
to authenticated
using (private.dersin_ogretmeni_mi(private.odevin_dersi(odev_id)));

create policy "Yönetici bütün teslimleri görür"
on public.teslimler
for select
to authenticated
using ((select public.rolum()) = 'yonetici');

-- Yalnızca kayıtlı olduğu derslerin ödevlerine, kendi adına ve puanı
-- boş olarak teslim ekler. Dosya yolu doluysa kendi yüklediği dosya olmalı.
create policy "Öğrenci kayıtlı olduğu derslerin ödevlerine teslim ekler"
on public.teslimler
for insert
to authenticated
with check (
  (select public.rolum()) = 'ogrenci'
  and ogrenci_id = (select auth.uid())
  and puan is null
  and private.derse_kayitli_mi(private.odevin_dersi(odev_id))
  and private.teslim_dosya_yolu_gecerli_mi(dosya_yolu, odev_id)
);

-- Öğretmen kendi derslerindeki teslimlere puan verir (grant yalnızca puan sütununa).
create policy "Öğretmen kendi derslerindeki teslimleri puanlar"
on public.teslimler
for update
to authenticated
using (private.dersin_ogretmeni_mi(private.odevin_dersi(odev_id)))
with check (private.dersin_ogretmeni_mi(private.odevin_dersi(odev_id)));


-- =====================================================================
-- 6) DOSYALAR: herkese açık olmayan (private) bucket ve
--    storage.objects kuralları
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('teslim-dosyalari', 'teslim-dosyalari', false, 10485760)  -- 10 MB
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy "Öğrenci kendi teslimine dosya yükler"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'teslim-dosyalari' and private.dosya_yuklenebilir_mi(name));

create policy "Öğrenci kendi dosyalarını görür"
on storage.objects
for select
to authenticated
using (bucket_id = 'teslim-dosyalari' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Öğretmen kendi derslerindeki teslimlerin dosyalarını görür"
on storage.objects
for select
to authenticated
using (bucket_id = 'teslim-dosyalari' and private.ogretmen_dosyayi_gorebilir_mi(name));

create policy "Yönetici bütün dosyaları görür"
on storage.objects
for select
to authenticated
using (bucket_id = 'teslim-dosyalari' and (select public.rolum()) = 'yonetici');

-- Güncelleme ve silme kuralı yoktur: teslim edilen dosya değiştirilemez.


-- =====================================================================
-- 7) FONKSİYON YETKİLERİ
--    Tetikleyici fonksiyonları yalnızca tetikleyici olarak çalışır;
--    Data API'den (/rpc) çağrılmalarına gerek yoktur. rolum() kuralların
--    içinde kullanıldığı için yalnızca giriş yapmış kullanıcıya açıktır.
-- =====================================================================

revoke execute on function public.yeni_kullanici(),
  public.rol_degisikligi_kontrol(),
  public.ders_ogretmen_kontrol(),
  public.kayit_ogrenci_kontrol(),
  public.teslim_olusturma_kontrol(),
  public.teslim_puanlama_zamani()
  from public, anon, authenticated;

revoke execute on function public.rolum() from public, anon;
grant execute on function public.rolum() to authenticated;
