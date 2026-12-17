"use server";

// Formlardan çağrılan sunucu işlemleri (server actions).
// Bütün işlemler kullanıcının kendi oturumuyla yapılır; yetki kontrolünü
// veritabanındaki RLS politikaları, kısıtlar ve tetikleyiciler yapar.
// Burada yapılan kontroller yalnızca kullanıcıya daha anlaşılır mesaj
// göstermek içindir.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profilGetir } from "@/lib/oturum";
import { hataMesaji, yerelTarihiIsoyaCevir, type Rol } from "@/lib/yardimci";
import { STAJ_KOVA } from "@/lib/sabitler";

function metin(fd: FormData, ad: string): string {
  const d = fd.get(ad);
  return typeof d === "string" ? d.trim() : "";
}

function geriAdresi(fd: FormData): string {
  const g = metin(fd, "geri");
  return g.startsWith("/") && !g.startsWith("//") ? g : "/panel";
}

function sonuc(geri: string, tur: "hata" | "mesaj", yazi: string): never {
  revalidatePath("/", "layout");
  const [yol, sorgu = ""] = geri.split("?");
  const params = new URLSearchParams(sorgu);
  params.delete("hata");
  params.delete("mesaj");
  params.set(tur, yazi);
  redirect(`${yol}?${params.toString()}`);
}

// ---------------------------------------------------------------- dersler

export async function dersAc(fd: FormData) {
  const geri = geriAdresi(fd);
  const profil = await profilGetir();
  const supabase = await createClient();

  const ogretmen_id =
    profil.rol === "yonetici" ? metin(fd, "ogretmen_id") : profil.id;
  if (!ogretmen_id) sonuc(geri, "hata", "Derse bir öğretmen atanmalıdır.");

  const { error } = await supabase.from("dersler").insert({
    kod: metin(fd, "kod"),
    ad: metin(fd, "ad"),
    aciklama: metin(fd, "aciklama") || null,
    ogretmen_id,
  });
  if (error) sonuc(geri, "hata", hataMesaji(error));
  sonuc(geri, "mesaj", "Ders açıldı.");
}

