import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { adSoyad, tarihYaz } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Ders = {
  id: number;
  kod: string;
  ad: string;
  ogretmen: { ad: string; soyad: string } | null;
};

// Öğrenci: kayıtlı olduğu dersler. Öğretmen: verdiği dersler.
export default async function Derslerim({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await rolGerekli("ogrenci", "ogretmen");
  const supabase = await createClient();

  if (profil.rol === "ogretmen") {
    const { data } = await supabase
      .from("dersler")
      .select("id, kod, ad, kayitlar(count), odevler(count)")
      .eq("ogretmen_id", profil.id)
      .order("kod")
      .returns<{ id: number; kod: string; ad: string; kayitlar: { count: number }[]; odevler: { count: number }[] }[]>();
    const dersler = data ?? [];
    return (
      <>
        <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
        <h1>Verdiğim Dersler</h1>
        {dersler.length === 0 ? (
          <p className="soluk">
            Size atanmış ders yok. <Link href="/dersler">Dersler</Link> sayfasından ders açabilirsiniz.
          </p>
        ) : (
          <table>
            <thead>
              <tr><th>Kod</th><th>Ders</th><th>Kayıtlı öğrenci</th><th>Ödev</th><th></th></tr>
            </thead>
            <tbody>
              {dersler.map((d) => (
                <tr key={d.id}>
                  <td>{d.kod}</td>
                  <td>{d.ad}</td>
                  <td>{d.kayitlar[0]?.count ?? 0}</td>
                  <td>{d.odevler[0]?.count ?? 0}</td>
                  <td className="sag">
                    <Link href={`/dersler/${d.id}`} className="dugme kucuk">Dersi yönet</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    );
  }

  const { data } = await supabase
    .from("kayitlar")
    .select("id, kayit_tarihi, ders:dersler(id, kod, ad, ogretmen:kullanicilar!dersler_ogretmen_id_fkey(ad, soyad))")
    .eq("ogrenci_id", profil.id)
    .order("kayit_tarihi")
    .returns<{ id: number; kayit_tarihi: string; ders: Ders | null }[]>();
  const kayitlar = data ?? [];

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Kayıtlı Olduğum Dersler</h1>
      {kayitlar.length === 0 ? (
        <p className="soluk">
          Henüz bir derse kayıtlı değilsiniz. <Link href="/dersler">Dersler</Link> sayfasından kaydolabilirsiniz.
        </p>
      ) : (
        <table>
          <thead>
            <tr><th>Kod</th><th>Ders</th><th>Öğretmen</th><th>Kayıt tarihi</th></tr>
          </thead>
          <tbody>
            {kayitlar.map((k) => (
              <tr key={k.id}>
                <td>{k.ders?.kod}</td>
                <td><Link href={`/dersler/${k.ders?.id}`}>{k.ders?.ad}</Link></td>
                <td>{adSoyad(k.ders?.ogretmen)}</td>
                <td>{tarihYaz(k.kayit_tarihi)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
