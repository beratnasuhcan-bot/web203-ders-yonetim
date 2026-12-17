"use client";

// Öğrencinin staj dosyası yükleme formu. PDF dosyası tarayıcıdan doğrudan
// private "staj-dosyalari" bucket'ına, öğrencinin kendi klasörüne yüklenir;
// tabloya yalnızca yolu yazılır. Yetkiyi storage.objects ve staj_dosyalari
// tablolarındaki RLS politikaları denetler.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { STAJ_KOVA } from "@/lib/sabitler";
import { guvenliDosyaAdi, hataMesaji, STAJ_TURLERI, type StajTuru } from "@/lib/yardimci";

const EN_BUYUK_BOYUT = 10 * 1024 * 1024; // 10 MB

export default function StajFormu({ ogrenciId }: { ogrenciId: string }) {
  const router = useRouter();
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  async function gonder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHata(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const tur = String(fd.get("tur") ?? "");
    const aciklama = String(fd.get("aciklama") ?? "").trim();
    const dosya = fd.get("dosya") as File | null;

    if (!dosya || dosya.size === 0) {
      setHata("Bir PDF dosyası seçin.");
      return;
    }
    if (dosya.type !== "application/pdf" && !dosya.name.toLowerCase().endsWith(".pdf")) {
      setHata("Yalnızca PDF dosyası yüklenebilir.");
      return;
    }
    if (dosya.size > EN_BUYUK_BOYUT) {
      setHata("Dosya en fazla 10 MB olabilir.");
      return;
    }

    setBekliyor(true);
    const supabase = createClient();
    const dosyaYolu = `${ogrenciId}/${Date.now()}-${guvenliDosyaAdi(dosya.name)}`;
    const yukleme = await supabase.storage
      .from(STAJ_KOVA)
      .upload(dosyaYolu, dosya, { upsert: false, contentType: "application/pdf" });
    if (yukleme.error) {
      setBekliyor(false);
      setHata(
        /row-level security|unauthorized|403/i.test(yukleme.error.message)
          ? "Dosya yüklenemedi: staj dosyası yükleme yetkiniz yok."
          : /mime|type/i.test(yukleme.error.message)
            ? "Yalnızca PDF dosyası yüklenebilir."
            : "Dosya yüklenemedi: " + yukleme.error.message
      );
      return;
    }

    const { error } = await supabase.from("staj_dosyalari").insert({
      ogrenci_id: ogrenciId,
      tur,
      aciklama: aciklama || null,
      dosya_yolu: dosyaYolu,
    });
    if (error) {
      // Kayıt yapılamadıysa yüklenen dosya boşta kalmasın.
      await supabase.storage.from(STAJ_KOVA).remove([dosyaYolu]);
      setBekliyor(false);
      setHata(hataMesaji(error));
      return;
    }
    setBekliyor(false);
    form.reset();
    // Bildirim sayfanın üstünde gösterilir (diğer işlemlerdeki gibi).
    router.replace(
      "/staj?mesaj=" +
        encodeURIComponent("Staj dosyası yüklendi. Yönetici inceledikten sonra durumu burada görünecek.")
    );
    router.refresh();
  }

  return (
    <form onSubmit={gonder} className="form">
      {hata && <div className="kutu hata" role="alert">{hata}</div>}
      <label>
        Belge türü
        <select name="tur" defaultValue="staj_defteri" required>
          {(Object.keys(STAJ_TURLERI) as StajTuru[]).map((t) => (
            <option key={t} value={t}>{STAJ_TURLERI[t]}</option>
          ))}
        </select>
      </label>
      <label>
        Açıklama (isteğe bağlı)
        <input name="aciklama" placeholder="Ör. 2026 yaz stajı – ABC Yazılım" />
      </label>
      <label>
        PDF dosyası (en fazla 10 MB)
        <input name="dosya" type="file" accept="application/pdf,.pdf" required />
      </label>
      <button type="submit" disabled={bekliyor}>
        {bekliyor ? "Yükleniyor…" : "Staj dosyasını yükle"}
      </button>
    </form>
  );
}
