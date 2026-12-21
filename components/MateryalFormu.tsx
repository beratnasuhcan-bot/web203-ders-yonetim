"use client";

// Dersin öğretmeninin (ya da yöneticinin) ders materyali yükleme formu.
// Dosya tarayıcıdan doğrudan private "ders-materyalleri" bucket'ına,
// dersin klasörüne (<ders_id>/…) yüklenir; tabloya yalnızca yolu yazılır.
// Yetkiyi storage.objects ve ders_materyalleri tablolarındaki RLS
// politikaları denetler.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MATERYAL_KOVA } from "@/lib/sabitler";
import { guvenliDosyaAdi, hataMesaji } from "@/lib/yardimci";

const EN_BUYUK_BOYUT = 20 * 1024 * 1024; // 20 MB
const UZANTILAR = [".pdf", ".ppt", ".pptx", ".doc", ".docx"];
const TURLER: Record<string, string> = {
  ".pdf": "application/pdf",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export default function MateryalFormu({ dersId, geri }: { dersId: number; geri: string }) {
  const router = useRouter();
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  async function gonder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHata(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const baslik = String(fd.get("baslik") ?? "").trim();
    const aciklama = String(fd.get("aciklama") ?? "").trim();
    const dosya = fd.get("dosya") as File | null;
    const uzanti = dosya ? dosya.name.slice(dosya.name.lastIndexOf(".")).toLowerCase() : "";

    if (!baslik) {
      setHata("Başlık boş olamaz.");
      return;
    }
    if (!dosya || dosya.size === 0) {
      setHata("Bir dosya seçin.");
      return;
    }
    if (!UZANTILAR.includes(uzanti)) {
      setHata("Yalnızca PDF, PowerPoint (ppt, pptx) ve Word (doc, docx) dosyaları yüklenebilir.");
      return;
    }
    if (dosya.size > EN_BUYUK_BOYUT) {
      setHata("Dosya en fazla 20 MB olabilir.");
      return;
    }

    setBekliyor(true);
    const supabase = createClient();
    const dosyaYolu = `${dersId}/${Date.now()}-${guvenliDosyaAdi(dosya.name)}`;
    const yukleme = await supabase.storage
      .from(MATERYAL_KOVA)
      .upload(dosyaYolu, dosya, { upsert: false, contentType: TURLER[uzanti] });
    if (yukleme.error) {
      setBekliyor(false);
      setHata(
        /row-level security|unauthorized|403/i.test(yukleme.error.message)
          ? "Dosya yüklenemedi: bu derse materyal yükleme yetkiniz yok."
          : /mime|type/i.test(yukleme.error.message)
            ? "Bu dosya türü yüklenemez."
            : "Dosya yüklenemedi: " + yukleme.error.message
      );
      return;
    }

    const { error } = await supabase.from("ders_materyalleri").insert({
      ders_id: dersId,
      baslik,
      aciklama: aciklama || null,
      dosya_yolu: dosyaYolu,
    });
    if (error) {
      // Kayıt yapılamadıysa yüklenen dosya boşta kalmasın.
      await supabase.storage.from(MATERYAL_KOVA).remove([dosyaYolu]);
      setBekliyor(false);
      setHata(hataMesaji(error));
      return;
    }
    setBekliyor(false);
    form.reset();
    router.replace(`${geri}?mesaj=${encodeURIComponent("Materyal yüklendi.")}`);
    router.refresh();
  }

  return (
    <form onSubmit={gonder} className="form">
      {hata && <div className="kutu hata" role="alert">{hata}</div>}
      <label>
        Başlık
        <input name="baslik" required placeholder="Ör. 1. Hafta – Veri Modeli Slaytları" />
      </label>
      <label>
        Açıklama (isteğe bağlı)
        <input name="aciklama" placeholder="Ör. Derste anlatılan konular" />
      </label>
      <label>
        Dosya (PDF, ppt, pptx, doc, docx – en fazla 20 MB)
        <input name="dosya" type="file" accept={UZANTILAR.join(",")} required />
      </label>
      <button type="submit" disabled={bekliyor}>
        {bekliyor ? "Yükleniyor…" : "Materyali yükle"}
      </button>
    </form>
  );
}
