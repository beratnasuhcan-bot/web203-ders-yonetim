// Ders materyalleri bölümünün kurallarını uygulamayı kullanmadan, doğrudan
// Supabase API'sine istek göndererek dener (RLS, sütun yetkileri, Storage).
// testler/ornek-veri.mjs ile yüklenen örnek dersleri ve hesapları kullanır.
// Sonunda gösterim için üç örnek materyal bırakır (WEB203'te iki, WEB201'de bir).
//
//   YONETICI_EMAIL=... YONETICI_SIFRE=... node testler/materyal-testi.mjs
// İsteğe bağlı: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DEMO_SIFRE
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SIFRE = process.env.DEMO_SIFRE ?? "Demo12345!";
const { YONETICI_EMAIL, YONETICI_SIFRE } = process.env;
if (!YONETICI_EMAIL || !YONETICI_SIFRE) {
  console.error("YONETICI_EMAIL ve YONETICI_SIFRE ortam değişkenleri gerekli.");
  process.exit(2);
}
const KOVA = "ders-materyalleri";
const PDF = "application/pdf";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const yeni = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function oturum(email, sifre = SIFRE) {
  const s = yeni();
  const r = await s.auth.signInWithPassword({ email, password: sifre });
  if (r.error) throw new Error(email + ": " + r.error.message);
  s.uid = r.data.user.id;
  return s;
}

