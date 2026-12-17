// Canlı (veya yerel) sisteme örnek veri yükler ve ekleme / çıkarma / yetki
// kurallarını uygulamanın kullandığı Supabase API'si üzerinden dener.
// Bütün işlemler kullanıcıların kendi oturumlarıyla yapılır (service_role yok),
// dolayısıyla RLS her adımda devrededir.
//
// Boş bir veritabanında, ilk yönetici atandıktan sonra çalıştırılır:
//   YONETICI_EMAIL=... YONETICI_SIFRE=... node testler/ornek-veri.mjs
// İsteğe bağlı: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_SIFRE
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL ?? "https://pyhgkwcsxbzzqjnfgpwi.supabase.co";
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_sHB4gIxci5LanS_xEafUhg_X0DrQ4gh";
const SIFRE = process.env.DEMO_SIFRE ?? "Demo12345!";
const YONETICI_EMAIL = process.env.YONETICI_EMAIL;
const YONETICI_SIFRE = process.env.YONETICI_SIFRE;
if (!YONETICI_EMAIL || !YONETICI_SIFRE) {
  console.error("YONETICI_EMAIL ve YONETICI_SIFRE ortam değişkenleri gerekli.");
  process.exit(2);
}
const KOVA = "teslim-dosyalari";
const KISILER = [
  ["ayse.yilmaz@example.com", "Ayşe", "Yılmaz"],
  ["mehmet.kaya@example.com", "Mehmet", "Kaya"],
  ["elif.demir@example.com", "Elif", "Demir"],
  ["can.ozturk@example.com", "Can", "Öztürk"],
  ["zeynep.arslan@example.com", "Zeynep", "Arslan"],
  ["emre.sahin@example.com", "Emre", "Şahin"],
];

const yeni = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function girisSifreyle(email, sifre) {
  const s = yeni();
  const { data, error } = await s.auth.signInWithPassword({ email, password: sifre });
  if (error) throw new Error(email + ": " + error.message);
  s.uid = data.user.id;
  return s;
}
const giris = (email) => girisSifreyle(email, SIFRE);

