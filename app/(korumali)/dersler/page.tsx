import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import { derseKaydol, dersAc } from "@/app/islemler";
import { profilGetir } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { adSoyad } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Ders = {
  id: number;
  kod: string;
  ad: string;
  aciklama: string | null;
  ogretmen_id: string;
  ogretmen: { ad: string; soyad: string } | null;
};

export default async function DerslerSayfasi({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await profilGetir();
  const supabase = await createClient();

  const { data: dersler, error } = await supabase
    .from("dersler")
    .select("id, kod, ad, aciklama, ogretmen_id, ogretmen:kullanicilar!dersler_ogretmen_id_fkey(ad, soyad)")
    .order("kod")
    .returns<Ders[]>();

  let kayitliDersler = new Set<number>();
  if (profil.rol === "ogrenci") {
    const { data } = await supabase.from("kayitlar").select("ders_id").eq("ogrenci_id", profil.id);
    kayitliDersler = new Set((data ?? []).map((k) => k.ders_id as number));
  }

  let ogretmenler: { id: string; ad: string; soyad: string }[] = [];
  if (profil.rol === "yonetici") {
    const { data } = await supabase
      .from("kullanicilar")
      .select("id, ad, soyad")
      .eq("rol", "ogretmen")
      .order("ad");
    ogretmenler = data ?? [];
  }

  return (
    <>
      <Bildirim hata={sp.hata ?? error?.message} mesaj={sp.mesaj} />
      <h1>Bütün Dersler</h1>

      {(profil.rol === "ogretmen" || profil.rol === "yonetici") && (
        <details className="kart">
          <summary>Yeni ders aç</summary>
          <form action={dersAc} className="form">
            <input type="hidden" name="geri" value="/dersler" />
            <div className="ikili">
              <label>
                Ders kodu
                <input name="kod" required placeholder="ör. WEB203" />
              </label>
              <label>
                Ders adı
                <input name="ad" required placeholder="ör. Veritabanı Yönetim Sistemleri" />
              </label>
            </div>
            <label>
              Açıklama
              <textarea name="aciklama" rows={2} />
            </label>
            {profil.rol === "yonetici" ? (
              <label>
                Dersin öğretmeni
                <select name="ogretmen_id" required defaultValue="">
                  <option value="" disabled>
                    Öğretmen seçin
                  </option>
                  {ogretmenler.map((o) => (
                    <option key={o.id} value={o.id}>
                      {adSoyad(o)}
                    </option>
                  ))}
                </select>
                {ogretmenler.length === 0 && (
                  <small>
                    Henüz öğretmen rolünde kullanıcı yok. Önce{" "}
                    <Link href="/yonetim/kullanicilar">Kullanıcılar</Link> sayfasından bir
                    kullanıcıyı öğretmen yapın.
                  </small>
                )}
              </label>
            ) : (
              <p className="soluk">Ders sizin adınıza açılacaktır.</p>
            )}
            <button type="submit">Dersi aç</button>
          </form>
        </details>
      )}

      {dersler && dersler.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Kod</th>
              <th>Ders</th>
              <th>Öğretmen</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {dersler.map((d) => (
              <tr key={d.id}>
                <td>{d.kod}</td>
                <td>
                  <Link href={`/dersler/${d.id}`}>{d.ad}</Link>
                  {d.aciklama && <div className="soluk">{d.aciklama}</div>}
                </td>
                <td>{adSoyad(d.ogretmen)}</td>
                <td className="sag">
                  {profil.rol === "ogrenci" && (
                    <form action={derseKaydol} className="satir">
                      {kayitliDersler.has(d.id) && <span className="rozet yesil">Kayıtlısınız</span>}
                      <input type="hidden" name="geri" value="/dersler" />
                      <input type="hidden" name="ders_id" value={d.id} />
                      <button type="submit" className={kayitliDersler.has(d.id) ? "ikincil kucuk" : "kucuk"}>
                        Kaydol
                      </button>
                    </form>
                  )}
                  {profil.rol !== "ogrenci" && (
                    <Link href={`/dersler/${d.id}`} className="dugme ikincil kucuk">
                      {d.ogretmen_id === profil.id || profil.rol === "yonetici" ? "Yönet" : "Ayrıntı"}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="soluk">Henüz ders açılmamış.</p>
      )}
    </>
  );
}
