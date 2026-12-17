import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import StajFormu from "@/components/StajFormu";
import { stajDosyasiIncele, stajDosyasiSil } from "@/app/islemler";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import {
  STAJ_DURUMLARI,
  STAJ_TURLERI,
  tarihYaz,
  type StajDurumu,
  type StajTuru,
} from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type StajDosyasi = {
  id: number;
  tur: StajTuru;
  aciklama: string | null;
  dosya_yolu: string;
  durum: StajDurumu;
  yonetici_notu: string | null;
  yuklenme_tarihi: string;
  incelenme_tarihi: string | null;
  ogrenci: { ad: string; soyad: string } | null;
};

function DosyaBaglantisi({ yol }: { yol: string }) {
  return (
    <a href={`/dosya?kova=staj&yol=${encodeURIComponent(yol)}`} target="_blank">
      📎 {(yol.split("/").pop() ?? "").replace(/^\d+-/, "")}
    </a>
  );
}

function DurumRozeti({ durum }: { durum: StajDurumu }) {
  const d = STAJ_DURUMLARI[durum];
  return <span className={`rozet ${d.sinif}`}>{d.yazi}</span>;
}

// Staj dosyaları: öğrenci kendi belgelerini yükler ve durumunu izler;
// yönetici bütün öğrencilerin belgelerini görür, açar ve onaylar / reddeder.
// Öğretmenin bu sayfaya (ve veritabanında bu dosyalara) erişimi yoktur.
export default async function StajDosyalari({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await rolGerekli("ogrenci", "yonetici");
  const supabase = await createClient();
  const yonetici = profil.rol === "yonetici";

  const filtre = typeof sp.durum === "string" && sp.durum in STAJ_DURUMLARI ? (sp.durum as StajDurumu) : null;
  const geri = filtre ? `/staj?durum=${filtre}` : "/staj";

  let sorgu = supabase
    .from("staj_dosyalari")
    .select("id, tur, aciklama, dosya_yolu, durum, yonetici_notu, yuklenme_tarihi, incelenme_tarihi, ogrenci:kullanicilar(ad, soyad)")
    .order("yuklenme_tarihi", { ascending: false });
  if (yonetici && filtre) sorgu = sorgu.eq("durum", filtre);
  // Öğrenci için RLS zaten yalnızca kendi satırlarını döndürür.
  if (!yonetici) sorgu = sorgu.eq("ogrenci_id", profil.id);
  const { data } = await sorgu.returns<StajDosyasi[]>();
  const dosyalar = data ?? [];

  // ---------------------------------------------------------------- öğrenci
  if (!yonetici) {
    return (
      <>
        <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
        <h1>Staj Dosyalarım</h1>
        <p className="soluk">
          Staj başvuru formunuzu, staj defterinizi ve staj raporunuzu PDF olarak buraya yükleyin.
          Dosyalarınızı yalnızca siz ve yönetici görebilir. İncelenmemiş bir dosyayı silip yenisini
          yükleyebilirsiniz; onaylanan ya da reddedilen dosya silinemez.
        </p>

        <section className="kart">
          <h2>Yeni staj dosyası yükle</h2>
          <StajFormu ogrenciId={profil.id} />
        </section>

        <h2>Yüklediğim dosyalar ({dosyalar.length})</h2>
        {dosyalar.length === 0 ? (
          <p className="soluk">Henüz staj dosyası yüklemediniz.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Belge</th><th>Dosya</th><th>Yüklenme</th><th>Durum</th><th></th></tr>
            </thead>
            <tbody>
              {dosyalar.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{STAJ_TURLERI[d.tur]}</strong>
                    {d.aciklama && <div className="soluk">{d.aciklama}</div>}
                  </td>
                  <td className="teslim-icerik"><DosyaBaglantisi yol={d.dosya_yolu} /></td>
                  <td>{tarihYaz(d.yuklenme_tarihi)}</td>
                  <td>
                    <DurumRozeti durum={d.durum} />
                    {d.yonetici_notu && <div className="metin soluk">Yönetici notu: {d.yonetici_notu}</div>}
                  </td>
                  <td>
                    {d.durum === "bekliyor" && (
                      <form action={stajDosyasiSil}>
                        <input type="hidden" name="geri" value={geri} />
                        <input type="hidden" name="staj_id" value={d.id} />
                        <button type="submit" className="tehlike kucuk">Sil</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    );
  }

  // --------------------------------------------------------------- yönetici
  const { data: tum } = await supabase.from("staj_dosyalari").select("durum").returns<{ durum: StajDurumu }[]>();
  const sayilar = { bekliyor: 0, onaylandi: 0, reddedildi: 0 } as Record<StajDurumu, number>;
  for (const s of tum ?? []) sayilar[s.durum]++;

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Staj Dosyaları</h1>
      <p className="soluk">Öğrencilerin yüklediği staj belgeleri. Dosyayı açıp inceleyin, ardından onaylayın ya da reddedin.</p>

      <div className="istatistik">
        <Link href="/staj" className="kart"><b>{(tum ?? []).length}</b><span>Toplam staj dosyası</span></Link>
        {(Object.keys(STAJ_DURUMLARI) as StajDurumu[]).map((d) => (
          <Link key={d} href={`/staj?durum=${d}`} className="kart">
            <b>{sayilar[d]}</b><span>{STAJ_DURUMLARI[d].yazi}</span>
          </Link>
        ))}
      </div>

      {filtre && (
        <p>
          Gösterilen: <DurumRozeti durum={filtre} /> <Link href="/staj">Filtreyi kaldır</Link>
        </p>
      )}

      {dosyalar.length === 0 ? (
        <p className="soluk">Gösterilecek staj dosyası yok.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Öğrenci</th><th>Belge</th><th>Dosya</th><th>Yüklenme</th><th>Durum</th><th>İnceleme</th></tr>
          </thead>
          <tbody>
            {dosyalar.map((d) => (
              <tr key={d.id}>
                <td>{d.ogrenci ? `${d.ogrenci.ad} ${d.ogrenci.soyad}` : "—"}</td>
                <td>
                  <strong>{STAJ_TURLERI[d.tur]}</strong>
                  {d.aciklama && <div className="soluk">{d.aciklama}</div>}
                </td>
                <td className="teslim-icerik"><DosyaBaglantisi yol={d.dosya_yolu} /></td>
                <td>{tarihYaz(d.yuklenme_tarihi)}</td>
                <td>
                  <DurumRozeti durum={d.durum} />
                  {d.incelenme_tarihi && <div className="soluk">{tarihYaz(d.incelenme_tarihi)}</div>}
                </td>
                <td>
                  <form action={stajDosyasiIncele} className="form">
                    <input type="hidden" name="geri" value={geri} />
                    <input type="hidden" name="staj_id" value={d.id} />
                    <select name="durum" defaultValue={d.durum} aria-label="Durum">
                      {(Object.keys(STAJ_DURUMLARI) as StajDurumu[]).map((s) => (
                        <option key={s} value={s}>{STAJ_DURUMLARI[s].yazi}</option>
                      ))}
                    </select>
                    <input name="yonetici_notu" defaultValue={d.yonetici_notu ?? ""} placeholder="Not (isteğe bağlı)" aria-label="Yönetici notu" />
                    <button type="submit" className="kucuk">Kaydet</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
