import { puanVer } from "@/app/islemler";
import { adSoyad, gecMi, tarihYaz } from "@/lib/yardimci";

export type TeslimSatiri = {
  id: number;
  odev_id: number;
  metin: string | null;
  baglanti: string | null;
  dosya_yolu: string | null;
  puan: number | null;
  teslim_tarihi: string;
  ogrenci: { ad: string; soyad: string } | null;
};

// Öğretmen (puanlayabilir) ve yönetici (yalnızca görür) için teslim listesi.
export default function TeslimTablosu({
  teslimler,
  sonTeslim,
  puanlanabilir,
  geri,
}: {
  teslimler: TeslimSatiri[];
  sonTeslim: string;
  puanlanabilir: boolean;
  geri: string;
}) {
  if (teslimler.length === 0) return <p className="soluk">Henüz teslim yok.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Öğrenci</th>
          <th>Teslim zamanı</th>
          <th>Teslim</th>
          <th>Puan</th>
        </tr>
      </thead>
      <tbody>
        {teslimler.map((t) => (
          <tr key={t.id}>
            <td>{adSoyad(t.ogrenci)}</td>
            <td>
              {tarihYaz(t.teslim_tarihi)}{" "}
              {gecMi(t.teslim_tarihi, sonTeslim) && <span className="rozet turuncu">Geç teslim</span>}
            </td>
            <td className="teslim-icerik">
              {t.metin && <div className="metin">{t.metin}</div>}
              {t.baglanti && (
                <div>
                  <a href={t.baglanti} target="_blank" rel="noopener noreferrer">
                    {t.baglanti}
                  </a>
                </div>
              )}
              {t.dosya_yolu && (
                <div>
                  <a href={`/dosya?yol=${encodeURIComponent(t.dosya_yolu)}`} target="_blank">
                    📎 Dosyayı aç ({t.dosya_yolu.split("/").pop()})
                  </a>
                </div>
              )}
            </td>
            <td>
              {puanlanabilir ? (
                <form action={puanVer} className="satir">
                  <input type="hidden" name="geri" value={geri} />
                  <input type="hidden" name="teslim_id" value={t.id} />
                  <input
                    name="puan"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={t.puan ?? ""}
                    required
                    className="puan-kutusu"
                    aria-label="Puan"
                  />
                  <button type="submit" className="kucuk">
                    Kaydet
                  </button>
                </form>
              ) : (
                <strong>{t.puan ?? "—"}</strong>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
