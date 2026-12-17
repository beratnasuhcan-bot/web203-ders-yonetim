# Hocaya Gösterim Rehberi

**Canlı site:** https://web203-ders-yonetim.vercel.app

## Hesaplar

Bütün örnek hesapların şifresi aynı: **`Demo12345!`**

| Rol | Ad Soyad | E-posta |
|---|---|---|
| Yönetici | Berat Duman | (kendi hesabınız ve şifreniz) |
| Öğretmen | Ayşe Yılmaz | ayse.yilmaz@example.com |
| Öğretmen | Mehmet Kaya | mehmet.kaya@example.com |
| Öğrenci | Elif Demir | elif.demir@example.com |
| Öğrenci | Can Öztürk | can.ozturk@example.com |
| Öğrenci | Zeynep Arslan | zeynep.arslan@example.com |
| Öğrenci | Emre Şahin | emre.sahin@example.com |

## Sistemde hazır duran veriler

| Ders | Öğretmen | Kayıtlı öğrenciler | Ödevler |
|---|---|---|---|
| WEB203 Veritabanı Yönetim Sistemleri | Ayşe Yılmaz | Elif, Can, Zeynep | ER Diyagramı (süresi geçmiş), SQL Sorguları, RLS Politikaları |
| WEB205 Kullanıcı Arayüzü Tasarımı | Ayşe Yılmaz | Elif, Can | Figma Prototipi |
| WEB201 Web Programlama | Mehmet Kaya | Elif, Zeynep, Emre | HTML/CSS Portfolyo Sayfası (süresi geçmiş), JavaScript Form Doğrulama |
| WEB207 Mobil Uygulama Geliştirme | Mehmet Kaya (dersi yönetici açtı) | Emre | React Native Giriş |

Teslimler:
- **Elif:** ER Diyagramı ödevini metin ve **PDF dosyası** ile teslim etti (geç teslim, 85 puan). HTML/CSS ödevini bağlantı ile teslim etti (78 puan).
- **Can:** ER Diyagramı ödevini bağlantı ile teslim etti (geç teslim, 92 puan). Figma ödevini bağlantı ile teslim etti (puanlanmadı).
- **Zeynep:** SQL Sorguları ödevini metin ile teslim etti (puanlanmadı).
- **Emre:** SQL Sorguları ödevini teslim etti (70 puan), sonra **yönetici onu WEB203'ten çıkardı**. Emre artık bu dersin diğer ödevlerini göremiyor, ama aldığı 70 puanı hâlâ görüyor. HTML/CSS ödevini PDF ile teslim etti.

Staj dosyaları (ek sayfa):
- **Elif:** Staj defterini yükledi, yönetici **onayladı** (not: "Staj defteri eksiksiz, onaylandı.").
- **Can:** Staj raporunu yükledi, **inceleme bekliyor**.

## Adım adım gösterim (ekleme, çıkarma ve yetkiler)

Her adımdan sonra sağ üstteki **Oturumu kapat** düğmesiyle çıkıp diğer hesapla girin.

**1. Öğrenci (Zeynep):** zeynep.arslan@example.com ile girin.
- **Dersler** sayfasında WEB205 satırındaki **Kaydol** düğmesine basın: kayıt eklenir ve yanında "Kayıtlısınız" yazar.
- Aynı satırdaki **Kaydol** düğmesine bir daha basın: "Kayıt reddedildi: bu derse zaten kayıtlısınız" uyarısı çıkar. Bunu veritabanının UNIQUE kısıtı engelliyor.
- **Ödevlerim** sayfasından "Figma Prototipi" ödevine metin yazıp bir PDF seçerek teslim edin.
- Aynı ödeve ikinci kez teslim etmeyi deneyin: reddedilir.
- Adres çubuğuna `/yonetim` yazın: "erişim yetkiniz yok" uyarısıyla panele geri döner.

**2. Öğretmen (Ayşe):** ayse.yilmaz@example.com ile girin.
- **WEB205** dersini açın: Zeynep kayıtlı öğrenciler listesinde ve teslimi tabloda görünür. **Dosyayı aç** ile PDF'i açın, puan kutusuna 90 yazıp **Kaydet**'e basın.
- Puan olarak 150 yazmayı deneyin: reddedilir, çünkü puan 0 ile 100 arasında olmak zorunda.
- **Yeni ödev ekle** ile bir ödev ekleyin: başlık, açıklama ve son teslim tarihi girin.
- Mehmet Kaya'nın dersi olan WEB201'i açın: güncelleme ve puan verme bölümleri görünmez, çünkü o dersin öğretmeni Ayşe değil.

**3. Öğrenci (Zeynep):** tekrar girip **Teslimlerim ve Puanlarım** sayfasında 90 puanı görün.

**4. Yönetici (siz):** kendi hesabınızla girin.
- **Yönetim** sayfasında bütün dersleri, kayıtları, ödevleri ve teslimleri görün.
- **Yönetim → Kullanıcılar** sayfasında bir öğrencinin rolünü değiştirin.
- Bir dersin öğretmenini değiştirin, örneğin WEB205'i Mehmet Kaya'ya verin.
- **Çıkarma:** WEB205'ten Zeynep'i çıkarın. Sonra Zeynep ile girdiğinizde WEB205'in yeni ödevlerini göremediğini, ama aldığı 90 puanı hâlâ gördüğünü gösterin.
- **Ekleme:** Zeynep'i yönetici olarak tekrar derse ekleyin.

**5. Staj dosyaları (ek sayfa):**
- Öğrenci hesabıyla (ör. Zeynep) girin. Menüden **Staj Dosyalarım** sayfasını açın, belge türünü seçip bir PDF yükleyin; durumu "İnceleme bekliyor" olur.
- PDF olmayan bir dosya seçmeyi deneyin: reddedilir.
- Yönetici hesabıyla **Staj Dosyaları** sayfasına girin. Dosyayı öğrenci adıyla görün, açın, **Onaylandı** seçip not yazın ve **Kaydet**'e basın.
- Öğrenci hesabıyla tekrar girin: "Onaylandı" ve not görünür, onaylanan dosyanın **Sil** düğmesi kalkmıştır.
- Öğretmen hesabıyla adres çubuğuna `/staj` yazın: "erişim yetkiniz yok" uyarısı çıkar.

**6. Hazır örnek:** emre.sahin@example.com ile girin. **Teslimlerim ve Puanlarım** sayfasında, çıkarıldığı WEB203 dersinden aldığı 70 puanı hâlâ görür.

## Hoca "veritabanında da kurallar var mı?" diye sorarsa

Kurallar yalnızca arayüzde değil, veritabanında da uygulanıyor: kısıtlar, tetikleyiciler, satır düzeyi güvenlik (RLS) politikaları ve depolama (Storage) politikaları. Biri siteyi atlayıp Supabase'e doğrudan istek gönderse bile aynı yasaklar geçerli. Bu veriler `testler/ornek-veri.mjs` betiğiyle, kullanıcıların kendi oturumlarıyla (RLS devredeyken) yüklendi. Betik yüklerken ekleme, çıkarma ve yasak işlemleri de dener: canlı sistemde 63/63, boş yerel veritabanında 69/69 kontrol başarılı. `testler/rls-testi.mjs` dosyasında 114 kontrol daha var.
