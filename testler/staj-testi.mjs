// Staj dosyaları sayfasının kurallarını uygulamayı kullanmadan, doğrudan
// Supabase API'sine istek göndererek dener (RLS, sütun yetkileri, Storage).
// Örnek hesapları kullanır (yoksa açar). Sonunda gösterim için iki örnek
// dosya bırakır: Elif'in onaylanmış staj defteri, Can'ın bekleyen raporu.
//
//   YONETICI_EMAIL=... YONETICI_SIFRE=... node testler/staj-testi.mjs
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
const KOVA = "staj-dosyalari";

const yeni = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function oturum(email, sifre = SIFRE, ad, soyad) {
  let s = yeni();
  let r = await s.auth.signInWithPassword({ email, password: sifre });
  if (r.error && ad) {
    await yeni().auth.signUp({ email, password: sifre, options: { data: { ad, soyad } } });
    s = yeni();
    r = await s.auth.signInWithPassword({ email, password: sifre });
  }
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
const yukle = (s, yol, govde = pdf("Staj belgesi"), tur = "application/pdf") =>
  s.storage.from(KOVA).upload(yol, govde, { contentType: tur });
const dosyaVarMi = async (s, yol) => !(await s.storage.from(KOVA).createSignedUrl(yol, 60)).error;

(async () => {
  const yon = await oturum(YONETICI_EMAIL, YONETICI_SIFRE);
  const elif = await oturum("elif.demir@example.com", SIFRE, "Elif", "Demir");
  const can = await oturum("can.ozturk@example.com", SIFRE, "Can", "Öztürk");
  const ayse = await oturum("ayse.yilmaz@example.com", SIFRE, "Ayşe", "Yılmaz");
  const { data: ayseProfil } = await ayse.from("kullanicilar").select("rol").eq("id", ayse.uid).single();
  if (ayseProfil?.rol !== "ogretmen") await yon.from("kullanicilar").update({ rol: "ogretmen" }).eq("id", ayse.uid);
  const anon = yeni();
  let r;

  console.log("1) Öğrenci staj dosyası yükler");
  const elifYol = `${elif.uid}/${Date.now()}-staj_defteri.pdf`;
  r = await yukle(elif, elifYol);
  kontrol("Elif PDF'i kendi klasörüne yükledi", !r.error, r.error?.message);
  r = await elif.from("staj_dosyalari").insert({ ogrenci_id: elif.uid, tur: "staj_defteri", aciklama: "2026 yaz stajı – ABC Yazılım", dosya_yolu: elifYol }).select("id, durum").single();
  kontrol("Kayıt oluştu ve durumu 'bekliyor'", !r.error && r.data.durum === "bekliyor", r.error?.message);
  const elifId = r.data?.id;

  console.log("2) Öğrencinin yapamadıkları");
  r = await elif.from("staj_dosyalari").insert({ ogrenci_id: elif.uid, tur: "diger", dosya_yolu: elifYol + "x", durum: "onaylandi" });
  kontrol("Kendi dosyasını 'onaylandı' olarak ekleyemez (sütun yetkisi)", !!r.error);
  r = await yukle(elif, `${elif.uid}/${Date.now()}-not.txt`, Buffer.from("metin"), "text/plain");
  kontrol("PDF olmayan dosya yükleyemez", !!r.error);
  r = await yukle(elif, `${can.uid}/${Date.now()}-baskasi.pdf`);
  kontrol("Başka öğrencinin klasörüne yükleyemez", !!r.error);
  r = await elif.from("staj_dosyalari").insert({ ogrenci_id: elif.uid, tur: "diger", dosya_yolu: `${elif.uid}/olmayan-dosya.pdf` });
  kontrol("Yüklenmemiş bir dosya için kayıt açamaz", !!r.error);
  r = await elif.from("staj_dosyalari").insert({ ogrenci_id: can.uid, tur: "diger", dosya_yolu: elifYol });
  kontrol("Başkası adına kayıt açamaz", !!r.error);
  r = await elif.from("staj_dosyalari").update({ durum: "onaylandi" }).eq("id", elifId).select("id");
  kontrol("Kendi dosyasının durumunu değiştiremez", !!r.error || r.data.length === 0);

  console.log("3) Başkaları göremez");
  r = await can.from("staj_dosyalari").select("id").eq("ogrenci_id", elif.uid);
  kontrol("Başka öğrenci Elif'in kaydını göremez", !r.error && r.data.length === 0);
  kontrol("Başka öğrenci Elif'in dosyasını açamaz", !(await dosyaVarMi(can, elifYol)));
  r = await ayse.from("staj_dosyalari").select("id");
  kontrol("Öğretmen staj kayıtlarını göremez", !!r.error || r.data.length === 0);
  kontrol("Öğretmen staj dosyasını açamaz", !(await dosyaVarMi(ayse, elifYol)));
  r = await yukle(ayse, `${ayse.uid}/${Date.now()}-ogretmen.pdf`);
  kontrol("Öğretmen staj dosyası yükleyemez", !!r.error);
  r = await anon.from("staj_dosyalari").select("id");
  kontrol("Giriş yapmamış kişi göremez", !!r.error || r.data.length === 0);

  console.log("4) Yönetici inceler");
  r = await yon.from("staj_dosyalari").select("id, ogrenci:kullanicilar(ad, soyad)").eq("id", elifId).single();
  kontrol("Yönetici kaydı öğrenci adıyla görür", r.data?.ogrenci?.ad === "Elif", JSON.stringify(r.error ?? r.data));
  r = await yon.storage.from(KOVA).createSignedUrl(elifYol, 60);
  const f = r.data?.signedUrl ? await fetch(r.data.signedUrl) : null;
  kontrol("Yönetici PDF'i açar", !!f?.ok && Buffer.from(await f.arrayBuffer()).subarray(0, 4).toString() === "%PDF");
  r = await yon.from("staj_dosyalari").update({ durum: "onaylandi", yonetici_notu: "Staj defteri eksiksiz, onaylandı." }).eq("id", elifId).select("durum, incelenme_tarihi").single();
  kontrol("Yönetici onayladı, inceleme zamanı yazıldı", r.data?.durum === "onaylandi" && !!r.data.incelenme_tarihi, r.error?.message);
  r = await yon.from("staj_dosyalari").update({ durum: "kabul" }).eq("id", elifId);
  kontrol("Geçersiz durum reddedilir (CHECK)", r.error?.code === "23514", r.error?.code);

  console.log("5) İncelenmiş dosya korunur");
  r = await elif.from("staj_dosyalari").delete().eq("id", elifId).select("id");
  kontrol("Öğrenci onaylanmış kaydı silemez", !!r.error || r.data.length === 0);
  await elif.storage.from(KOVA).remove([elifYol]);
  kontrol("Öğrenci onaylanmış dosyayı Storage'dan silemez", await dosyaVarMi(yon, elifYol));
  r = await elif.from("staj_dosyalari").select("durum, yonetici_notu").eq("id", elifId).single();
  kontrol("Öğrenci onay durumunu ve notu görür", r.data?.durum === "onaylandi" && !!r.data.yonetici_notu);

  console.log("6) İncelenmemiş dosya silinebilir");
  const geciciYol = `${elif.uid}/${Date.now()}-yanlis_dosya.pdf`;
  await yukle(elif, geciciYol);
  r = await elif.from("staj_dosyalari").insert({ ogrenci_id: elif.uid, tur: "diger", dosya_yolu: geciciYol }).select("id").single();
  const geciciId = r.data?.id;
  r = await elif.from("staj_dosyalari").delete().eq("id", geciciId).select("id");
  kontrol("Öğrenci bekleyen kaydını siler", !r.error && r.data.length === 1, r.error?.message);
  r = await elif.storage.from(KOVA).remove([geciciYol]);
  kontrol("Öğrenci bekleyen dosyasını Storage'dan siler", !(await dosyaVarMi(yon, geciciYol)), r.error?.message);

  console.log("7) Gösterim için bekleyen bir dosya (Can)");
  const canYol = `${can.uid}/${Date.now()}-staj_raporu.pdf`;
  r = await yukle(can, canYol);
  r = !r.error && await can.from("staj_dosyalari").insert({ ogrenci_id: can.uid, tur: "staj_raporu", aciklama: "Yaz stajı raporu – XYZ Bilişim", dosya_yolu: canYol });
  kontrol("Can staj raporunu yükledi (bekliyor)", r && !r.error, r?.error?.message);

  console.log(`\nSONUÇ: ${gecti} geçti, ${kaldi} kaldı`);
  process.exit(kaldi ? 1 : 0);
})().catch((e) => { console.error("DURDU:", e.message); process.exit(2); });
