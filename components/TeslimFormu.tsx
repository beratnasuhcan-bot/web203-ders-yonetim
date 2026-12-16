"use client";

// Öğrencinin ödev teslim formu. Dosya tarayıcıdan doğrudan Supabase
// Storage'daki private bucket'a yüklenir; tabloya yalnızca dosyanın yolu
// yazılır. Yükleme ve kayıt öğrencinin kendi oturumuyla yapılır; yetkiyi
// storage.objects ve teslimler tablolarındaki RLS politikaları denetler.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { KOVA } from "@/lib/sabitler";
import { hataMesaji } from "@/lib/yardimci";

const EN_BUYUK_BOYUT = 10 * 1024 * 1024; // 10 MB

function guvenliDosyaAdi(ad: string) {
  const tr: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };
  const temiz = ad
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (h) => tr[h] ?? h)
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-100);
  return temiz || "dosya";
}

export default function TeslimFormu({
  odevId,
  ogrenciId,
}: {
  odevId: number;
  ogrenciId: string;
}) {
  const router = useRouter();
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  async function gonder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHata(null);
    setMesaj(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const metin = String(fd.get("metin") ?? "").trim();
    const baglanti = String(fd.get("baglanti") ?? "").trim();
    const dosya = fd.get("dosya") as File | null;

    if (!metin && !baglanti) {
      setHata("Metin veya bağlantı alanlarından en az birini doldurun.");
      return;
    }
    if (dosya && dosya.size > EN_BUYUK_BOYUT) {
      setHata("Dosya en fazla 10 MB olabilir.");
      return;
    }

    setBekliyor(true);
    const supabase = createClient();
    let dosyaYolu: string | null = null;

    if (dosya && dosya.size > 0) {
      dosyaYolu = `${ogrenciId}/${odevId}/${Date.now()}-${guvenliDosyaAdi(dosya.name)}`;
      const { error } = await supabase.storage
        .from(KOVA)
        .upload(dosyaYolu, dosya, { upsert: false, contentType: dosya.type || undefined });
      if (error) {
        setBekliyor(false);
        setHata(
          /row-level security|unauthorized|403/i.test(error.message)
            ? "Dosya yüklenemedi: bu ödeve dosya yükleme yetkiniz yok (derse kayıtlı değilsiniz ya da bu ödeve zaten teslim yaptınız)."
            : "Dosya yüklenemedi: " + error.message
        );
        return;
      }
    }

    const { error } = await supabase.from("teslimler").insert({
      odev_id: odevId,
      ogrenci_id: ogrenciId,
      metin: metin || null,
      baglanti: baglanti || null,
      dosya_yolu: dosyaYolu,
    });
    setBekliyor(false);
    if (error) {
      setHata(hataMesaji(error));
      return;
    }
    form.reset();
    setMesaj("Teslim alındı.");
    router.refresh();
  }

  return (
    <form onSubmit={gonder} className="form teslim-formu">
      {hata && <div className="kutu hata" role="alert">{hata}</div>}
      {mesaj && <div className="kutu basari">{mesaj}</div>}
      <label>
        Metin
        <textarea name="metin" rows={3} placeholder="Cevabınızı yazın" />
      </label>
      <label>
        Bağlantı
        <input name="baglanti" type="url" placeholder="https://..." />
      </label>
      <label>
        Dosya (isteğe bağlı, ör. PDF, en fazla 10 MB)
        <input name="dosya" type="file" />
      </label>
      <button type="submit" disabled={bekliyor}>
        {bekliyor ? "Gönderiliyor…" : "Teslim et"}
      </button>
    </form>
  );
}
