import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import { kayitSil, ogrenciKaydet } from "@/app/islemler";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { adSoyad, gecMi, tarihYaz } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Kisi = { ad: string; soyad: string } | null;
type DersKisa = { id: number; kod: string; ad: string } | null;

// Yönetici: bütün ders kayıtları, ödevler ve teslimler
export default async function Yonetim({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  await rolGerekli("yonetici");
  const supabase = await createClient();
  const geri = "/yonetim";

  const [kayitlarS, odevlerS, teslimlerS, derslerS, ogrencilerS] = await Promise.all([
    supabase
      .from("kayitlar")
      .select("id, kayit_tarihi, ogrenci:kullanicilar!kayitlar_ogrenci_id_fkey(ad, soyad), ders:dersler(id, kod, ad)")
      .order("kayit_tarihi", { ascending: false })
      .returns<{ id: number; kayit_tarihi: string; ogrenci: Kisi; ders: DersKisa }[]>(),
    supabase
      .from("odevler")
      .select("id, baslik, son_teslim, ders:dersler(id, kod, ad), teslimler(count)")
      .order("son_teslim", { ascending: false })
      .returns<{ id: number; baslik: string; son_teslim: string; ders: DersKisa; teslimler: { count: number }[] }[]>(),
    supabase
      .from("teslimler")
      .select("id, metin, baglanti, dosya_yolu, puan, teslim_tarihi, ogrenci:kullanicilar!teslimler_ogrenci_id_fkey(ad, soyad), odev:odevler(baslik, son_teslim, ders:dersler(id, kod))")
      .order("teslim_tarihi", { ascending: false })
      .returns<{
        id: number; metin: string | null; baglanti: string | null; dosya_yolu: string | null; puan: number | null;
        teslim_tarihi: string; ogrenci: Kisi;
        odev: { baslik: string; son_teslim: string; ders: { id: number; kod: string } | null } | null;
      }[]>(),
    supabase.from("dersler").select("id, kod, ad").order("kod"),
    supabase.from("kullanicilar").select("id, ad, soyad").eq("rol", "ogrenci").order("ad"),
  ]);

  const kayitlar = kayitlarS.data ?? [];
  const odevler = odevlerS.data ?? [];
  const teslimler = teslimlerS.data ?? [];

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Kayıtlar, Ödevler ve Teslimler</h1>
      <p className="soluk">
        Bütün dersler için <Link href="/dersler">Dersler</Link> sayfasına, kullanıcılar için{" "}
        <Link href="/yonetim/kullanicilar">Kullanıcılar</Link> sayfasına bakın.
      </p>

      <section className="kart">
        <h2>Ders kayıtları ({kayitlar.length})</h2>
        <form action={ogrenciKaydet} className="satir">
          <input type="hidden" name="geri" value={geri} />
          <select name="ogrenci_id" required defaultValue="" aria-label="Öğrenci">
            <option value="" disabled>Öğrenci seçin</option>
            {(ogrencilerS.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>{adSoyad(o)}</option>
            ))}
          </select>
          <select name="ders_id" required defaultValue="" aria-label="Ders">
            <option value="" disabled>Ders seçin</option>
            {(derslerS.data ?? []).map((d) => (
              <option key={d.id} value={d.id}>{d.kod} – {d.ad}</option>
            ))}
          </select>
          <button type="submit">Öğrenciyi derse kaydet</button>
        </form>
        {kayitlar.length === 0 ? (
          <p className="soluk">Kayıt yok.</p>
        ) : (
          <table>
            <thead><tr><th>Öğrenci</th><th>Ders</th><th>Kayıt tarihi</th><th></th></tr></thead>
            <tbody>
              {kayitlar.map((k) => (
                <tr key={k.id}>
                  <td>{adSoyad(k.ogrenci)}</td>
                  <td>{k.ders && <Link href={`/dersler/${k.ders.id}`}>{k.ders.kod} – {k.ders.ad}</Link>}</td>
                  <td>{tarihYaz(k.kayit_tarihi)}</td>
                  <td className="sag">
                    <form action={kayitSil}>
                      <input type="hidden" name="geri" value={geri} />
                      <input type="hidden" name="id" value={k.id} />
                      <button type="submit" className="tehlike kucuk">Kaydı sil</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="kart">
        <h2>Ödevler ({odevler.length})</h2>
        {odevler.length === 0 ? (
          <p className="soluk">Ödev yok.</p>
        ) : (
          <table>
            <thead><tr><th>Ders</th><th>Ödev</th><th>Son teslim</th><th>Teslim sayısı</th></tr></thead>
            <tbody>
              {odevler.map((o) => (
                <tr key={o.id}>
                  <td>{o.ders && <Link href={`/dersler/${o.ders.id}`}>{o.ders.kod}</Link>}</td>
                  <td>{o.baslik}</td>
                  <td>{tarihYaz(o.son_teslim)}</td>
                  <td>{o.teslimler[0]?.count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="kart">
        <h2>Teslimler ({teslimler.length})</h2>
        {teslimler.length === 0 ? (
          <p className="soluk">Teslim yok.</p>
        ) : (
          <table>
            <thead><tr><th>Öğrenci</th><th>Ders / Ödev</th><th>Teslim zamanı</th><th>Teslim</th><th>Puan</th></tr></thead>
            <tbody>
              {teslimler.map((t) => (
                <tr key={t.id}>
                  <td>{adSoyad(t.ogrenci)}</td>
                  <td>{t.odev?.ders?.kod} / {t.odev?.baslik}</td>
                  <td>
                    {tarihYaz(t.teslim_tarihi)}{" "}
                    {t.odev && gecMi(t.teslim_tarihi, t.odev.son_teslim) && <span className="rozet turuncu">Geç</span>}
                  </td>
                  <td className="teslim-icerik">
                    {t.metin && <div className="metin">{t.metin}</div>}
                    {t.baglanti && <div><a href={t.baglanti} target="_blank" rel="noopener noreferrer">{t.baglanti}</a></div>}
                    {t.dosya_yolu && (
                      <div><a href={`/dosya?yol=${encodeURIComponent(t.dosya_yolu)}`} target="_blank">📎 Dosyayı aç</a></div>
                    )}
                  </td>
                  <td><strong>{t.puan ?? "—"}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
