// =====================================================================
//  Erişim kuralları testi
//
//  Uygulamayı kullanmadan, doğrudan Supabase API'sine (REST + Storage)
//  öğrenci / öğretmen / yönetici / oturum açmamış kullanıcı olarak istek
//  gönderir ve proje belgesindeki bütün kısıt ve erişim kurallarının
//  VERİTABANINDA uygulandığını doğrular.
//
//  Çalıştırma (yerel Supabase ile):
//    npx supabase start
//    npx supabase db reset
//    npm run test:rls
//
//  Not: İlk yöneticiyi atamak için (Supabase panelinden yapılan işlemi
//  taklit eder) yerel veritabanına psql ile bağlanır.
// =====================================================================

import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANAHTAR =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const DB_URL = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const KOVA = "teslim-dosyalari";
const SIFRE = "Test-Sifre-123";
const ek = Date.now().toString(36);

let basarili = 0;
let basarisiz = 0;

function dogrula(kosul, aciklama, ayrinti) {
  if (kosul) {
    basarili++;
    console.log(`  ✔ ${aciklama}`);
  } else {
    basarisiz++;
    console.log(`  ✘ ${aciklama}`);
    if (ayrinti !== undefined) console.log("      ayrıntı:", JSON.stringify(ayrinti));
  }
}

function baslik(yazi) {
  console.log(`\n▶ ${yazi}`);
}