// Tek sayfalık küçük bir PDF.
function pdf(metin) {
  const akis = `BT /F1 18 Tf 60 760 Td (${metin}) Tj ET`;
  const n = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${akis.length} >>\nstream\n${akis}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let s = "%PDF-1.4\n";
  const k = [];
  n.forEach((x, i) => { k.push(s.length); s += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${n.length + 1}\n0000000000 65535 f \n` + k.map((v) => `${String(v).padStart(10, "0")} 00000 n \n`).join("");
  s += `trailer\n<< /Size ${n.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(s, "latin1");
}

let gecti = 0, kaldi = 0;
const kontrol = (ad, kosul, ek = "") => { if (kosul) { gecti++; console.log("  ✓", ad); } else { kaldi++; console.log("  ✗", ad, ek ?? ""); } };
const yukle = (s, yol, govde, tur = PDF) => s.storage.from(KOVA).upload(yol, govde, { contentType: tur });
const acabilir = async (s, yol) => !(await s.storage.from(KOVA).createSignedUrl(yol, 60)).error;
const yol = (dersId, ad) => `${dersId}/${Date.now()}-${ad}`;

(async () => {
  const yon = await oturum(YONETICI_EMAIL, YONETICI_SIFRE);
  const ayse = await oturum("ayse.yilmaz@example.com");
  const mehmet = await oturum("mehmet.kaya@example.com");
  const elif = await oturum("elif.demir@example.com");
  const zeynep = await oturum("zeynep.arslan@example.com");
  const emre = await oturum("emre.sahin@example.com"); // WEB203'ten çıkarılmış öğrenci
  const anon = yeni();
  const { data: dersler } = await yon.from("dersler").select("id, kod");
  const ders = Object.fromEntries((dersler ?? []).map((d) => [d.kod, d.id]));
  if (!ders.WEB203 || !ders.WEB201) throw new Error("Önce testler/ornek-veri.mjs ile örnek veriler yüklenmeli.");
  let r;

  console.log("1) Öğretmen kendi dersine materyal yükler");
  const hafta1 = yol(ders.WEB203, "1_hafta_veritabanina_giris.pdf");
  r = await yukle(ayse, hafta1, pdf("WEB203 - 1. Hafta: Veritabanina Giris"));
  kontrol("Ayşe PDF'i WEB203 klasörüne yükledi", !r.error, r.error?.message);
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "1. Hafta – Veritabanına Giriş", aciklama: "Dersin tanıtımı ve temel kavramlar", dosya_yolu: hafta1 }).select("id").single();
  kontrol("Materyal kaydı oluştu", !r.error, r.error?.message);
  const hafta2 = yol(ders.WEB203, "2_hafta_er_diyagramlari.pdf");
  await yukle(ayse, hafta2, pdf("WEB203 - 2. Hafta: ER Diyagramlari"));
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "2. Hafta – ER Diyagramları", aciklama: "Varlık, ilişki ve anahtar kavramları", dosya_yolu: hafta2 });
  kontrol("İkinci materyal eklendi", !r.error, r.error?.message);
  const sunum = yol(ders.WEB203, "taslak_sunum.pptx");
  r = await yukle(ayse, sunum, Buffer.from("PK sunum"), PPTX);
  kontrol("PowerPoint (pptx) dosyası yüklenebilir", !r.error, r.error?.message);
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "Taslak sunum", dosya_yolu: sunum }).select("id").single();
  const sunumId = r.data?.id;
  r = await yukle(ayse, yol(ders.WEB203, "not.txt"), Buffer.from("metin"), "text/plain");
  kontrol("İzin verilmeyen dosya türü (txt) reddedildi", !!r.error);
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "  ", dosya_yolu: hafta1 + "x" });
  kontrol("Boş başlık reddedildi", !!r.error);
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "Yanlış klasör", dosya_yolu: `${ders.WEB201}/olmayan.pdf` });
  kontrol("Başka dersin klasöründeki yol reddedildi", !!r.error);
  r = await ayse.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "Hayali dosya", dosya_yolu: `${ders.WEB203}/olmayan.pdf` });
  kontrol("Yüklenmemiş dosya için kayıt açılamadı", !!r.error);

  console.log("2) Başkaları yükleyemez");
  r = await yukle(mehmet, yol(ders.WEB203, "mehmet.pdf"), pdf("x"));
  kontrol("Başka dersin öğretmeni WEB203'e dosya yükleyemez", !!r.error);
  r = await mehmet.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "x", dosya_yolu: hafta1 });
  kontrol("Başka dersin öğretmeni WEB203'e kayıt ekleyemez", !!r.error);
  r = await yukle(elif, yol(ders.WEB203, "elif.pdf"), pdf("x"));
  kontrol("Öğrenci materyal dosyası yükleyemez", !!r.error);
  r = await elif.from("ders_materyalleri").insert({ ders_id: ders.WEB203, baslik: "x", dosya_yolu: hafta1 });
  kontrol("Öğrenci materyal kaydı ekleyemez", !!r.error);

  console.log("3) Kimler görebilir?");
  r = await elif.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB203);
  kontrol("Kayıtlı öğrenci (Elif) WEB203 materyallerini görür", r.data?.length === 3, JSON.stringify(r.error ?? r.data?.length));
  r = await elif.storage.from(KOVA).createSignedUrl(hafta1, 60);
  const f = r.data?.signedUrl ? await fetch(r.data.signedUrl) : null;
  kontrol("Kayıtlı öğrenci PDF'i indirir", !!f?.ok && Buffer.from(await f.arrayBuffer()).subarray(0, 4).toString() === "%PDF");
  r = await emre.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB203);
  kontrol("Kayıtlı olmayan öğrenci (Emre) göremez", !r.error && r.data.length === 0);
  kontrol("Kayıtlı olmayan öğrenci dosyayı açamaz", !(await acabilir(emre, hafta1)));
  r = await mehmet.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB203);
  kontrol("Başka dersin öğretmeni göremez", !r.error && r.data.length === 0);
  kontrol("Başka dersin öğretmeni dosyayı açamaz", !(await acabilir(mehmet, hafta1)));
  r = await anon.from("ders_materyalleri").select("id");
  kontrol("Giriş yapmamış kişi göremez", !!r.error || r.data.length === 0);
  r = await yon.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB203);
  kontrol("Yönetici görür", r.data?.length === 3);

  console.log("4) Dersten çıkarılan öğrenci erişimini kaybeder");
  r = await yon.from("kayitlar").delete().eq("ogrenci_id", zeynep.uid).eq("ders_id", ders.WEB203).select("id");
  kontrol("Yönetici Zeynep'i WEB203'ten çıkardı", r.data?.length === 1, r.error?.message);
  r = await zeynep.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB203);
  kontrol("Çıkarılan öğrenci materyalleri göremez", !r.error && r.data.length === 0);
  kontrol("Çıkarılan öğrenci dosyayı açamaz", !(await acabilir(zeynep, hafta1)));
  r = await yon.from("kayitlar").insert({ ogrenci_id: zeynep.uid, ders_id: ders.WEB203 });
  kontrol("Yönetici Zeynep'i geri ekledi", !r.error, r.error?.message);
  kontrol("Geri eklenen öğrenci dosyayı yeniden açar", await acabilir(zeynep, hafta1));

  console.log("5) Silme");
  r = await elif.from("ders_materyalleri").delete().eq("id", sunumId).select("id");
  kontrol("Öğrenci materyal silemez", !!r.error || r.data.length === 0);
  await elif.storage.from(KOVA).remove([sunum]);
  kontrol("Öğrenci dosyayı Storage'dan silemez", await acabilir(ayse, sunum));
  r = await mehmet.from("ders_materyalleri").delete().eq("id", sunumId).select("id");
  kontrol("Başka dersin öğretmeni silemez", !!r.error || r.data.length === 0);
  r = await ayse.from("ders_materyalleri").delete().eq("id", sunumId).select("dosya_yolu");
  kontrol("Dersin öğretmeni materyali siler", r.data?.length === 1, r.error?.message);
  await ayse.storage.from(KOVA).remove([sunum]);
  kontrol("Dosya Storage'dan da silindi", !(await acabilir(yon, sunum)));

  console.log("6) Yönetici başka bir derse materyal yükler");
  const html = yol(ders.WEB201, "html_temelleri.pdf");
  r = await yukle(yon, html, pdf("WEB201 - HTML Temelleri"));
  r = !r.error && await yon.from("ders_materyalleri").insert({ ders_id: ders.WEB201, baslik: "HTML Temelleri", aciklama: "Etiketler, sayfa yapısı, formlar", dosya_yolu: html });
  kontrol("Yönetici WEB201'e materyal yükledi", r && !r.error, r?.error?.message);
  r = await elif.from("ders_materyalleri").select("id").eq("ders_id", ders.WEB201);
  kontrol("WEB201'e kayıtlı Elif bu materyali görür", r.data?.length === 1);

  console.log(`\nSONUÇ: ${gecti} geçti, ${kaldi} kaldı`);
  process.exit(kaldi ? 1 : 0);
})().catch((e) => { console.error("DURDU:", e.message); process.exit(2); });
