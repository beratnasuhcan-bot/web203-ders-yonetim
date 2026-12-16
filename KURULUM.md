# Kurulum ve Yayımlama Rehberi

Bu rehber projeyi Supabase + GitHub + Vercel üzerinde canlıya almak için gereken bütün adımları sırasıyla anlatır. Toplam süre yaklaşık 15 dakikadır.

---

## Adım 1: Supabase veritabanını kurun (tek SQL dosyası)

1. https://supabase.com/dashboard adresinden projenizi açın. Proje yoksa **New project** ile oluşturun ve bölge olarak *Central EU (Frankfurt)* seçin.
2. Sol menüden **SQL Editor** → **New query**'ye tıklayın.
3. Depodaki `supabase/migrations/20261216000000_ders_yonetim_semasi.sql` dosyasının **tamamını** kopyalayıp editöre yapıştırın.
4. **Run**'a basın. Sonuç olarak *"Success. No rows returned"* görmelisiniz.
5. Kontrol için:
   - **Table Editor**'de 5 tablo görünmeli: `kullanicilar`, `dersler`, `kayitlar`, `odevler`, `teslimler`. Her birinin yanında RLS'in açık olduğunu gösteren işaret vardır.
   - **Storage**'da `teslim-dosyalari` adlı bucket görünmeli ve *Private* olmalı.

> SQL dosyası yalnızca **bir kez** çalıştırılmalıdır. İkinci kez çalıştırırsanız "already exists" hatası alırsınız. Bu bir sorun değildir, kurulum zaten tamamdır.

## Adım 2: Supabase Auth ayarları

**Authentication** → **Sign In / Providers** → **Email**:

- **Confirm email** seçeneğini **kapatın** (önerilir). Böylece hesap açan kullanıcı hemen oturum açabilir.
  Supabase'in ücretsiz e-posta servisi saatte yalnızca birkaç e-posta gönderebildiği için doğrulama açık kalırsa hocanız test ederken e-posta gelmeyebilir.
- Açık bırakmak isterseniz **Authentication** → **URL Configuration**'da:
  - **Site URL**: `https://PROJE-ADINIZ.vercel.app`
  - **Redirect URLs**: `https://PROJE-ADINIZ.vercel.app/**`

## Adım 3: Kodu GitHub'a gönderin

Depo henüz yoksa https://github.com/new adresinden `web203-ders-yonetim` adıyla, **Public** olarak oluşturun.

Sonra kodu gönderin. Seçenekler:

- **(Önerilen)** Claude'a deponun adresini yazın, o gönderir. Bunun için Claude GitHub uygulamasının bu depoya erişimi olmalı: GitHub → Settings → Applications → Claude → Configure → Repository access.
- Ya da kendi bilgisayarınızda, size verilen `web203-ders-yonetim.bundle` dosyasının bulunduğu klasörde (commit geçmişi korunur):

```bash
git clone web203-ders-yonetim.bundle web203-ders-yonetim
```

```bash
cd web203-ders-yonetim
```

```bash
git remote set-url origin https://github.com/KULLANICI-ADINIZ/web203-ders-yonetim.git
```

```bash
git push -u origin main
```

> `.env.local` dosyası `.gitignore`'da olduğu için GitHub'a gitmez. Depoda gizli anahtar yoktur.

## Adım 4: Vercel'de yayımlayın

1. https://vercel.com/new → GitHub deponuzu (`web203-ders-yonetim`) seçin → **Import**.
2. Framework otomatik olarak **Next.js** seçilir; başka bir ayara dokunmayın.
3. **Environment Variables** kısmına şu iki değişkeni ekleyin. Değerler: Supabase → **Project Settings** → **API Keys** (ve **Data API** sayfasındaki *Project URL*).

| Ad | Değer |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxxxxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` ile başlayan anahtar |

> Vercel'e Supabase entegrasyonunu (Vercel Marketplace) bağladıysanız `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` zaten tanımlıdır; uygulama ikisini de tanır, ayrıca eklemenize gerek yoktur. Vercel → Project → Settings → Environment Variables'dan kontrol edebilirsiniz.
> **`SUPABASE_SERVICE_ROLE_KEY` / secret anahtar uygulamada kullanılmaz; eklemeyin.**

4. **Deploy**'a basın. Birkaç dakika sonra `https://....vercel.app` adresi hazır olur.
5. Ortam değişkenlerini deploy'dan **sonra** eklediyseniz: Deployments → son deploy → **Redeploy**.

## Adım 5: İlk yöneticiyi atayın

1. Canlı sitede **Hesap aç** ile kendi hesabınızı açın. Hesap öğrenci rolüyle oluşur.
2. Supabase → **Table Editor** → `kullanicilar` → kendi satırınızda `rol` hücresini **`yonetici`** yapın → **Save**.
   Ya da SQL Editor'de (e-postayı kendinizinkiyle değiştirin):

```sql
update public.kullanicilar
set rol = 'yonetici'
where id = (select id from auth.users where email = 'sizin@epostaniz.com');
```

3. Sitede sayfayı yenileyin; üst menüde **Yönetici** rozetini görürsünüz.
4. Öğretmen olacak hesaplara **Kullanıcılar ve Roller** sayfasından *Öğretmen* rolünü verin.

## Adım 6: Hızlı kontrol listesi

- [ ] Hesap aç → panelde ad ve "Öğrenci" görünüyor
- [ ] Yönetici bir kullanıcıyı öğretmen yapabiliyor
- [ ] Öğretmen ders açıyor, ödev ekliyor
- [ ] Öğrenci derse kaydoluyor; ikinci kez "Kaydol" deyince kırmızı uyarı çıkıyor
- [ ] Öğrenci PDF ekleyerek teslim yapıyor
- [ ] Öğretmen teslimi öğrenci adıyla görüyor, dosyayı açıyor, puan veriyor
- [ ] Yönetici öğrencinin kaydını siliyor; öğrenci "Teslimlerim"de puanını hâlâ görüyor

## Teslim edilecekler

- GitHub deposu: `https://github.com/KULLANICI-ADINIZ/web203-ders-yonetim`
- Canlı bağlantı: `https://PROJE-ADINIZ.vercel.app`
