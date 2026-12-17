export type Rol = "ogrenci" | "ogretmen" | "yonetici";

export const ROL_ADLARI: Record<Rol, string> = {
  ogrenci: "Öğrenci",
  ogretmen: "Öğretmen",
  yonetici: "Yönetici",
};

export const ZAMAN_DILIMI = "Europe/Istanbul";

export function tarihYaz(deger: string | null | undefined) {
  if (!deger) return "—";
  return new Date(deger).toLocaleString("tr-TR", {
    timeZone: ZAMAN_DILIMI,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// <input type="datetime-local"> değeri ("2026-12-20T23:59") Türkiye saati
// (UTC+3) olarak yorumlanır ve ISO biçimine çevrilir.
export function yerelTarihiIsoyaCevir(deger: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(deger)) return null;
  const tam = deger.length === 16 ? deger + ":00" : deger;
  const tarih = new Date(tam + "+03:00");
  return isNaN(tarih.getTime()) ? null : tarih.toISOString();
}

export function adSoyad(
  k: { ad: string; soyad: string } | null | undefined
): string {
  return k ? `${k.ad} ${k.soyad}` : "—";
}

export function gecMi(teslim: string, sonTeslim: string) {
  return new Date(teslim).getTime() > new Date(sonTeslim).getTime();
}

type SupabaseHatasi = { code?: string; message?: string; details?: string };

// Veritabanından gelen hataları kullanıcıya gösterilecek Türkçe metne çevirir.
export function hataMesaji(hata: SupabaseHatasi | null | undefined): string {
  if (!hata) return "Bilinmeyen bir hata oluştu.";
  const mesaj = hata.message ?? "";
  const kod = hata.code ?? "";

  if (kod === "23505") {
    if (mesaj.includes("kayitlar_ogrenci_ders_tekil"))
      return "Bu öğrenci bu derse zaten kayıtlı. Aynı derse ikinci kayıt yapılamaz.";
    if (mesaj.includes("teslimler_odev_ogrenci_tekil"))
      return "Bu ödeve zaten teslim yaptınız. Aynı ödeve ikinci teslim kabul edilmez.";
    if (mesaj.includes("dersler_kod_key"))
      return "Bu ders kodu başka bir derste kullanılıyor.";
    return "Bu kayıt zaten var.";
  }
  if (kod === "23514") {
    if (mesaj.includes("puan")) return "Puan 0 ile 100 arasında olmalıdır.";
    if (mesaj.includes("metin_veya_baglanti"))
      return "Teslimde metin veya bağlantı alanlarından en az biri dolu olmalıdır.";
    if (mesaj.includes("baglanti_bicimi"))
      return "Bağlantı http:// veya https:// ile başlamalıdır.";
    if (mesaj.includes("baslik")) return "Ödev başlığı boş bırakılamaz.";
    return "Girilen değerler veritabanı kurallarına uymuyor.";
  }
  if (kod === "23502") return "Zorunlu alanlar boş bırakılamaz.";
  if (kod === "23503") return "İlişkili kayıt bulunamadı.";
  if (kod === "22007" || kod === "22008") return "Geçersiz tarih.";
  if (kod === "22P02") return "Geçersiz değer.";
  if (kod === "42501") {
    if (/row-level security|permission denied/i.test(mesaj))
      return "Bu işlem için yetkiniz yok.";
    return mesaj;
  }
  if (kod === "P0001") return mesaj;
  if (/row-level security|violates|permission denied|unauthorized/i.test(mesaj))
    return "Bu işlem için yetkiniz yok.";
  return mesaj || "Bilinmeyen bir hata oluştu.";
}

// Storage'a yüklenecek dosya adı: Türkçe karakterler sadeleştirilir,
// harf / rakam / . _ - dışındaki karakterler alt çizgi olur.
export function guvenliDosyaAdi(ad: string) {
  const tr: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };
  const temiz = ad
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (h) => tr[h] ?? h)
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-100);
  return temiz || "dosya";
}

export type StajTuru = "basvuru_formu" | "staj_defteri" | "staj_raporu" | "degerlendirme_formu" | "diger";
export const STAJ_TURLERI: Record<StajTuru, string> = {
  basvuru_formu: "Staj başvuru formu",
  staj_defteri: "Staj defteri",
  staj_raporu: "Staj raporu",
  degerlendirme_formu: "İşyeri değerlendirme formu",
  diger: "Diğer",
};

export type StajDurumu = "bekliyor" | "onaylandi" | "reddedildi";
export const STAJ_DURUMLARI: Record<StajDurumu, { yazi: string; sinif: string }> = {
  bekliyor: { yazi: "İnceleme bekliyor", sinif: "" },
  onaylandi: { yazi: "Onaylandı", sinif: "yesil" },
  reddedildi: { yazi: "Reddedildi", sinif: "kirmizi" },
};