function sql(komut) {
  return execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-tAc", komut], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function yeniIstemci() {
  return createClient(URL, ANAHTAR, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function hesapAc(kisaAd, ad, soyad, ekVeri = {}) {
  const c = yeniIstemci();
  const email = `${kisaAd}.${ek}@test.local`;
  const { data, error } = await c.auth.signUp({
    email,
    password: SIFRE,
    options: { data: { ad, soyad, ...ekVeri } },
  });
  if (error) throw new Error(`${kisaAd} hesabı açılamadı: ${error.message}`);
  return { c, id: data.user.id, email };
}

const reddedildi = (sonuc) => sonuc.error !== null || (Array.isArray(sonuc.data) && sonuc.data.length === 0);

async function main() {
  console.log(`Supabase: ${URL}`);

  // ------------------------------------------------------------------
  baslik("2.1 Hesap açma: profil otomatik olarak öğrenci rolüyle oluşur");
  const yon = await hesapAc("yonetici", "Yasemin", "Yönetici");
  const ogr1 = await hesapAc("ogretmen1", "Ahmet", "Öğretmen");
  const ogr2 = await hesapAc("ogretmen2", "Ayşe", "Hoca");
  const s1 = await hesapAc("ogrenci1", "Ali", "Öğrenci");
  const s2 = await hesapAc("ogrenci2", "Zeynep", "Kaya");
  // Kayıt olurken kendine yönetici rolü vermeye çalışan kullanıcı
  const s3 = await hesapAc("ogrenci3", "Can", "Hileci", { rol: "yonetici" });

  const { data: kendiProfilim } = await s3.c.from("kullanicilar").select("ad, soyad, rol").eq("id", s3.id).single();
  dogrula(kendiProfilim?.rol === "ogrenci", "Yeni hesap 'ogrenci' rolüyle oluştu (meta veride rol: yonetici gönderilse bile)", kendiProfilim);
  dogrula(kendiProfilim?.ad === "Can" && kendiProfilim?.soyad === "Hileci", "Ad ve soyad profile yazıldı");

  // İlk yönetici Supabase panelinden atanır (SQL Editor'de auth.uid() boştur)
  sql(`update public.kullanicilar set rol = 'yonetici' where id = '${yon.id}'`);
  dogrula(sql(`select rol from public.kullanicilar where id = '${yon.id}'`) === "yonetici", "İlk yönetici panelden (SQL) atanabildi");

  // ------------------------------------------------------------------
  baslik("Oturum açmamış kullanıcı hiçbir veriye erişemez");
  const anon = yeniIstemci();
  for (const tablo of ["kullanicilar", "dersler", "kayitlar", "odevler", "teslimler"]) {
    const r = await anon.from(tablo).select("*");
    dogrula(r.error !== null || r.data.length === 0, `anon → ${tablo} okunamadı`, r.error?.message ?? r.data);
  }
  const anonEkle = await anon.from("dersler").insert({ kod: "X", ad: "X", ogretmen_id: ogr1.id });
  dogrula(anonEkle.error !== null, "anon → ders ekleyemez");

  // ------------------------------------------------------------------
  baslik("Rol değiştirme: yalnızca yönetici");
  let r = await s1.c.from("kullanicilar").update({ rol: "yonetici" }).eq("id", s1.id).select();
  dogrula(reddedildi(r), "Öğrenci kendi rolünü değiştiremez", r);
  r = await s1.c.from("kullanicilar").update({ ad: "Başka" }).eq("id", s1.id).select();
  dogrula(r.error !== null, "Öğrenci profilinde rol dışı sütunu da değiştiremez (sütun yetkisi yok)");

  r = await yon.c.from("kullanicilar").update({ rol: "ogretmen" }).in("id", [ogr1.id, ogr2.id]).select();
  dogrula(!r.error && r.data.length === 2, "Yönetici iki kullanıcıyı öğretmen yaptı", r.error);

  r = await ogr1.c.from("kullanicilar").update({ rol: "yonetici" }).eq("id", ogr1.id).select();
  dogrula(reddedildi(r), "Öğretmen kendi rolünü değiştiremez", r);
  dogrula(sql(`select rol from public.kullanicilar where id = '${ogr1.id}'`) === "ogretmen", "Öğretmenin rolü değişmedi");

  r = await yon.c.from("kullanicilar").update({ rol: "ogrenci" }).eq("id", yon.id).select();
  dogrula(r.error !== null, "Son yönetici kendi rolünü düşüremez", r.data);

  // ------------------------------------------------------------------
  baslik("kullanicilar: kim kimi görür");
  let { data: gorulen } = await s1.c.from("kullanicilar").select("id, rol");
  let idler = new Set(gorulen.map((k) => k.id));
  dogrula(idler.has(s1.id), "Öğrenci kendi profilini görür");
  dogrula(idler.has(ogr1.id) && idler.has(ogr2.id), "Öğrenci öğretmenlerin profillerini görür");
  dogrula(!idler.has(s2.id) && !idler.has(yon.id), "Öğrenci başka öğrencileri ve yöneticiyi göremez", gorulen);

  ({ data: gorulen } = await yon.c.from("kullanicilar").select("id"));
  dogrula(gorulen.length >= 6, "Yönetici bütün profilleri görür");

  // ------------------------------------------------------------------
  baslik("2.3 Dersler");
  r = await ogr1.c.from("dersler").insert({ kod: `WEB203-${ek}`, ad: "Veritabanı", ogretmen_id: ogr1.id }).select().single();
  dogrula(!r.error, "Öğretmen kendi adına ders açtı", r.error);
  const ders1 = r.data;

  r = await ogr1.c.from("dersler").insert({ kod: `X1-${ek}`, ad: "Başkasının adına", ogretmen_id: ogr2.id }).select();
  dogrula(r.error !== null, "Öğretmen başka öğretmen adına ders açamaz");

  r = await s1.c.from("dersler").insert({ kod: `X2-${ek}`, ad: "Öğrenci dersi", ogretmen_id: ogr1.id }).select();
  dogrula(r.error !== null, "Öğrenci ders açamaz");

  r = await yon.c.from("dersler").insert({ kod: `MAT101-${ek}`, ad: "Matematik", ogretmen_id: ogr2.id }).select().single();
  dogrula(!r.error, "Yönetici ders açıp öğretmen atadı", r.error);
  const ders2 = r.data;

  r = await yon.c.from("dersler").insert({ kod: `X3-${ek}`, ad: "Öğrenci öğretmen", ogretmen_id: s1.id }).select();
  dogrula(r.error !== null, "Derse öğretmen rolünde olmayan kullanıcı atanamaz", r.error?.message);

  r = await yon.c.from("dersler").insert({ kod: `X4-${ek}`, ad: "Öğretmensiz" }).select();
  dogrula(r.error?.code === "23502", "Kısıt 1: öğretmensiz ders oluşturulamaz (NOT NULL)", r.error);

  r = await s1.c.from("dersler").select("id, ad, ogretmen:kullanicilar!dersler_ogretmen_id_fkey(ad, soyad)");
  dogrula(!r.error && r.data.length >= 2 && r.data.every((d) => d.ogretmen?.ad), "Öğrenci bütün dersleri öğretmen adıyla listeler", r.error ?? r.data);

  r = await ogr1.c.from("dersler").update({ ad: "Veritabanı Yönetim Sistemleri" }).eq("id", ders1.id).select();
  dogrula(!r.error && r.data.length === 1, "Öğretmen kendi dersinin bilgilerini günceller", r.error);

  r = await ogr1.c.from("dersler").update({ ad: "Hack" }).eq("id", ders2.id).select();
  dogrula(reddedildi(r), "Öğretmen başkasının dersini güncelleyemez");

  r = await ogr1.c.from("dersler").update({ ogretmen_id: ogr2.id }).eq("id", ders1.id).select();
  dogrula(reddedildi(r), "Öğretmen kendi dersinin öğretmenini değiştiremez", r);

  r = await s1.c.from("dersler").update({ ad: "Hack" }).eq("id", ders1.id).select();
  dogrula(reddedildi(r), "Öğrenci ders güncelleyemez");

  r = await yon.c.from("dersler").delete().eq("id", ders1.id).select();
  dogrula(r.error !== null, "Ders silme kimseye açık değil (reddedilir)");

  // ------------------------------------------------------------------
  baslik("2.4 Derse kayıt");
  r = await s1.c.from("kayitlar").insert({ ogrenci_id: s1.id, ders_id: ders1.id }).select().single();
  dogrula(!r.error, "Öğrenci kendini derse kaydetti", r.error);
  const kayit1 = r.data;

  r = await s1.c.from("kayitlar").insert({ ogrenci_id: s1.id, ders_id: ders1.id });
  dogrula(r.error?.code === "23505", "Kısıt 2: aynı derse ikinci kayıt reddedilir (unique)", r.error);

  r = await s1.c.from("kayitlar").insert({ ogrenci_id: s2.id, ders_id: ders1.id });
  dogrula(r.error !== null, "Öğrenci başka bir öğrenciyi kaydedemez");

  r = await ogr1.c.from("kayitlar").insert({ ogrenci_id: s2.id, ders_id: ders1.id });
  dogrula(r.error !== null, "Öğretmen öğrenci kaydedemez");

  r = await yon.c.from("kayitlar").insert({ ogrenci_id: s2.id, ders_id: ders1.id }).select();
  dogrula(!r.error, "Yönetici öğrenciyi derse kaydetti", r.error);

  r = await yon.c.from("kayitlar").insert({ ogrenci_id: ogr2.id, ders_id: ders1.id });
  dogrula(r.error !== null, "Öğretmen rolündeki kullanıcı derse öğrenci olarak kaydedilemez");

  r = await s1.c.from("kayitlar").select("ders_id, ogrenci_id");
  dogrula(r.data.length === 1 && r.data[0].ogrenci_id === s1.id, "Öğrenci yalnızca kendi kayıtlarını görür", r.data);

  r = await ogr1.c.from("kayitlar").select("ogrenci_id, ogrenci:kullanicilar!kayitlar_ogrenci_id_fkey(ad, soyad)").eq("ders_id", ders1.id);
  dogrula(r.data?.length === 2 && r.data.every((k) => k.ogrenci?.ad), "Öğretmen kendi dersine kayıtlı öğrencileri adlarıyla görür", r.error ?? r.data);

  r = await ogr2.c.from("kayitlar").select("id").eq("ders_id", ders1.id);
  dogrula(r.data.length === 0, "Öğretmen başkasının dersinin kayıtlarını göremez");

  ({ data: gorulen } = await ogr1.c.from("kullanicilar").select("id"));
  idler = new Set(gorulen.map((k) => k.id));
  dogrula(idler.has(s1.id) && idler.has(s2.id) && !idler.has(s3.id) && !idler.has(yon.id),
    "Öğretmen yalnızca kendi derslerindeki öğrencileri görür (diğer öğrenciler/yönetici görünmez)");

  r = await s1.c.from("kayitlar").delete().eq("id", kayit1.id).select();
  dogrula(reddedildi(r), "Öğrenci kendi kaydını silemez (yalnızca yönetici)");
  r = await ogr1.c.from("kayitlar").delete().eq("id", kayit1.id).select();
  dogrula(reddedildi(r), "Öğretmen kayıt silemez");

  // s3 ders2'ye kayıtlı (ders1'e değil)
  await s3.c.from("kayitlar").insert({ ogrenci_id: s3.id, ders_id: ders2.id });

  // ------------------------------------------------------------------
  baslik("2.5 Ödevler");
  const gelecek = new Date(Date.now() + 7 * 86400000).toISOString();
  const gecmis = new Date(Date.now() - 86400000).toISOString();

  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "ER diyagramı", aciklama: "Çizin", son_teslim: gelecek }).select().single();
  dogrula(!r.error, "Öğretmen kendi dersine ödev ekledi", r.error);
  const odev1 = r.data;
  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "Süresi geçmiş ödev", son_teslim: gecmis }).select().single();
  const odevGec = r.data;
  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "Teslim edilmeyecek ödev", son_teslim: gelecek }).select().single();
  const odevBos = r.data;

  r = await ogr1.c.from("odevler").insert({ ders_id: ders2.id, baslik: "X", son_teslim: gelecek });
  dogrula(r.error !== null, "Öğretmen başkasının dersine ödev ekleyemez");
  r = await s1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "X", son_teslim: gelecek });
  dogrula(r.error !== null, "Öğrenci ödev ekleyemez");
  r = await yon.c.from("odevler").insert({ ders_id: ders1.id, baslik: "X", son_teslim: gelecek });
  dogrula(r.error !== null, "Yönetici ödev ekleyemez (yalnızca görür)");

  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, son_teslim: gelecek });
  dogrula(r.error?.code === "23502", "Kısıt 3: başlıksız ödev reddedilir", r.error);
  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "   ", son_teslim: gelecek });
  dogrula(r.error?.code === "23514", "Kısıt 3: boş (yalnızca boşluk) başlık reddedilir", r.error);
  r = await ogr1.c.from("odevler").insert({ ders_id: ders1.id, baslik: "Tarihsiz" });
  dogrula(r.error !== null, "Kısıt 3: son teslim tarihi olmayan ödev reddedilir", r.error);
  r = await sqlHata(`insert into public.odevler (baslik, son_teslim) values ('Derssiz', now())`);
  dogrula(r, "Kısıt 3: derse ait olmayan ödev reddedilir (ders_id NOT NULL)");

  r = await s1.c.from("odevler").select("id, son_teslim").eq("ders_id", ders1.id);
  dogrula(r.data.length === 3, "Öğrenci kayıtlı olduğu dersin ödevlerini ve son tarihlerini görür", r.data);
  r = await s3.c.from("odevler").select("id").eq("ders_id", ders1.id);
  dogrula(r.data.length === 0, "Kayıtlı olmayan öğrenci o dersin ödevlerini göremez");
  r = await ogr2.c.from("odevler").select("id").eq("ders_id", ders1.id);
  dogrula(r.data.length === 0, "Başka öğretmen bu dersin ödevlerini göremez");

  // ------------------------------------------------------------------
  baslik("2.5 Dosya yükleme (Storage, private bucket)");
  const pdf = new Blob(["%PDF-1.4 test dosyasi"], { type: "application/pdf" });
  const yol1 = `${s1.id}/${odev1.id}/odev.pdf`;
  r = await s1.c.storage.from(KOVA).upload(yol1, pdf);
  dogrula(!r.error, "Öğrenci kendi teslimi için dosya yükledi", r.error?.message);

  r = await s1.c.storage.from(KOVA).upload(`${s2.id}/${odev1.id}/sahte.pdf`, pdf);
  dogrula(r.error !== null, "Öğrenci başkasının klasörüne dosya yükleyemez");

  r = await s3.c.storage.from(KOVA).upload(`${s3.id}/${odev1.id}/x.pdf`, pdf);
  dogrula(r.error !== null, "Kayıtlı olmadığı dersin ödevine dosya yüklenemez");

  r = await ogr1.c.storage.from(KOVA).upload(`${ogr1.id}/${odev1.id}/x.pdf`, pdf);
  dogrula(r.error !== null, "Öğretmen teslim dosyası yükleyemez");

  r = await anon.storage.from(KOVA).upload(`x/${odev1.id}/x.pdf`, pdf);
  dogrula(r.error !== null, "Oturum açmamış kullanıcı dosya yükleyemez");

  const bucket = sql(`select public from storage.buckets where id = '${KOVA}'`);
  dogrula(bucket === "f", "Bucket herkese açık değil (private)");
  const herkeseAcik = await fetch(`${URL}/storage/v1/object/public/${KOVA}/${yol1}`);
  dogrula(!herkeseAcik.ok, "Dosya herkese açık bağlantıyla indirilemez", herkeseAcik.status);

  // ------------------------------------------------------------------
  baslik("2.5 Teslimler");
  r = await s1.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s1.id, metin: "Cevabım", puan: 100 });
  dogrula(r.error !== null, "Kısıt 5: puanı dolu teslim oluşturulamaz");

  r = await s1.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s2.id, metin: "Başkası adına" });
  dogrula(r.error !== null, "Öğrenci başkası adına teslim yapamaz");

  r = await s3.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s3.id, metin: "Kayıtsız" });
  dogrula(r.error !== null, "Kayıtlı olmadığı dersin ödevine teslim yapılamaz");

  r = await s1.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s1.id });
  dogrula(r.error?.code === "23514", "Metin veya bağlantı içermeyen teslim reddedilir", r.error);

  r = await s1.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s1.id, metin: "x", dosya_yolu: `${s2.id}/${odev1.id}/yok.pdf` });
  dogrula(r.error !== null, "Teslime başkasına ait / olmayan dosya yolu yazılamaz");

  const sahteTarih = "2000-01-01T00:00:00Z";
  r = await s1.c.from("teslimler")
    .insert({ odev_id: odev1.id, ogrenci_id: s1.id, metin: "Cevabım", baglanti: "https://github.com/ornek", dosya_yolu: yol1, teslim_tarihi: sahteTarih })
    .select().single();
  dogrula(r.error !== null, "Teslim tarihi istemciden gönderilemez (sütun yetkisi yok)");
  r = await s1.c.from("teslimler")
    .insert({ odev_id: odev1.id, ogrenci_id: s1.id, metin: "Cevabım", baglanti: "https://github.com/ornek", dosya_yolu: yol1 })
    .select().single();
  dogrula(!r.error && r.data.puan === null, "Öğrenci metin + bağlantı + dosyayla teslim yaptı; puan boş", r.error);
  const teslim1 = r.data;

  r = await s1.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s1.id, metin: "İkinci deneme" });
  dogrula(r.error?.code === "23505", "Kısıt 4: aynı ödeve ikinci teslim reddedilir", r.error);

  r = await s1.c.storage.from(KOVA).upload(`${s1.id}/${odev1.id}/ikinci.pdf`, pdf);
  dogrula(r.error !== null, "Teslim yapılmış ödeve yeni dosya yüklenemez");

  r = await s1.c.from("teslimler").insert({ odev_id: odevGec.id, ogrenci_id: s1.id, baglanti: "https://ornek.com/gec" }).select().single();
  dogrula(!r.error, "Geç teslim kabul edilir (son tarihi geçmiş ödeve teslim)", r.error);
  const teslimGec = r.data;
  dogrula(new Date(teslimGec.teslim_tarihi) > new Date(odevGec.son_teslim), "Geç teslim, tarihlerden anlaşılır");

  r = await s2.c.from("teslimler").insert({ odev_id: odev1.id, ogrenci_id: s2.id, metin: "Zeynep'in cevabı" }).select().single();
  const teslim2 = r.data;

  r = await s1.c.from("teslimler").update({ metin: "değiştirdim" }).eq("id", teslim1.id).select();
  dogrula(r.error !== null || r.data.length === 0, "Öğrenci teslimini değiştiremez");
  r = await s1.c.from("teslimler").delete().eq("id", teslim1.id).select();
  dogrula(r.error !== null, "Teslim silinemez");

  r = await s1.c.from("teslimler").select("id, ogrenci_id");
  dogrula(r.data.every((t) => t.ogrenci_id === s1.id) && r.data.length === 2, "Öğrenci yalnızca kendi teslimlerini görür", r.data);

  // ------------------------------------------------------------------
  baslik("2.5.4 Öğretmen teslimleri ve dosyaları görür");
  r = await ogr1.c.from("teslimler")
    .select("id, dosya_yolu, ogrenci:kullanicilar!teslimler_ogrenci_id_fkey(ad, soyad)")
    .eq("odev_id", odev1.id);
  dogrula(r.data?.length === 2 && r.data.every((t) => t.ogrenci?.ad), "Öğretmen kendi dersindeki teslimleri öğrenci adıyla görür", r.error ?? r.data);

  r = await ogr2.c.from("teslimler").select("id").eq("odev_id", odev1.id);
  dogrula(r.data.length === 0, "Başka öğretmen bu teslimleri göremez");

  r = await ogr1.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(!r.error && r.data?.signedUrl, "Öğretmen teslim dosyasını açabilir (imzalı bağlantı)", r.error?.message);
  if (r.data?.signedUrl) {
    const indir = await fetch(r.data.signedUrl);
    dogrula(indir.ok && (await indir.text()).startsWith("%PDF"), "Dosya içeriği indirildi");
  }
  r = await ogr2.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(r.error !== null, "Başka öğretmen dosyayı açamaz");
  r = await s2.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(r.error !== null, "Başka öğrenci dosyayı açamaz");
  r = await s1.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(!r.error, "Öğrenci kendi dosyasını görür");
  r = await yon.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(!r.error, "Yönetici bütün dosyaları görür");
  r = await anon.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(r.error !== null, "Oturum açmamış kullanıcı dosyayı açamaz");
  r = await s1.c.storage.from(KOVA).remove([yol1]);
  const halaVar = sql(`select count(*) from storage.objects where name = '${yol1}'`);
  dogrula(halaVar === "1", "Teslim edilen dosya silinemez");

  // ------------------------------------------------------------------
  baslik("2.6 Puanlama");
  r = await ogr1.c.from("teslimler").update({ puan: 101 }).eq("id", teslim1.id).select();
  dogrula(r.error?.code === "23514", "Kısıt 5: 100'den büyük puan reddedilir", r.error);
  r = await ogr1.c.from("teslimler").update({ puan: -1 }).eq("id", teslim1.id).select();
  dogrula(r.error?.code === "23514", "Kısıt 5: 0'dan küçük puan reddedilir", r.error);
  r = await ogr1.c.from("teslimler").update({ puan: 0 }).eq("id", teslim2.id).select();
  dogrula(!r.error && r.data[0].puan === 0, "Puan 0 verilebilir (sınır dahil)", r.error);
  r = await ogr1.c.from("teslimler").update({ puan: 100 }).eq("id", teslimGec.id).select();
  dogrula(!r.error && r.data[0].puan === 100, "Puan 100 verilebilir (sınır dahil)", r.error);
  r = await ogr1.c.from("teslimler").update({ puan: 85 }).eq("id", teslim1.id).select();
  dogrula(!r.error && r.data[0].puan === 85, "Öğretmen kendi dersindeki teslime puan verdi", r.error);

  r = await ogr1.c.from("teslimler").update({ metin: "öğretmen değiştirdi" }).eq("id", teslim1.id).select();
  dogrula(r.error !== null, "Öğretmen teslimin puan dışındaki alanlarını değiştiremez");
  r = await ogr2.c.from("teslimler").update({ puan: 10 }).eq("id", teslim1.id).select();
  dogrula(reddedildi(r), "Başka öğretmen puan veremez");
  r = await s1.c.from("teslimler").update({ puan: 100 }).eq("id", teslim1.id).select();
  dogrula(reddedildi(r), "Öğrenci kendine puan veremez");
  r = await yon.c.from("teslimler").update({ puan: 1 }).eq("id", teslim1.id).select();
  dogrula(reddedildi(r), "Yönetici puan veremez (yalnızca görür)");
  dogrula(sql(`select puan from public.teslimler where id = ${teslim1.id}`) === "85", "Puan 85 olarak kaldı");

  // ------------------------------------------------------------------
  baslik("Yönetici her şeyi görür");
  for (const tablo of ["dersler", "kayitlar", "odevler", "teslimler"]) {
    const toplam = Number(sql(`select count(*) from public.${tablo}`));
    const { data } = await yon.c.from(tablo).select("id");
    dogrula(data.length === toplam, `Yönetici bütün ${tablo} satırlarını görür (${data.length}/${toplam})`);
  }

  // ------------------------------------------------------------------
  baslik("Öğretmen değişince yetkiler yeni öğretmene geçer");
  r = await yon.c.from("dersler").update({ ogretmen_id: ogr2.id }).eq("id", ders1.id).select();
  dogrula(!r.error && r.data.length === 1, "Yönetici dersin öğretmenini değiştirdi", r.error);
  r = await ogr1.c.from("teslimler").update({ puan: 50 }).eq("id", teslim1.id).select();
  dogrula(reddedildi(r), "Eski öğretmen artık puanlayamaz");
  r = await ogr1.c.from("kayitlar").select("id").eq("ders_id", ders1.id);
  dogrula(r.data.length === 0, "Eski öğretmen artık kayıtları göremez");
  r = await ogr1.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(r.error !== null, "Eski öğretmen artık dosyayı açamaz");
  r = await ogr2.c.from("teslimler").select("id").eq("odev_id", odev1.id);
  dogrula(r.data.length === 2, "Yeni öğretmen teslimleri görür");
  r = await ogr2.c.from("odevler").insert({ ders_id: ders1.id, baslik: "Yeni öğretmenin ödevi", son_teslim: gelecek }).select();
  dogrula(!r.error, "Yeni öğretmen ödev ekleyebilir", r.error);

  r = await yon.c.from("kullanicilar").update({ rol: "ogrenci" }).eq("id", ogr2.id).select();
  dogrula(r.error !== null, "Dersi olan öğretmenin rolü düşürülemez (ders öğretmensiz kalmaz)", r.data);

  // ------------------------------------------------------------------
  baslik("2.4.2 / 2.6.2 Kayıt silinince");
  r = await yon.c.from("kayitlar").delete().eq("id", kayit1.id).select();
  dogrula(!r.error && r.data.length === 1, "Yönetici öğrencinin ders kaydını sildi", r.error);

  r = await s1.c.from("kayitlar").select("ders_id");
  dogrula(r.data.length === 0, "Ders, öğrencinin kayıtlı dersleri listesinden çıktı");

  r = await s1.c.from("odevler").select("id").eq("id", odevBos.id);
  dogrula(r.data.length === 0, "Öğrenci o dersin (teslim etmediği) ödevlerine erişemez");

  r = await s1.c.from("teslimler").insert({ odev_id: odevBos.id, ogrenci_id: s1.id, metin: "kayıt silindikten sonra" });
  dogrula(r.error !== null, "Öğrenci artık o dersin ödevlerine teslim yapamaz");

  r = await s1.c.storage.from(KOVA).upload(`${s1.id}/${odevBos.id}/x.pdf`, pdf);
  dogrula(r.error !== null, "Öğrenci artık o dersin ödevine dosya yükleyemez");

  r = await s1.c.from("teslimler").select("puan, odev:odevler(baslik, ders:dersler(kod))").order("id");
  dogrula(
    r.data?.length === 2 && r.data[0].puan === 85 && r.data[0].odev?.baslik === "ER diyagramı" && r.data[0].odev?.ders?.kod,
    "Öğrenci kaydı silindikten sonra da teslimlerini, puanlarını ve ödev adlarını görür",
    r.error ?? r.data
  );
  r = await s1.c.storage.from(KOVA).createSignedUrl(yol1, 60);
  dogrula(!r.error, "Öğrenci kaydı silindikten sonra da kendi dosyasını görür");

  // ------------------------------------------------------------------
  baslik("RLS her tabloda etkin");
  const rls = sql(`select string_agg(relname || '=' || relrowsecurity, ',' order by relname) from pg_class
                   where relnamespace = 'public'::regnamespace and relkind = 'r'`);
  dogrula(!rls.includes("=f"), `Bütün public tablolarında RLS açık (${rls})`);

  console.log(`\nSonuç: ${basarili} başarılı, ${basarisiz} başarısız`);
  process.exit(basarisiz === 0 ? 0 : 1);
}

async function sqlHata(komut) {
  try {
    sql(komut);
    return false;
  } catch {
    return true;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
