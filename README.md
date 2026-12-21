# Ders Yönetim Sistemi

WEB 203 Veritabanı Yönetim Sistemleri dersinin final projesi. Öğrenci, öğretmen ve yönetici rollerini içeren, web tabanlı bir üniversite ders yönetim sistemi.

- **Veritabanı, kimlik doğrulama, dosya depolama:** Supabase (PostgreSQL, Auth, Storage, RLS)
- **Arayüz:** Next.js 16 (App Router) + `@supabase/ssr`
- **Yayın:** Vercel
- **Canlı adres:** https://web203-ders-yonetim-berratt.vercel.app
- **GitHub:** https://github.com/beratnasuhcan-bot/web203-ders-yonetim
- **Örnek hesaplar ve gösterim:** [GOSTERIM.md](GOSTERIM.md)

> Projenin odağı veri modeli, veritabanı kısıtları ve erişim kurallarıdır. Bütün kurallar **veritabanında** (kısıtlar, tetikleyiciler, sütun yetkileri ve RLS politikalarıyla) uygulanır. Kullanıcı uygulamayı atlayıp Supabase'e doğrudan istek gönderse de aynı kurallar geçerlidir. Bu durum `testler/rls-testi.mjs` ile 114 ayrı kontrolle doğrulanmıştır.

Veritabanı tanımı:
- Proje şartnamesindeki bütün yapı: [`supabase/migrations/20261216000000_ders_yonetim_semasi.sql`](supabase/migrations/20261216000000_ders_yonetim_semasi.sql)
- Ek **Ders Materyalleri** bölümü: [`supabase/migrations/20261221000000_ders_materyalleri.sql`](supabase/migrations/20261221000000_ders_materyalleri.sql)

Kurulum ve yayımlama adımları: [KURULUM.md](KURULUM.md)

---

## 1. İşlevler

| # | İşlev | Nerede |
|---|---|---|
| 2.1.1 | Ad, soyad, e-posta ve şifreyle hesap açma (Supabase Auth) | `/kayit` |
| 2.1.2 | Hesap açılınca `kullanicilar` tablosunda **öğrenci** rolüyle otomatik profil | `auth.users` üzerindeki `kullanici_acildi` tetikleyicisi (`public.yeni_kullanici()`) |
| 2.1.3 | E-posta + şifreyle oturum açma, ad ve rolün görünmesi, oturumu kapatma, korumalı sayfalar | `/giris`, üst menü, `proxy.ts` |
| 2.2.1 | Yönetici bütün kullanıcıları adları ve rolleriyle listeler, rolleri değiştirir | `/yonetim/kullanicilar` |
| 2.2.2 | Yönetici bütün dersleri, kayıtları, ödevleri ve teslimleri görür | `/dersler`, `/yonetim` |
| 2.3.1 | Bütün dersler, öğretmen adıyla birlikte | `/dersler` |
| 2.3.2 | Öğretmen kendi adına ders açar, kendi dersini günceller, kayıtlı öğrencileri listeler | `/dersler`, `/dersler/[id]` |
| 2.3.3 | Yönetici ders açar, öğretmen atar/değiştirir | `/dersler`, `/dersler/[id]` |
| 2.4.1 | Öğrenci kendini kaydeder; ikinci kayıt reddedilir ve nedeni gösterilir | `/dersler`, `/derslerim` |
| 2.4.2 | Yönetici öğrenci kaydeder / kaydı siler | `/yonetim`, `/dersler/[id]` |
| 2.5.1 | Öğretmen başlık, açıklama ve son tarihle ödev ekler | `/dersler/[id]` |
| 2.5.2 | Öğrenci kayıtlı derslerin ödevlerini ve son tarihlerini görür | `/odevlerim` |
| 2.5.3 | Metin/bağlantı + dosya (PDF vb.) ile teslim; ikinci teslim reddedilir; geç teslim kabul edilir | `/odevlerim`, `/dersler/[id]` |
| 2.5.4 | Öğretmen teslimleri öğrenci adıyla görür, dosyaları açar | `/dersler/[id]`, `/dosya` |
| 2.6.1 | Öğretmen 0–100 arası puan verir | `/dersler/[id]` |
| 2.6.2 | Öğrenci, kaydı silinse bile teslimlerini ve puanlarını görür | `/teslimlerim` |
| Ek | **Ders materyalleri:** öğretmen derse slayt / PDF / sunum yükler, kayıtlı öğrenciler indirir (bkz. bölüm 3.1) | `/dersler/[id]` |

## 2. Veri modeli

