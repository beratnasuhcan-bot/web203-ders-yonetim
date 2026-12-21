import Link from "next/link";
import { notFound } from "next/navigation";
import Bildirim from "@/components/Bildirim";
import MateryalFormu from "@/components/MateryalFormu";
import TeslimFormu from "@/components/TeslimFormu";
import TeslimTablosu, { type TeslimSatiri } from "@/components/TeslimTablosu";
import {
  derseKaydol,
  dersGuncelle,
  dersOgretmeniDegistir,
  kayitSil,
  materyalSil,
  odevEkle,
  ogrenciKaydet,
} from "@/app/islemler";
import { profilGetir } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { adSoyad, dosyaAdi, gecMi, tarihYaz } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Ders = {
  id: number;
  kod: string;
  ad: string;
  aciklama: string | null;
  ogretmen_id: string;
  ogretmen: { ad: string; soyad: string } | null;
};
type Odev = {
  id: number;
  baslik: string;
  aciklama: string | null;
  son_teslim: string;
};
type Materyal = {
  id: number;
  baslik: string;
  aciklama: string | null;
  dosya_yolu: string;
  yuklenme_tarihi: string;
};
type Kayit = {
  id: number;
  kayit_tarihi: string;
  ogrenci: { id: string; ad: string; soyad: string } | null;
};