// Tek sayfalık, geçerli küçük bir PDF dosyası üretir (teslim eki olarak).
function pdfOlustur(ad) {
  const metin = `WEB203 ornek teslim dosyasi: ${ad}`;
  const akis = `BT /F1 18 Tf 60 760 Td (${metin}) Tj ET`;
  const nesneler = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${akis.length} >>\nstream\n${akis}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const konumlar = [];
  nesneler.forEach((n, i) => { konumlar.push(pdf.length); pdf += `${i + 1} 0 obj\n${n}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${nesneler.length + 1}\n0000000000 65535 f \n`;
  for (const k of konumlar) pdf += `${String(k).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${nesneler.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

let gecti = 0, kaldi = 0;
const kontrol = (ad, kosul, ek = "") => { if (kosul) { gecti++; console.log("  ✓", ad); } else { kaldi++; console.log("  ✗", ad, ek ?? ""); } };
const zorunlu = (ad, r) => { if (r.error) throw new Error(ad + ": " + r.error.message); return r.data; };

(async () => {
  const yon = await girisSifreyle(YONETICI_EMAIL, YONETICI_SIFRE);
  for (const [email, ad, soyad] of KISILER) {
    const { error } = await yeni().auth.signUp({ email, password: SIFRE, options: { data: { ad, soyad } } });
    kontrol(`${ad} ${soyad} hesap açtı (rol: öğrenci)`, !error, error?.message);
  }
  const ayse = await giris('ayse.yilmaz@example.com');
  const mehmet = await giris('mehmet.kaya@example.com');
  const elif = await giris('elif.demir@example.com');
  const can = await giris('can.ozturk@example.com');
  const zeynep = await giris('zeynep.arslan@example.com');
  const emre = await giris('emre.sahin@example.com');

  console.log('1) Yönetici öğretmen rollerini veriyor');
  for (const o of [ayse, mehmet]) {
    const r = await yon.from('kullanicilar').update({ rol: 'ogretmen' }).eq('id', o.uid).select('rol');
    kontrol('rol öğretmen yapıldı', !r.error && r.data[0]?.rol === 'ogretmen', r.error?.message);
  }

  console.log('2) Dersler açılıyor');
  const ders = {};
  const dersAc = async (s, kod, ad, aciklama, ogretmen) => {
    const d = zorunlu(kod, await s.from('dersler').insert({ kod, ad, aciklama, ogretmen_id: ogretmen }).select('id').single());
    ders[kod] = d.id; kontrol(kod + ' açıldı', true);
  };
  await dersAc(ayse, 'WEB203', 'Veritabanı Yönetim Sistemleri', 'İlişkisel veri modeli, SQL, kısıtlar ve satır düzeyi güvenlik.', ayse.uid);
  await dersAc(ayse, 'WEB205', 'Kullanıcı Arayüzü Tasarımı', 'Arayüz tasarım ilkeleri, prototipleme ve kullanılabilirlik testleri.', ayse.uid);
  await dersAc(mehmet, 'WEB201', 'Web Programlama', 'HTML, CSS ve JavaScript ile web sayfası geliştirme.', mehmet.uid);
  await dersAc(yon, 'WEB207', 'Mobil Uygulama Geliştirme', 'React Native ile çok platformlu mobil uygulama geliştirme.', mehmet.uid);

  console.log('3) Ödevler ekleniyor');
  const odev = {};
  const odevEkle = async (s, anahtar, kod, baslik, aciklama, son) => {
    const d = zorunlu(anahtar, await s.from('odevler').insert({ ders_id: ders[kod], baslik, aciklama, son_teslim: son }).select('id').single());
    odev[anahtar] = d.id; kontrol(kod + ' – ' + baslik, true);
  };
  await odevEkle(ayse, 'er', 'WEB203', 'ER Diyagramı', 'Kütüphane sistemi için varlık-ilişki diyagramı hazırlayın.', '2026-12-10T23:59:00+03:00');
  await odevEkle(ayse, 'sql', 'WEB203', 'SQL Sorguları', 'Verilen tablolar üzerinde 10 SELECT sorgusu yazın.', '2026-12-30T23:59:00+03:00');
  await odevEkle(ayse, 'rls', 'WEB203', 'RLS Politikaları', 'Örnek bir tablo için satır düzeyi güvenlik politikaları yazın.', '2027-01-10T23:59:00+03:00');
  await odevEkle(ayse, 'figma', 'WEB205', 'Figma Prototipi', 'Bir mobil uygulamanın 5 ekranlık prototipini hazırlayın.', '2026-12-28T23:59:00+03:00');
  await odevEkle(mehmet, 'html', 'WEB201', 'HTML/CSS Portfolyo Sayfası', 'Kendinizi tanıtan tek sayfalık bir portfolyo hazırlayın.', '2026-12-12T23:59:00+03:00');
  await odevEkle(mehmet, 'js', 'WEB201', 'JavaScript Form Doğrulama', 'Kayıt formu için istemci tarafı doğrulama yazın.', '2027-01-05T23:59:00+03:00');
  await odevEkle(mehmet, 'rn', 'WEB207', 'React Native Giriş', 'Sayaç uygulaması geliştirin.', '2027-01-15T23:59:00+03:00');

  console.log('4) Öğrenciler kendi kendine derse kaydoluyor');
  const kaydol = async (s, ad, kod) => {
    const r = await s.from('kayitlar').insert({ ogrenci_id: s.uid, ders_id: ders[kod] });
    kontrol(ad + ' → ' + kod, !r.error, r.error?.message);
  };
  await kaydol(elif, 'Elif', 'WEB203'); await kaydol(elif, 'Elif', 'WEB201'); await kaydol(elif, 'Elif', 'WEB205');
  await kaydol(can, 'Can', 'WEB203'); await kaydol(can, 'Can', 'WEB205');
  await kaydol(zeynep, 'Zeynep', 'WEB203'); await kaydol(zeynep, 'Zeynep', 'WEB201');
  await kaydol(emre, 'Emre', 'WEB201'); await kaydol(emre, 'Emre', 'WEB207');
  const yr = await yon.from('kayitlar').insert({ ogrenci_id: emre.uid, ders_id: ders.WEB203 });
  kontrol('Yönetici Emre\'yi WEB203\'e kaydetti', !yr.error, yr.error?.message);

  console.log('5) Teslimler (metin, bağlantı, PDF dosyası)');
  const teslim = async (s, ad, anahtar, alanlar, pdf) => {
    let dosya_yolu = null;
    if (pdf) {
      dosya_yolu = `${s.uid}/${odev[anahtar]}/${Date.now()}-${pdf}`;
      const u = await s.storage.from(KOVA).upload(dosya_yolu, pdfOlustur(pdf), { contentType: 'application/pdf' });
      kontrol(ad + ' PDF yükledi', !u.error, u.error?.message);
    }
    const r = await s.from('teslimler').insert({ odev_id: odev[anahtar], ogrenci_id: s.uid, ...alanlar, dosya_yolu }).select('id').single();
    kontrol(ad + ' → ' + anahtar + ' teslim etti', !r.error, r.error?.message);
    return r.data?.id;
  };
  const tElifEr = await teslim(elif, 'Elif', 'er', { metin: 'Diyagram ekteki PDF dosyasındadır. Üye, Kitap ve Ödünç varlıklarını kullandım.' }, 'er-diyagrami.pdf');
  const tCanEr = await teslim(can, 'Can', 'er', { baglanti: 'https://drive.google.com/file/d/ornek-er-diyagrami/view' });
  await teslim(zeynep, 'Zeynep', 'sql', { metin: 'SELECT ad, soyad FROM uyeler WHERE sehir = \'Antalya\' ORDER BY soyad;\n... (10 sorgu)' });
  const tEmreSql = await teslim(emre, 'Emre', 'sql', { metin: 'Sorgularımın ilk 6 tanesini tamamladım.' });
  const tElifHtml = await teslim(elif, 'Elif', 'html', { baglanti: 'https://github.com/ornek/portfolyo' });
  await teslim(emre, 'Emre', 'html', { metin: 'Portfolyo sayfamın açıklaması ekteki PDF\'te.' }, 'portfolyo.pdf');
  await teslim(can, 'Can', 'figma', { baglanti: 'https://www.figma.com/proto/ornek-prototip' });

  console.log('6) Öğretmenler puan veriyor');
  const puan = async (s, ad, id, p) => {
    const r = await s.from('teslimler').update({ puan: p }).eq('id', id).select('puan');
    kontrol(ad + ' ' + p + ' puan verdi', !r.error && r.data?.length === 1, r.error?.message || 'satır yok');
  };
  await puan(ayse, 'Ayşe', tElifEr, 85); await puan(ayse, 'Ayşe', tCanEr, 92);
  await puan(ayse, 'Ayşe', tEmreSql, 70); await puan(mehmet, 'Mehmet', tElifHtml, 78);

  console.log('7) Yasak işlemler reddediliyor mu?');
  let r;
  r = await elif.from('kayitlar').insert({ ogrenci_id: elif.uid, ders_id: ders.WEB203 });
  kontrol('Aynı derse ikinci kayıt reddedildi', r.error?.code === '23505', r.error?.code);
  r = await elif.from('teslimler').insert({ odev_id: odev.er, ogrenci_id: elif.uid, metin: 'ikinci' });
  kontrol('Aynı ödeve ikinci teslim reddedildi', !!r.error, 'kabul edildi!');
  r = await elif.from('teslimler').update({ puan: 100 }).eq('id', tElifEr).select('id');
  kontrol('Öğrenci kendine puan veremedi', !!r.error || r.data.length === 0);
  r = await mehmet.from('teslimler').update({ puan: 10 }).eq('id', tCanEr).select('id');
  kontrol('Başka dersin öğretmeni puan veremedi', !!r.error || r.data.length === 0);
  r = await ayse.from('teslimler').update({ puan: 120 }).eq('id', tCanEr).select('id');
  kontrol('0–100 dışı puan reddedildi', r.error?.code === '23514', r.error?.code);
  r = await elif.from('kullanicilar').update({ rol: 'yonetici' }).eq('id', elif.uid).select('id');
  kontrol('Öğrenci kendi rolünü değiştiremedi', !!r.error || r.data.length === 0);
  r = await ayse.from('kullanicilar').update({ rol: 'yonetici' }).eq('id', ayse.uid).select('id');
  kontrol('Öğretmen kendi rolünü değiştiremedi', !!r.error || r.data.length === 0);
  r = await mehmet.from('dersler').update({ ad: 'Değiştirildi' }).eq('id', ders.WEB203).select('id');
  kontrol('Öğretmen başkasının dersini güncelleyemedi', !!r.error || r.data.length === 0);
  r = await ayse.from('dersler').update({ ogretmen_id: mehmet.uid }).eq('id', ders.WEB205).select('id');
  kontrol('Öğretmen dersin öğretmenini değiştiremedi', !!r.error || r.data.length === 0);
  r = await elif.from('dersler').insert({ kod: 'X1', ad: 'x', ogretmen_id: ayse.uid });
  kontrol('Öğrenci ders açamadı', !!r.error);
  r = await can.from('odevler').select('id').eq('ders_id', ders.WEB201);
  kontrol('Öğrenci kayıtsız olduğu dersin ödevlerini göremedi', !r.error && r.data.length === 0);
  r = await can.from('teslimler').select('id').neq('ogrenci_id', can.uid);
  kontrol('Öğrenci başkalarının teslimlerini göremedi', !r.error && r.data.length === 0);
  const elifDosya = (await elif.from('teslimler').select('dosya_yolu').eq('id', tElifEr).single()).data.dosya_yolu;
  r = await can.storage.from(KOVA).createSignedUrl(elifDosya, 60);
  kontrol('Öğrenci başkasının dosyasını açamadı', !!r.error);
  r = await mehmet.storage.from(KOVA).createSignedUrl(elifDosya, 60);
  kontrol('Başka dersin öğretmeni dosyayı açamadı', !!r.error);
  r = await ayse.storage.from(KOVA).createSignedUrl(elifDosya, 60);
  kontrol('Dersin öğretmeni dosyayı açabildi', !r.error && !!r.data?.signedUrl, r.error?.message);
  if (r.data?.signedUrl) { const f = await fetch(r.data.signedUrl); kontrol("Dosya indirildi (PDF)", f.ok && Buffer.from(await f.arrayBuffer()).subarray(0, 4).toString() === "%PDF"); }
  const anon = yeni();
  for (const t of ['kullanicilar','dersler','kayitlar','odevler','teslimler']) {
    r = await anon.from(t).select('*');
    kontrol('Giriş yapmamış kişi ' + t + ' göremedi', !!r.error || r.data.length === 0);
  }

  console.log('8) Çıkarma: yönetici Emre\'yi WEB203\'ten çıkarıyor');
  r = await emre.from('odevler').select('id').eq('ders_id', ders.WEB203);
  kontrol('Çıkarılmadan önce Emre WEB203\'ün 3 ödevini görüyor', r.data?.length === 3, JSON.stringify(r.data));
  r = await yon.from('kayitlar').delete().eq('ogrenci_id', emre.uid).eq('ders_id', ders.WEB203).select('id');
  kontrol('Kayıt silindi', !r.error && r.data.length === 1, r.error?.message);
  r = await emre.from('odevler').select('id,baslik').eq('ders_id', ders.WEB203);
  kontrol('Çıkarıldıktan sonra Emre teslim etmediği ödevleri göremiyor', r.data?.length === 1 && r.data[0].baslik === 'SQL Sorguları', JSON.stringify(r.data));
  r = await emre.from('teslimler').insert({ odev_id: odev.rls, ogrenci_id: emre.uid, metin: 'deneme' });
  kontrol('Çıkarılan öğrenci o derse teslim yapamıyor', !!r.error);
  r = await emre.from('teslimler').select('puan').eq('id', tEmreSql).single();
  kontrol('Çıkarılan öğrenci eski notunu (70) hâlâ görüyor', r.data?.puan === 70, JSON.stringify(r));
  r = await ayse.from('kayitlar').delete().eq('ogrenci_id', elif.uid).eq('ders_id', ders.WEB203).select('id');
  kontrol('Öğretmen öğrenci çıkaramıyor (yalnızca yönetici)', !!r.error || r.data.length === 0);

  console.log(`\nSONUÇ: ${gecti} geçti, ${kaldi} kaldı`);
  process.exit(kaldi ? 1 : 0);
})().catch(e => { console.error('DURDU:', e.message); process.exit(2); });
