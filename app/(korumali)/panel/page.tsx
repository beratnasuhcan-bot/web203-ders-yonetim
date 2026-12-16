import Link from "next/link";
import Bildirim from "@/components/Bildirim";
import { profilGetir } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { ROL_ADLARI } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

export default async function Panel({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await profilGetir();
  const supabase = await createClient();

  const say = async (tablo: string) =>
    (await supabase.from(tablo).select("*", { count: "exact", head: true })).count ?? 0;

  const [dersSayisi, kayitSayisi, odevSayisi, teslimSayisi] = await Promise.all([
    say("dersler"),
    say("kayitlar"),
    say("odevler"),
    say("teslimler"),
  ]);

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>
        Hoş geldiniz, {profil.ad} {profil.soyad}
      </h1>
      <p>
        Rolünüz: <strong>{ROL_ADLARI[profil.rol]}</strong>
      </p>

      <div className="istatistik">
        <div className="kart"><b>{dersSayisi}</b><span>Toplam ders</span></div>
        <div className="kart">
          <b>{kayitSayisi}</b>
          <span>{profil.rol === "ogrenci" ? "Ders kaydım" : profil.rol === "ogretmen" ? "Derslerimdeki kayıt" : "Ders kaydı"}</span>
        </div>
        <div className="kart">
          <b>{odevSayisi}</b>
          <span>{profil.rol === "yonetici" ? "Ödev" : "Görebildiğim ödev"}</span>
        </div>
        <div className="kart">
          <b>{teslimSayisi}</b>
          <span>{profil.rol === "ogrenci" ? "Teslimim" : "Teslim"}</span>
        </div>
      </div>

      <section className="kart">
        <h2>Neler yapabilirsiniz?</h2>
        {profil.rol === "ogrenci" && (
          <ul>
            <li><Link href="/dersler">Dersler</Link> sayfasından derslere kaydolun.</li>
            <li><Link href="/odevlerim">Ödevlerim</Link> sayfasında ödevleri görün ve teslim edin.</li>
            <li><Link href="/teslimlerim">Teslimlerim</Link> sayfasında puanlarınızı görün.</li>
          </ul>
        )}
        {profil.rol === "ogretmen" && (
          <ul>
            <li><Link href="/dersler">Dersler</Link> sayfasından kendi adınıza ders açın.</li>
            <li><Link href="/derslerim">Verdiğim Dersler</Link> sayfasından bir derse girip bilgilerini güncelleyin, kayıtlı öğrencileri görün, ödev ekleyin, teslimleri açın ve puanlayın.</li>
          </ul>
        )}
        {profil.rol === "yonetici" && (
          <ul>
            <li><Link href="/yonetim/kullanicilar">Kullanıcılar ve Roller</Link>: bütün kullanıcıları görün, rollerini değiştirin.</li>
            <li><Link href="/dersler">Dersler</Link>: ders açın, derse öğretmen atayın, öğretmen değiştirin.</li>
            <li><Link href="/yonetim">Kayıtlar, Ödevler, Teslimler</Link>: bütün kayıtları, ödevleri ve teslimleri görün; öğrenci kaydedin veya kaydını silin.</li>
          </ul>
        )}
      </section>
    </>
  );
}