export default async function DersAyrinti({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SayfaParams;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const sp = await searchParams;
  const geri = `/dersler/${id}`;
  const profil = await profilGetir();
  const supabase = await createClient();

  const { data: ders } = await supabase
    .from("dersler")
    .select("id, kod, ad, aciklama, ogretmen_id, ogretmen:kullanicilar!dersler_ogretmen_id_fkey(ad, soyad)")
    .eq("id", id)
    .returns<Ders[]>()
    .maybeSingle();
  if (!ders) notFound();

  const yonetici = profil.rol === "yonetici";
  const dersinOgretmeni = profil.rol === "ogretmen" && ders.ogretmen_id === profil.id;
  const ogrenci = profil.rol === "ogrenci";

  let kayitli = false;
  if (ogrenci) {
    const { data } = await supabase
      .from("kayitlar")
      .select("id")
      .eq("ders_id", ders.id)
      .eq("ogrenci_id", profil.id);
    kayitli = (data ?? []).length > 0;
  }

  // Öğretmen/yönetici: kayıtlı öğrenciler
  let kayitlar: Kayit[] = [];
  if (yonetici || dersinOgretmeni) {
    const { data } = await supabase
      .from("kayitlar")
      .select("id, kayit_tarihi, ogrenci:kullanicilar!kayitlar_ogrenci_id_fkey(id, ad, soyad)")
      .eq("ders_id", ders.id)
      .order("kayit_tarihi")
      .returns<Kayit[]>();
    kayitlar = data ?? [];
  }

  // Ödevler (RLS: öğretmen kendi dersinin, öğrenci kayıtlı olduğu dersin ödevlerini görür)
  const { data: odevlerHam } = await supabase
    .from("odevler")
    .select("id, baslik, aciklama, son_teslim")
    .eq("ders_id", ders.id)
    .order("son_teslim")
    .returns<Odev[]>();
  const odevler = ogrenci && !kayitli ? [] : (odevlerHam ?? []);

  // Ders materyalleri (RLS: dersin öğretmeni, kayıtlı öğrenciler ve yönetici görür)
  let materyaller: Materyal[] = [];
  if (yonetici || dersinOgretmeni || kayitli) {
    const { data } = await supabase
      .from("ders_materyalleri")
      .select("id, baslik, aciklama, dosya_yolu, yuklenme_tarihi")
      .eq("ders_id", ders.id)
      .order("yuklenme_tarihi")
      .returns<Materyal[]>();
    materyaller = data ?? [];
  }

  // Teslimler
  const odevIdleri = odevler.map((o) => o.id);
  let teslimler: TeslimSatiri[] = [];
  if (odevIdleri.length > 0 && (yonetici || dersinOgretmeni || kayitli)) {
    const { data } = await supabase
      .from("teslimler")
      .select("id, odev_id, metin, baglanti, dosya_yolu, puan, teslim_tarihi, ogrenci:kullanicilar!teslimler_ogrenci_id_fkey(ad, soyad)")
      .in("odev_id", odevIdleri)
      .order("teslim_tarihi")
      .returns<TeslimSatiri[]>();
    teslimler = data ?? [];
  }

  // Yönetici için seçim listeleri
  let ogretmenler: { id: string; ad: string; soyad: string }[] = [];
  let ogrenciler: { id: string; ad: string; soyad: string }[] = [];
  if (yonetici) {
    const [o1, o2] = await Promise.all([
      supabase.from("kullanicilar").select("id, ad, soyad").eq("rol", "ogretmen").order("ad"),
      supabase.from("kullanicilar").select("id, ad, soyad").eq("rol", "ogrenci").order("ad"),
    ]);
    ogretmenler = o1.data ?? [];
    ogrenciler = o2.data ?? [];
  }

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <p>
        <Link href="/dersler">← Bütün dersler</Link>
      </p>
      <h1>
        {ders.kod} – {ders.ad}
      </h1>
      <p>
        Öğretmen: <strong>{adSoyad(ders.ogretmen)}</strong>
      </p>
      {ders.aciklama && <p className="soluk">{ders.aciklama}</p>}

      {/* ---------------- Öğrenci: kayıt durumu ---------------- */}
      {ogrenci && !kayitli && (
        <section className="kart">
          <p>Bu derse kayıtlı değilsiniz. Ödevleri ve ders materyallerini görmek için kaydolun.</p>
          <form action={derseKaydol}>
            <input type="hidden" name="geri" value={geri} />
            <input type="hidden" name="ders_id" value={ders.id} />
            <button type="submit">Derse kaydol</button>
          </form>
        </section>
      )}

      {/* ---------------- Öğretmen: ders bilgilerini güncelle ---------------- */}
      {dersinOgretmeni && (
        <details className="kart">
          <summary>Ders bilgilerini güncelle</summary>
          <form action={dersGuncelle} className="form">
            <input type="hidden" name="geri" value={geri} />
            <input type="hidden" name="id" value={ders.id} />
            <div className="ikili">
              <label>
                Ders kodu
                <input name="kod" required defaultValue={ders.kod} />
              </label>
              <label>
                Ders adı
                <input name="ad" required defaultValue={ders.ad} />
              </label>
            </div>
            <label>
              Açıklama
              <textarea name="aciklama" rows={2} defaultValue={ders.aciklama ?? ""} />
            </label>
            <p className="soluk">Dersin öğretmenini yalnızca yönetici değiştirebilir.</p>
            <button type="submit">Kaydet</button>
          </form>
        </details>
      )}

      {/* ---------------- Yönetici: öğretmen ata / değiştir ---------------- */}
      {yonetici && (
        <section className="kart">
          <h2>Dersin öğretmeni</h2>
          <form action={dersOgretmeniDegistir} className="satir">
            <input type="hidden" name="geri" value={geri} />
            <input type="hidden" name="id" value={ders.id} />
            <select name="ogretmen_id" defaultValue={ders.ogretmen_id} aria-label="Öğretmen">
              {ogretmenler.map((o) => (
                <option key={o.id} value={o.id}>
                  {adSoyad(o)}
                </option>
              ))}
            </select>
            <button type="submit">Öğretmeni ata</button>
          </form>
        </section>
      )}

      {/* ---------------- Kayıtlı öğrenciler (öğretmen + yönetici) ---------------- */}
      {(dersinOgretmeni || yonetici) && (
        <section className="kart">
          <h2>Kayıtlı öğrenciler ({kayitlar.length})</h2>
          {yonetici && (
            <form action={ogrenciKaydet} className="satir">
              <input type="hidden" name="geri" value={geri} />
              <input type="hidden" name="ders_id" value={ders.id} />
              <select name="ogrenci_id" required defaultValue="" aria-label="Öğrenci">
                <option value="" disabled>
                  Öğrenci seçin
                </option>
                {ogrenciler.map((o) => (
                  <option key={o.id} value={o.id}>
                    {adSoyad(o)}
                  </option>
                ))}
              </select>
              <button type="submit">Derse kaydet</button>
            </form>
          )}
          {kayitlar.length === 0 ? (
            <p className="soluk">Bu derse kayıtlı öğrenci yok.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Öğrenci</th>
                  <th>Kayıt tarihi</th>
                  {yonetici && <th></th>}
                </tr>
              </thead>
              <tbody>
                {kayitlar.map((k) => (
                  <tr key={k.id}>
                    <td>{adSoyad(k.ogrenci)}</td>
                    <td>{tarihYaz(k.kayit_tarihi)}</td>
                    {yonetici && (
                      <td className="sag">
                        <form action={kayitSil}>
                          <input type="hidden" name="geri" value={geri} />
                          <input type="hidden" name="id" value={k.id} />
                          <button type="submit" className="tehlike kucuk">
                            Kaydı sil
                          </button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* ---------------- Ders materyalleri (slaytlar, notlar) ---------------- */}
      {(dersinOgretmeni || yonetici || kayitli) && (
        <section className="kart" id="materyaller">
          <h2>Ders Materyalleri ({materyaller.length})</h2>

          {(dersinOgretmeni || yonetici) && (
            <details className="kart">
              <summary>Yeni materyal yükle (slayt, PDF, sunum)</summary>
              <MateryalFormu dersId={ders.id} geri={geri} />
            </details>
          )}

          {materyaller.length === 0 ? (
            <p className="soluk">Bu derse henüz materyal yüklenmedi.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Materyal</th><th>Dosya</th><th>Yüklenme</th>{(dersinOgretmeni || yonetici) && <th></th>}</tr>
              </thead>
              <tbody>
                {materyaller.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.baslik}</strong>
                      {m.aciklama && <div className="soluk">{m.aciklama}</div>}
                    </td>
                    <td className="teslim-icerik">
                      <a href={`/dosya?kova=materyal&yol=${encodeURIComponent(m.dosya_yolu)}`} target="_blank">
                        📎 {dosyaAdi(m.dosya_yolu)}
                      </a>
                    </td>
                    <td>{tarihYaz(m.yuklenme_tarihi)}</td>
                    {(dersinOgretmeni || yonetici) && (
                      <td>
                        <form action={materyalSil}>
                          <input type="hidden" name="geri" value={geri} />
                          <input type="hidden" name="materyal_id" value={m.id} />
                          <button type="submit" className="tehlike kucuk">Sil</button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* ---------------- Ödevler ---------------- */}
      {(dersinOgretmeni || yonetici || kayitli) && (
        <section>
          <h2>Ödevler</h2>

          {dersinOgretmeni && (
            <details className="kart">
              <summary>Yeni ödev ekle</summary>
              <form action={odevEkle} className="form">
                <input type="hidden" name="geri" value={geri} />
                <input type="hidden" name="ders_id" value={ders.id} />
                <label>
                  Başlık
                  <input name="baslik" required />
                </label>
                <label>
                  Açıklama
                  <textarea name="aciklama" rows={3} />
                </label>
                <label>
                  Son teslim tarihi (Türkiye saati)
                  <input name="son_teslim" type="datetime-local" required />
                </label>
                <button type="submit">Ödevi ekle</button>
              </form>
            </details>
          )}

          {odevler.length === 0 && <p className="soluk">Bu derste henüz ödev yok.</p>}

          {odevler.map((o) => {
            const odevTeslimleri = teslimler.filter((t) => t.odev_id === o.id);
            const benimTeslimim = ogrenci ? odevTeslimleri[0] : undefined;
            const suresiDoldu = new Date(o.son_teslim).getTime() < Date.now();
            return (
              <article key={o.id} className="kart odev">
                <h3>{o.baslik}</h3>
                <p>
                  Son teslim: <strong>{tarihYaz(o.son_teslim)}</strong>{" "}
                  {suresiDoldu && <span className="rozet turuncu">Süresi doldu (geç teslim kabul edilir)</span>}
                </p>
                {o.aciklama && <p className="metin">{o.aciklama}</p>}

                {(dersinOgretmeni || yonetici) && (
                  <>
                    <h4>Teslimler ({odevTeslimleri.length})</h4>
                    <TeslimTablosu
                      teslimler={odevTeslimleri}
                      sonTeslim={o.son_teslim}
                      puanlanabilir={dersinOgretmeni}
                      geri={geri}
                    />
                  </>
                )}

                {ogrenci && kayitli && (
                  benimTeslimim ? (
                    <div className="kutu bilgi">
                      Teslim ettiniz: {tarihYaz(benimTeslimim.teslim_tarihi)}{" "}
                      {gecMi(benimTeslimim.teslim_tarihi, o.son_teslim) && (
                        <span className="rozet turuncu">Geç teslim</span>
                      )}
                      <br />
                      Puan: <strong>{benimTeslimim.puan ?? "Henüz puanlanmadı"}</strong>
                    </div>
                  ) : (
                    <TeslimFormu odevId={o.id} ogrenciId={profil.id} />
                  )
                )}
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