```
auth.users (Supabase Auth)
    │ 1
    │ 1   (ON DELETE CASCADE)
kullanicilar ──────────────┐
 id (PK, FK→auth.users)    │
 ad, soyad                 │
 rol: ogrenci|ogretmen|yonetici
    │ 1                    │ 1
    │ n (ogretmen_id,      │ n (ogrenci_id)
    │    ON DELETE RESTRICT)│
dersler                  kayitlar ── UNIQUE(ogrenci_id, ders_id)
 id, kod (UNIQUE), ad,     ders_id → dersler (CASCADE)
 aciklama, ogretmen_id NOT NULL
    │ 1
    │ n
odevler
 id, ders_id NOT NULL, baslik NOT NULL, aciklama, son_teslim NOT NULL
    │ 1
    │ n
teslimler ── UNIQUE(odev_id, ogrenci_id)
 id, odev_id, ogrenci_id → kullanicilar (CASCADE)
 metin, baglanti, dosya_yolu, puan CHECK 0..100, teslim_tarihi, puanlanma_tarihi
```

| Tablo | Sütunlar | Anahtarlar ve silme davranışı |
|---|---|---|
| `kullanicilar` | `id uuid`, `ad text`, `soyad text`, `rol text` (`check (rol in ('ogrenci','ogretmen','yonetici'))`, varsayılan `ogrenci`), `olusturulma` | PK `id`, FK → `auth.users(id)` **ON DELETE CASCADE** |
| `dersler` | `id bigint identity`, `kod text`, `ad text`, `aciklama`, `ogretmen_id uuid`, `olusturulma` | PK `id`; `kod` UNIQUE; FK `ogretmen_id` → `kullanicilar` **ON DELETE RESTRICT** (dersi olan öğretmen silinemez) |
| `kayitlar` | `id`, `ogrenci_id`, `ders_id`, `kayit_tarihi` | UNIQUE(`ogrenci_id`, `ders_id`); FK'ler **CASCADE** |
| `odevler` | `id`, `ders_id`, `baslik`, `aciklama`, `son_teslim timestamptz`, `olusturulma` | FK `ders_id` → `dersler` **CASCADE** |
| `teslimler` | `id`, `odev_id`, `ogrenci_id`, `metin`, `baglanti`, `dosya_yolu`, `puan int`, `teslim_tarihi`, `puanlanma_tarihi` | UNIQUE(`odev_id`, `ogrenci_id`); FK'ler **CASCADE** |

### Veritabanı kısıtlarıyla sağlanan kurallar

| Kural | Nasıl sağlandı |
|---|---|
| 1. Her dersin bir öğretmeni olmalı | `dersler.ogretmen_id NOT NULL` + FK. Ek olarak `ders_ogretmen_kontrol` tetikleyicisi atanan kişinin **öğretmen rolünde** olduğunu denetler. `rol_degisikligi_kontrol` dersi olan bir öğretmenin rolünün düşürülmesini engeller. |
| 2. Öğrencinin aynı derste en fazla bir kaydı | `UNIQUE (ogrenci_id, ders_id)` (`kayitlar_ogrenci_ders_tekil`) |
| 3. Ödev bir derse ait; başlık ve son tarih boş olamaz | `ders_id NOT NULL` + FK, `baslik NOT NULL CHECK (length(trim(baslik)) > 0)`, `son_teslim NOT NULL` |
| 4. Öğrencinin aynı ödevde en fazla bir teslimi | `UNIQUE (odev_id, ogrenci_id)` (`teslimler_odev_ogrenci_tekil`) |
| 5. Teslim oluşturulurken puan boş; puan 0–100 (dahil) | `teslim_olusturma_kontrol` (BEFORE INSERT) puan doluysa reddeder; `CHECK (puan BETWEEN 0 AND 100)` |
| Teslimde metin veya bağlantı olmalı | `CHECK (metin veya baglanti dolu)` |
| Teslim zamanı değiştirilemez, geç teslim kabul edilir | Tetikleyici `teslim_tarihi := now()` yazar. Son tarih kontrolü yoktur; geç teslim arayüzde "Geç teslim" olarak işaretlenir. |

### Dosyalar (Storage)

- Bucket: **`teslim-dosyalari`**, `public = false` (private), 10 MB sınırı.
- Dosya yolu: `<ogrenci_id>/<odev_id>/<zaman>-<dosya_adi>`. Tabloda (`teslimler.dosya_yolu`) **yalnızca yol** saklanır.
- Dosyalar 60 saniyelik **imzalı bağlantıyla** açılır (`/dosya?yol=...`). İmzalı bağlantıyı yalnızca dosyayı görme yetkisi olan kullanıcı oluşturabilir.

## 3. Erişim kuralları (RLS)

Bütün uygulama tablolarında **RLS etkindir**. `anon` rolünün (oturum açmamış kullanıcı) bu tablolarda hiçbir yetkisi yoktur. Kimseye izin verilmeyen işlemler (ör. teslim silme, ders silme) tablo yetkisi verilmediği için veritabanında **"permission denied"** hatasıyla reddedilir.

