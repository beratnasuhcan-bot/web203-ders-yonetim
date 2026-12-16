import Bildirim from "@/components/Bildirim";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { gecMi, tarihYaz } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Teslim = {
  id: number;
  metin: string | null;
  baglanti: string | null;
  dosya_yolu: string | null;
  puan: number | null;
  teslim_tarihi: string;
  odev: {
    baslik: string;
    son_teslim: string;
    ders: { kod: string; ad: string } | null;
  } | null;
};

// Öğrencinin bütün teslimleri ve puanları. Dersten kaydı silinse bile
// teslim yaptığı ödevleri görebildiği için (RLS) bu liste korunur.
export default async function Teslimlerim({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await rolGerekli("ogrenci");
  const supabase = await createClient();

  const { data } = await supabase
    .from("teslimler")
    .select("id, metin, baglanti, dosya_yolu, puan, teslim_tarihi, odev:odevler(baslik, son_teslim, ders:dersler(kod, ad))")
    .eq("ogrenci_id", profil.id)
    .order("teslim_tarihi", { ascending: false })
    .returns<Teslim[]>();
  const teslimler = data ?? [];

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Teslimlerim ve Puanlarım</h1>
      {teslimler.length === 0 ? (
        <p className="soluk">Henüz teslim yapmadınız.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Ders</th><th>Ödev</th><th>Teslim zamanı</th><th>Teslim</th><th>Puan</th></tr>
          </thead>
          <tbody>
            {teslimler.map((t) => (
              <tr key={t.id}>
                <td>{t.odev?.ders ? `${t.odev.ders.kod} – ${t.odev.ders.ad}` : "—"}</td>
                <td>{t.odev?.baslik ?? "—"}</td>
                <td>
                  {tarihYaz(t.teslim_tarihi)}{" "}
                  {t.odev && gecMi(t.teslim_tarihi, t.odev.son_teslim) && <span className="rozet turuncu">Geç teslim</span>}
                </td>
                <td className="teslim-icerik">
                  {t.metin && <div className="metin">{t.metin}</div>}
                  {t.baglanti && (
                    <div><a href={t.baglanti} target="_blank" rel="noopener noreferrer">{t.baglanti}</a></div>
                  )}
                  {t.dosya_yolu && (
                    <div>
                      <a href={`/dosya?yol=${encodeURIComponent(t.dosya_yolu)}`} target="_blank">
                        📎 {t.dosya_yolu.split("/").pop()}
                      </a>
                    </div>
                  )}
                </td>
                <td><strong>{t.puan ?? "Henüz puanlanmadı"}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