export async function dersGuncelle(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dersler")
    .update({
      kod: metin(fd, "kod"),
      ad: metin(fd, "ad"),
      aciklama: metin(fd, "aciklama") || null,
    })
    .eq("id", metin(fd, "id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length) sonuc(geri, "hata", "Bu dersi güncelleme yetkiniz yok.");
  sonuc(geri, "mesaj", "Ders bilgileri güncellendi.");
}

export async function dersOgretmeniDegistir(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dersler")
    .update({ ogretmen_id: metin(fd, "ogretmen_id") })
    .eq("id", metin(fd, "id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length)
    sonuc(geri, "hata", "Dersin öğretmenini yalnızca yönetici değiştirebilir.");
  sonuc(geri, "mesaj", "Dersin öğretmeni değiştirildi.");
}

// ---------------------------------------------------------------- kayıtlar

export async function derseKaydol(fd: FormData) {
  const geri = geriAdresi(fd);
  const profil = await profilGetir();
  const supabase = await createClient();
  const { error } = await supabase
    .from("kayitlar")
    .insert({ ogrenci_id: profil.id, ders_id: metin(fd, "ders_id") });
  if (error) {
    if (error.code === "23505")
      sonuc(
        geri,
        "hata",
        "Kayıt reddedildi: bu derse zaten kayıtlısınız. Bir öğrenci aynı derse yalnızca bir kez kaydolabilir."
      );
    sonuc(geri, "hata", hataMesaji(error));
  }
  sonuc(geri, "mesaj", "Derse kaydoldunuz.");
}

export async function ogrenciKaydet(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const { error } = await supabase.from("kayitlar").insert({
    ogrenci_id: metin(fd, "ogrenci_id"),
    ders_id: metin(fd, "ders_id"),
  });
  if (error) sonuc(geri, "hata", hataMesaji(error));
  sonuc(geri, "mesaj", "Öğrenci derse kaydedildi.");
}

export async function kayitSil(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("kayitlar")
    .delete()
    .eq("id", metin(fd, "id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length) sonuc(geri, "hata", "Bu kaydı silme yetkiniz yok.");
  sonuc(geri, "mesaj", "Ders kaydı silindi.");
}

// ---------------------------------------------------------------- ödevler

export async function odevEkle(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const sonTeslim = yerelTarihiIsoyaCevir(metin(fd, "son_teslim"));
  if (!sonTeslim) sonuc(geri, "hata", "Geçerli bir son teslim tarihi girin.");
  const { error } = await supabase.from("odevler").insert({
    ders_id: metin(fd, "ders_id"),
    baslik: metin(fd, "baslik"),
    aciklama: metin(fd, "aciklama") || null,
    son_teslim: sonTeslim,
  });
  if (error) sonuc(geri, "hata", hataMesaji(error));
  sonuc(geri, "mesaj", "Ödev eklendi.");
}

// ---------------------------------------------------------------- puanlama

export async function puanVer(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const ham = metin(fd, "puan");
  if (!/^-?\d+$/.test(ham))
    sonuc(geri, "hata", "Puan 0 ile 100 arasında bir tam sayı olmalıdır.");
  const { data, error } = await supabase
    .from("teslimler")
    .update({ puan: Number(ham) })
    .eq("id", metin(fd, "teslim_id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length) sonuc(geri, "hata", "Bu teslimi puanlama yetkiniz yok.");
  sonuc(geri, "mesaj", "Puan kaydedildi.");
}

// ---------------------------------------------------------------- roller

export async function rolDegistir(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const rol = metin(fd, "rol") as Rol;
  if (!["ogrenci", "ogretmen", "yonetici"].includes(rol))
    sonuc(geri, "hata", "Geçersiz rol.");
  const { data, error } = await supabase
    .from("kullanicilar")
    .update({ rol })
    .eq("id", metin(fd, "kullanici_id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length) sonuc(geri, "hata", "Rolleri yalnızca yönetici değiştirebilir.");
  sonuc(geri, "mesaj", "Kullanıcının rolü güncellendi.");
}

// ---------------------------------------------------------- staj dosyaları

// Öğrenci, henüz incelenmemiş staj dosyasını siler (önce tablo satırı,
// sonra Storage'daki dosya). İncelenmiş dosyayı RLS silmeye izin vermez.
export async function stajDosyasiSil(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staj_dosyalari")
    .delete()
    .eq("id", metin(fd, "staj_id"))
    .select("dosya_yolu");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length)
    sonuc(geri, "hata", "Bu dosya silinemez: yalnızca kendi dosyanızı ve henüz incelenmemiş dosyaları silebilirsiniz.");
  await supabase.storage.from(STAJ_KOVA).remove([data[0].dosya_yolu as string]);
  sonuc(geri, "mesaj", "Staj dosyası silindi.");
}

// Yönetici staj dosyasını onaylar / reddeder ve isteğe bağlı not yazar.
export async function stajDosyasiIncele(fd: FormData) {
  const geri = geriAdresi(fd);
  const supabase = await createClient();
  const durum = metin(fd, "durum");
  if (!["bekliyor", "onaylandi", "reddedildi"].includes(durum))
    sonuc(geri, "hata", "Geçersiz durum.");
  const { data, error } = await supabase
    .from("staj_dosyalari")
    .update({ durum, yonetici_notu: metin(fd, "yonetici_notu") || null })
    .eq("id", metin(fd, "staj_id"))
    .select("id");
  if (error) sonuc(geri, "hata", hataMesaji(error));
  if (!data?.length) sonuc(geri, "hata", "Staj dosyalarını yalnızca yönetici inceleyebilir.");
  sonuc(geri, "mesaj", "Staj dosyasının durumu kaydedildi.");
}