Kurallar derste anlatılan biçimde yazılmıştır: her rol için ayrı, adı cümle olan bir kural (ör. *"Öğretmen kendi derslerinin kayıtlarını görür"*), `(select auth.uid())`, rol için `security definer` fonksiyon **`public.rolum()`** (`(select public.rolum()) = 'yonetici'`) ve `exists` alt sorguları. İki tablonun kuralları birbirini okuduğunda *infinite recursion* oluşmasın diye (ör. `odevler` ↔ `teslimler`) birkaç koşul `private` şemasındaki `security definer` yardımcı fonksiyonlarla yazılmıştır: `dersin_ogretmeni_mi(ders_id)`, `derse_kayitli_mi(ders_id)`, `odeve_teslim_yapti_mi(odev_id)` … Bu şema Data API'ye açık değildir; fonksiyonlar sayfadan çağrılamaz. Öğretmen yetkisi her seferinde `dersler.ogretmen_id = auth.uid()` ile **o anki** öğretmene göre hesaplanır. Yönetici dersin öğretmenini değiştirdiği anda eski öğretmenin yetkileri biter.

| Tablo | Öğrenci | Öğretmen | Yönetici |
|---|---|---|---|
| `kullanicilar` | SELECT: kendi profili + öğretmenler | SELECT: kendi profili + bütün öğretmenler + kendi derslerindeki öğrenciler | SELECT: hepsi; UPDATE: yalnızca `rol` sütunu |
| `dersler` | SELECT: hepsi | SELECT: hepsi; INSERT: yalnızca `ogretmen_id = kendisi`; UPDATE: kendi dersleri, öğretmeni değiştiremez | SELECT: hepsi; INSERT ve UPDATE (öğretmen atama) |
| `kayitlar` | SELECT: kendi kayıtları; INSERT: yalnızca kendisi | SELECT: kendi derslerinin kayıtları | SELECT: hepsi; INSERT; DELETE |
| `odevler` | SELECT: kayıtlı olduğu derslerin ödevleri + teslim yaptığı ödevler | SELECT ve INSERT: kendi dersleri | SELECT: hepsi |
| `teslimler` | SELECT: kendi teslimleri; INSERT: kayıtlı olduğu dersin ödevine, kendi adına, puan boş | SELECT: kendi derslerindeki teslimler; UPDATE: yalnızca `puan` sütunu | SELECT: hepsi |
| `storage.objects` | INSERT: kendi klasörüne, kayıtlı olduğu dersin ödevine, henüz teslim yapmadıysa; SELECT: kendi dosyaları | SELECT: kendi derslerindeki teslimlerin dosyaları | SELECT: bütün dosyalar |

**Öğrenci ve öğretmen kendi rolünü değiştiremez:** `kullanicilar` tablosundaki tek UPDATE kuralı *"Yönetici rolleri değiştirir"*dir ve `grant update (rol)` yalnızca rol sütununa izin verir. Ayrıca `rol_degisikligi_kontrol` tetikleyicisi yönetici olmayan birinin rol değiştirmesini reddeder. Hesap açarken meta veriye `rol: "yonetici"` yazılsa bile profil her zaman `ogrenci` olarak oluşur.

### 3.1 Ek bölüm: Ders Materyalleri (slaytlar, notlar)

Şartnamede istenenlerin dışında eklenmiş bir bölümdür. Her dersin sayfasında (`/dersler/[id]`) bulunur ve aynı yöntemle yapılmıştır: kurallar veritabanında uygulanır.

- **Dersin öğretmeni ve yönetici:** başlık, açıklama ve dosya (PDF, ppt, pptx, doc, docx; en fazla 20 MB) ile materyal yükler ve siler.
- **Derse kayıtlı öğrenci:** materyalleri görür ve indirir. Dersten çıkarılan öğrenci erişimini hemen kaybeder.
- **Derse kayıtlı olmayan öğrenci, başka dersin öğretmeni ve oturum açmamış kullanıcı:** materyalleri göremez, dosyaları açamaz.

