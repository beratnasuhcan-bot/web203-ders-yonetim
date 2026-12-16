// =====================================================================
//  Arayüz (uçtan uca) testi: Playwright ile uygulamanın bütün işlevlerini
//  gerçek bir tarayıcıda dener.
//
//  Çalıştırma (yerel Supabase + çalışan uygulama ile):
//    npx supabase db reset && npm run build && npm start
//    node testler/arayuz-testi.mjs
// =====================================================================

import { execFileSync, execSync } from "node:child_process";
import { createRequire } from "node:module";

// Playwright projede kurulu değilse genel (global) kurulumdan yüklenir.
const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright");
} catch {
  playwright = require(execSync("npm root -g").toString().trim() + "/playwright");
}
const { chromium } = playwright;
import { mkdirSync, writeFileSync } from "node:fs";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const DB_URL = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const KLASOR = "testler/ekran-goruntuleri";
const SIFRE = "Test-Sifre-123";
const ek = Date.now().toString(36);
mkdirSync(KLASOR, { recursive: true });

let basarili = 0;
let basarisiz = 0;
function dogrula(kosul, aciklama) {
  if (kosul) { basarili++; console.log(`  ✔ ${aciklama}`); }
  else { basarisiz++; console.log(`  ✘ ${aciklama}`); }
}
const sql = (k) =>
  execFileSync("psql", [DB_URL, "-tAc", k], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

const tarayici = await chromium.launch();

async function yeniSayfa() {
  const ctx = await tarayici.newContext({ locale: "tr-TR", viewport: { width: 1280, height: 900 } });
  return ctx.newPage();
}
async function ekran(sayfa, ad) {
  await sayfa.screenshot({ path: `${KLASOR}/${ad}.png`, fullPage: true });
}
// Beklenen metni içeren bildirim kutusu görünene kadar bekler.
async function bildirim(sayfa, beklenen) {
  const k = sayfa.locator(".kutu", { hasText: beklenen }).first();
  try {
    await k.waitFor({ timeout: 10000 });
    return (await k.textContent())?.trim() ?? "";
  } catch {
    const tum = await sayfa.locator(".kutu").allTextContents();
    console.log("      (görünen bildirimler:", JSON.stringify(tum), ")");
    return "";
  }
}

async function hesapAc(ad, soyad, kisa) {
  const s = await yeniSayfa();
  const email = `${kisa}.${ek}@test.local`;
  await s.goto(`${APP}/kayit`);
  await s.fill('input[name="ad"]', ad);
  await s.fill('input[name="soyad"]', soyad);
  await s.fill('input[name="email"]', email);
  await s.fill('input[name="sifre"]', SIFRE);
  await s.click('button[type="submit"]');
  await s.waitForURL("**/panel");
  return { s, email };
}

async function girisYap(email) {
  const s = await yeniSayfa();
  await s.goto(`${APP}/giris`);
  await s.fill('input[name="email"]', email);
  await s.fill('input[name="sifre"]', SIFRE);
  await s.click('button[type="submit"]');
  await s.waitForURL("**/panel");
  return s;
}

try {
  console.log("\n▶ Oturum ve korumalı sayfalar");
  const anon = await yeniSayfa();
  await anon.goto(`${APP}/yonetim`);
  dogrula(anon.url().endsWith("/giris"), "Oturum açmamış kullanıcı korumalı sayfadan giriş sayfasına yönlendirilir");
  await ekran(anon, "01-giris");

  await anon.goto(`${APP}/giris`);
  await anon.fill('input[name="email"]', "yok@test.local");
  await anon.fill('input[name="sifre"]', "yanlis-sifre");
  await anon.click('button[type="submit"]');
  dogrula((await bildirim(anon, "hatalı")).includes("hatalı"), "Yanlış şifreyle giriş reddedilir");

  console.log("\n▶ Hesap açma");
  const yon = await hesapAc("Yasemin", "Yılmaz", "yonetici");
  const ogt = await hesapAc("Ahmet", "Demir", "ogretmen");
  const ali = await hesapAc("Ali", "Kaya", "ali");
  const zey = await hesapAc("Zeynep", "Arslan", "zeynep");
  await ekran(ali.s, "02-ogrenci-panel");
  dogrula((await ali.s.textContent('[data-test="kullanici-adi"]')).includes("Ali Kaya"), "Panelde kullanıcının adı görünür");
  dogrula((await ali.s.textContent('[data-test="kullanici-rolu"]')) === "Öğrenci", "Yeni hesabın rolü Öğrenci");

  // İlk yönetici Supabase panelinden atanır
  sql(`update public.kullanicilar k set rol='yonetici' from auth.users u where u.id=k.id and u.email='${yon.email}'`);

  console.log("\n▶ Yönetici: rolleri değiştirir");
  await yon.s.goto(`${APP}/yonetim/kullanicilar`);
  dogrula((await yon.s.textContent('[data-test="kullanici-rolu"]')) === "Yönetici", "Yönetici rolü üst menüde görünür");
  const satir = yon.s.locator("tr", { hasText: "Ahmet Demir" });
  await satir.locator("select").selectOption("ogretmen");
  await satir.locator("button").click();
  dogrula((await bildirim(yon.s, "güncellendi")).includes("güncellendi"), "Yönetici Ahmet'i öğretmen yaptı");
  await ekran(yon.s, "03-yonetici-kullanicilar");

  console.log("\n▶ Öğrenci yönetici sayfasına giremez");
  await ali.s.goto(`${APP}/yonetim/kullanicilar`);
  dogrula(ali.s.url().includes("/panel") && (await bildirim(ali.s, "yetkiniz yok")).includes("yetkiniz yok"), "Öğrenci yönetim sayfasından geri çevrilir");

  console.log("\n▶ Öğretmen: ders açar, günceller, ödev ekler");
  await ogt.s.goto(`${APP}/dersler`);
  await ogt.s.click("summary:has-text('Yeni ders aç')");
  await ogt.s.fill('input[name="kod"]', `WEB203-${ek}`);
  await ogt.s.fill('input[name="ad"]', "Veritabanı");
  await ogt.s.fill('textarea[name="aciklama"]', "Final projesi dersi");
  await ogt.s.click("button:has-text('Dersi aç')");
  dogrula((await bildirim(ogt.s, "Ders açıldı")).includes("Ders açıldı"), "Öğretmen kendi adına ders açtı");
  await ogt.s.click(`a:has-text("Veritabanı")`);
  await ogt.s.waitForURL(/\/dersler\/\d+/);
  const dersUrl = ogt.s.url().split("?")[0];
  await ogt.s.click("summary:has-text('Ders bilgilerini güncelle')");
  await ogt.s.fill('input[name="ad"]', "Veritabanı Yönetim Sistemleri");
  await ogt.s.click("button:has-text('Kaydet')");
  dogrula((await bildirim(ogt.s, "güncellendi")).includes("güncellendi"), "Öğretmen ders bilgilerini güncelledi");

  async function odevEkle(baslik, tarih) {
    const bolum = ogt.s.locator("details", { hasText: "Yeni ödev ekle" });
    if (!(await bolum.evaluate((d) => d.open))) await bolum.locator("summary").click();
    await bolum.locator('input[name="baslik"]').fill(baslik);
    await bolum.locator('textarea[name="aciklama"]').fill(`${baslik} açıklaması`);
    await bolum.locator('input[name="son_teslim"]').fill(tarih);
    await bolum.locator("button:has-text('Ödevi ekle')").click();
    await ogt.s.locator("article", { hasText: baslik }).waitFor({ timeout: 10000 });
    return bildirim(ogt.s, "Ödev eklendi");
  }
  dogrula((await odevEkle("ER Diyagramı", "2030-01-15T23:59")).includes("Ödev eklendi"), "Öğretmen ödev ekledi");
  dogrula((await odevEkle("Normalizasyon", "2024-01-01T12:00")).includes("Ödev eklendi"), "Son tarihi geçmiş ödev eklendi");
  await ekran(ogt.s, "04-ogretmen-ders");

  console.log("\n▶ Öğrenci: derse kaydolur, ikinci kayıt reddedilir");
  await ali.s.goto(`${APP}/dersler`);
  await ekran(ali.s, "05-ogrenci-dersler");
  const dersSatiri = ali.s.locator("tr", { hasText: `WEB203-${ek}` });
  dogrula((await dersSatiri.textContent()).includes("Ahmet Demir"), "Ders listesi öğretmenin adıyla görünür");
  await dersSatiri.locator("button:has-text('Kaydol')").click();
  dogrula((await bildirim(ali.s, "kaydoldunuz")).includes("kaydoldunuz"), "Öğrenci derse kaydoldu");
  await ali.s.locator("tr", { hasText: `WEB203-${ek}` }).locator("button:has-text('Kaydol')").click();
  const ikinci = await bildirim(ali.s, "zaten kayıtlısınız");
  dogrula(ikinci.includes("zaten kayıtlısınız"), `İkinci kayıt reddedildi ve nedeni bildirildi: "${ikinci}"`);
  await ekran(ali.s, "06-ikinci-kayit-reddi");
  await ali.s.goto(`${APP}/derslerim`);
  dogrula((await ali.s.textContent("main")).includes("Veritabanı Yönetim Sistemleri"), "Ders 'Derslerim' listesinde");

  console.log("\n▶ Öğrenci: ödevleri görür, dosyalı teslim yapar");
  await ali.s.goto(`${APP}/odevlerim`);
  const odevMetni = await ali.s.textContent("main");
  dogrula(odevMetni.includes("ER Diyagramı") && odevMetni.includes("15.01.2030"), "Ödev ve son teslim tarihi görünür");
  const kart = ali.s.locator("article", { hasText: "ER Diyagramı" });
  await kart.locator('textarea[name="metin"]').fill("ER diyagramım ektedir.");
  await kart.locator('input[name="baglanti"]').fill("https://github.com/ornek/er");
  writeFileSync("/tmp/odev-ali.pdf", "%PDF-1.4\n% test dosyasi\n");
  await kart.locator('input[name="dosya"]').setInputFiles("/tmp/odev-ali.pdf");
  await kart.locator("button:has-text('Teslim et')").click();
  await ali.s.locator("article", { hasText: "ER Diyagramı" }).locator(".kutu.bilgi").waitFor();
  dogrula(true, "Öğrenci dosyalı teslim yaptı");
  const gecKart = ali.s.locator("article", { hasText: "Normalizasyon" });
  await gecKart.locator('textarea[name="metin"]').fill("Geç kaldım ama teslim ediyorum.");
  await gecKart.locator("button:has-text('Teslim et')").click();
  await ali.s.locator("article", { hasText: "Normalizasyon" }).locator(".kutu.bilgi").waitFor();
  dogrula((await ali.s.locator("article", { hasText: "Normalizasyon" }).textContent()).includes("Geç teslim"), "Geç teslim kabul edildi ve işaretlendi");
  await ekran(ali.s, "07-ogrenci-odevler");

  console.log("\n▶ Öğretmen: teslimleri öğrenci adıyla görür, dosyayı açar, puanlar");
  await ogt.s.goto(dersUrl);
  const odevKarti = ogt.s.locator("article", { hasText: "ER Diyagramı" });
  dogrula((await odevKarti.textContent()).includes("Ali Kaya"), "Teslim, öğrencinin adıyla görünür");
  const dosyaLinki = await odevKarti.locator('a:has-text("Dosyayı aç")').getAttribute("href");
  const dosyaYaniti = await ogt.s.request.get(`${APP}${dosyaLinki}`);
  dogrula(dosyaYaniti.ok() && (await dosyaYaniti.text()).startsWith("%PDF"), "Öğretmen teslim dosyasını açtı");
  await odevKarti.locator('input[name="puan"]').fill("90");
  await odevKarti.locator("button:has-text('Kaydet')").click();
  dogrula((await bildirim(ogt.s, "Puan kaydedildi")).includes("Puan kaydedildi"), "Öğretmen 90 puan verdi");
  await ekran(ogt.s, "08-ogretmen-puanlama");

  console.log("\n▶ Başkası dosyayı açamaz");
  const zeyDosya = await zey.s.request.get(`${APP}${dosyaLinki}`, { maxRedirects: 0 });
  dogrula(zeyDosya.status() === 403, "Başka öğrenci dosyayı açamaz (403)");

  console.log("\n▶ Yönetici: ders açar, öğrenci kaydeder, her şeyi görür, kaydı siler");
  await yon.s.goto(`${APP}/dersler`);
  await yon.s.click("summary:has-text('Yeni ders aç')");
  await yon.s.fill('input[name="kod"]', `MAT101-${ek}`);
  await yon.s.fill('input[name="ad"]', "Matematik");
  await yon.s.selectOption('select[name="ogretmen_id"]', { label: "Ahmet Demir" });
  await yon.s.click("button:has-text('Dersi aç')");
  dogrula((await bildirim(yon.s, "Ders açıldı")).includes("Ders açıldı"), "Yönetici ders açıp öğretmen atadı");

  await yon.s.goto(`${APP}/yonetim`);
  await yon.s.selectOption('select[name="ogrenci_id"]', { label: "Zeynep Arslan" });
  await yon.s.selectOption('select[name="ders_id"]', { label: `MAT101-${ek} – Matematik` });
  await yon.s.click("button:has-text('Öğrenciyi derse kaydet')");
  dogrula((await bildirim(yon.s, "kaydedildi")).includes("kaydedildi"), "Yönetici öğrenciyi derse kaydetti");
  const yonetimMetni = await yon.s.textContent("main");
  dogrula(yonetimMetni.includes("ER Diyagramı") && yonetimMetni.includes("Ali Kaya") && yonetimMetni.includes("90"), "Yönetici bütün kayıt, ödev ve teslimleri görür");
  await ekran(yon.s, "09-yonetici-genel");

  await yon.s.locator("tr", { hasText: "Ali Kaya" }).filter({ hasText: "WEB203" }).locator("button:has-text('Kaydı sil')").click();
  dogrula((await bildirim(yon.s, "silindi")).includes("silindi"), "Yönetici Ali'nin ders kaydını sildi");

  console.log("\n▶ Kayıt silindikten sonra öğrenci");
  await ali.s.goto(`${APP}/derslerim`);
  dogrula(!(await ali.s.textContent("main")).includes("Veritabanı Yönetim"), "Ders kayıtlı dersler listesinden çıktı");
  await ali.s.goto(`${APP}/odevlerim`);
  dogrula(!(await ali.s.textContent("main")).includes("ER Diyagramı"), "Öğrenci o dersin ödevlerine erişemez");
  await ali.s.goto(`${APP}/teslimlerim`);
  const tMetin = await ali.s.textContent("main");
  dogrula(tMetin.includes("ER Diyagramı") && tMetin.includes("90"), "Öğrenci teslimini ve puanını (90) hâlâ görür");
  await ekran(ali.s, "10-kayit-silindikten-sonra-teslimler");

  console.log("\n▶ Oturumu kapatma");
  await ali.s.click("button:has-text('Oturumu kapat')");
  await ali.s.waitForURL("**/giris");
  await ali.s.goto(`${APP}/panel`);
  dogrula(ali.s.url().endsWith("/giris"), "Oturum kapatıldı; korumalı sayfaya erişilemiyor");
} catch (e) {
  basarisiz++;
  console.error("HATA:", e);
} finally {
  await tarayici.close();
}

console.log(`\nSonuç: ${basarili} başarılı, ${basarisiz} başarısız`);
process.exit(basarisiz === 0 ? 0 : 1);
