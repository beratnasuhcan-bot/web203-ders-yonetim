import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import TeslimFormu from "@/components/TeslimFormu";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { gecMi, tarihYaz } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

type Odev = {
  id: number;
  ders_id: number;
  baslik: string;
  aciklama: string | null;
  son_teslim: string;
  ders: { kod: string; ad: string } | null;
};

// Öğrencinin kayıtlı olduğu derslerin ödevleri ve son teslim tarihleri
export default async function Odevlerim({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await rolGerekli("ogrenci");
  const supabase = await createClient();

  const { data: kayitlar } = await supabase
    .from("kayitlar")
    .select("ders_id")
    .eq("ogrenci_id", profil.id);
  const dersIdleri = (kayitlar ?? []).map((k) => k.ders_id as number);

  let odevler: Odev[] = [];
  if (dersIdleri.length > 0) {
    const { data } = await supabase
      .from("odevler")
      .select("id, ders_id, baslik, aciklama, son_teslim, ders:dersler(kod, ad)")
      .in("ders_id", dersIdleri)
      .order("son_teslim")
      .returns<Odev[]>();
    odevler = data ?? [];
  }

  const { data: teslimler } = await supabase
    .from("teslimler")
    .select("odev_id, teslim_tarihi, puan")
    .eq("ogrenci_id", profil.id);
  const teslimHaritasi = new Map(
    (teslimler ?? []).map((t) => [t.odev_id as number, t as { teslim_tarihi: string; puan: number | null }])
  );

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Ödevlerim</h1>
      <p className="soluk">Kayıtlı olduğunuz derslerin ödevleri. Son teslim tarihi geçmiş ödevler de teslim edilebilir; geç teslim olarak işaretlenir.</p>
      {odevler.length === 0 && (
        <p className="soluk">
          Görüntülenecek ödev yok. <Link href="/dersler">Derslere kaydolun</Link>.
        </p>
      )}
      {odevler.map((o) => {
        const teslim = teslimHaritasi.get(o.id);
        const suresiDoldu = new Date(o.son_teslim).getTime() < Date.now();
        return (
          <article key={o.id} className="kart odev">
            <div className="soluk">
              {o.ders?.kod} – {o.ders?.ad}
            </div>
            <h3>{o.baslik}</h3>
            <p>
              Son teslim: <strong>{tarihYaz(o.son_teslim)}</strong>{" "}
              {suresiDoldu && !teslim && <span className="rozet turuncu">Süresi doldu</span>}
            </p>
            {o.aciklama && <p className="metin">{o.aciklama}</p>}
            {teslim ? (
              <div className="kutu bilgi">
                Teslim ettiniz: {tarihYaz(teslim.teslim_tarihi)}{" "}
                {gecMi(teslim.teslim_tarihi, o.son_teslim) && <span className="rozet turuncu">Geç teslim</span>}
                <br />
                Puan: <strong>{teslim.puan ?? "Henüz puanlanmadı"}</strong>
              </div>
            ) : (
              <TeslimFormu odevId={o.id} ogrenciId={profil.id} />
            )}
          </article>
        );
      })}
    </>
  );
}