| Öğe | Nasıl sağlandı |
|---|---|
| Tablo `ders_materyalleri` | `ders_id` → `dersler` **CASCADE**; `baslik NOT NULL CHECK (length(trim(baslik)) > 0)`; `dosya_yolu` UNIQUE ve `CHECK` ile dersin klasöründe (`<ders_id>/…`) |
| Kimin gördüğü | *"Öğretmen kendi derslerinin materyallerini görür"*, *"Öğrenci kayıtlı olduğu derslerin materyallerini görür"*, *"Yönetici bütün materyalleri görür"* (`private.dersin_ogretmeni_mi`, `private.derse_kayitli_mi`) |
| Kimin eklediği / sildiği | *"Öğretmen ve yönetici derse materyal ekler"* (dosya gerçekten yüklenmiş olmalı: `exists (select 1 from storage.objects …)`), *"Öğretmen ve yönetici materyal siler"*; `grant insert` yalnızca `ders_id, baslik, aciklama, dosya_yolu` sütunlarına |
| Dosyalar | Private bucket **`ders-materyalleri`**, yalnızca PDF / PowerPoint / Word, 20 MB. Dosyanın dersi yoldan `private.materyal_dersi(name)` ile bulunur; yükleme ve silme dersin öğretmeni ile yöneticiye, açma bunlara ve derse kayıtlı öğrencilere açıktır. Açma işlemi `/dosya?kova=materyal&yol=…` (60 saniyelik imzalı bağlantı). |

## 4. Testler

| Test | Ne yapar | Sonuç |
|---|---|---|
| `testler/rls-testi.mjs` | Uygulamayı kullanmadan **doğrudan Supabase API'sine** öğrenci/öğretmen/yönetici/oturumsuz kullanıcı olarak istek gönderir. Bütün kısıtları, RLS'i ve Storage kurallarını dener. | **114 / 114 başarılı** |
| Ders 04'teki tasarım denetim sorgusu | Tablo adları, anahtarlar, yabancı anahtar türleri, `on delete` seçenekleri, `not null`, tekrar eden eşleşmeler | **TAMAM – HATA yok, uyarı yok** |
| `testler/materyal-testi.mjs` | Ders materyalleri kurallarını doğrudan Supabase API'sine istek göndererek dener: öğretmen / yönetici yükler ve siler; öğrenci ve başka dersin öğretmeni yükleyemez, silemez; kayıtlı olmayan ve dersten çıkarılan öğrenci göremez; izin verilmeyen dosya türü reddedilir… | **Canlı: 32 / 32, yerel: 32 / 32 başarılı** |
| `testler/ornek-veri.mjs` | Sisteme örnek veri yükler (2 öğretmen, 4 öğrenci, 4 ders, 9 kayıt, 7 ödev, PDF'li teslimler, puanlar). Yüklerken ekleme, **çıkarma** (yönetici öğrenciyi dersten çıkarır) ve yasak işlemleri dener. Canlı sistemdeki veriler bu betikle yüklendi. | **Canlı: 63 / 63, boş yerel veritabanı: 69 / 69 başarılı** |
| `testler/arayuz-testi.mjs` | Playwright ile tarayıcıda bütün işlevleri uçtan uca dener (hesap açma → rol verme → ders → kayıt → ödev → dosyalı teslim → puan → kayıt silme). | **30 / 30 başarılı** |

Yerelde çalıştırmak için (Docker gerekir):

```bash
npm install
npx supabase start
npx supabase db reset
npm run test:rls
npm run build && npm start        # ayrı bir terminalde
node testler/arayuz-testi.mjs
```

Örnek verileri boş bir veritabanına yüklemek için (önce ilk yönetici atanmış olmalı):

```bash
YONETICI_EMAIL=... YONETICI_SIFRE=... node testler/ornek-veri.mjs
```

Örnek hesaplar ve adım adım gösterim senaryosu: [GOSTERIM.md](GOSTERIM.md)

## 5. Güvenlik notları

- Uygulama Supabase adresini ve **yayımlanabilir** anahtarı ortam değişkenlerinden alır (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` veya `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- `.env.local` `.gitignore` ile depodan hariç tutulur. Örnek dosya: `.env.example`.
- `service_role` / `secret` anahtar projede hiçbir yerde kullanılmaz. Bütün işlemler kullanıcının kendi oturumuyla yapılır, dolayısıyla RLS her zaman devrededir.

## 6. Proje yapısı

```
supabase/migrations/…_ders_yonetim_semasi.sql   ← bütün veritabanı (tablolar, kısıtlar, RLS, Storage)
proxy.ts                                         ← oturum yenileme ve korumalı sayfalar
lib/supabase/server.ts, client.ts, proxy.ts     ← sunucu / tarayıcı istemcileri ve oturum yenileme (updateSession)
lib/oturum.ts                                    ← profil getirme, rol kontrolü
app/islemler.ts                                  ← formların sunucu işlemleri (server actions)
app/giris, app/kayit                             ← hesap açma / oturum açma
app/(korumali)/…                                 ← oturum gerektiren sayfalar
components/TeslimFormu.tsx                       ← dosyalı teslim (Storage'a yükleme)
components/MateryalFormu.tsx                     ← ek: ders materyali (slayt) yükleme
testler/                                         ← RLS ve arayüz testleri
```
