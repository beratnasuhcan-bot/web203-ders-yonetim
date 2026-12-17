import Link from "next/link";
import { profilGetir } from "@/lib/oturum";
import { ROL_ADLARI } from "@/lib/yardimci";

// Bu gruptaki bütün sayfalar yalnızca oturum açmış kullanıcılara açıktır.
export default async function KorumaliDuzen({
  children,
}: {
  children: React.ReactNode;
}) {
  const profil = await profilGetir();

  const baglantilar: { href: string; yazi: string }[] = [
    { href: "/panel", yazi: "Panel" },
    { href: "/dersler", yazi: "Dersler" },
  ];
  if (profil.rol === "ogrenci") {
    baglantilar.push(
      { href: "/derslerim", yazi: "Derslerim" },
      { href: "/odevlerim", yazi: "Ödevlerim" },
      { href: "/teslimlerim", yazi: "Teslimlerim ve Puanlarım" },
      { href: "/staj", yazi: "Staj Dosyalarım" }
    );
  }
  if (profil.rol === "ogretmen") {
    baglantilar.push({ href: "/derslerim", yazi: "Verdiğim Dersler" });
  }
  if (profil.rol === "yonetici") {
    baglantilar.push(
      { href: "/yonetim", yazi: "Kayıtlar, Ödevler, Teslimler" },
      { href: "/yonetim/kullanicilar", yazi: "Kullanıcılar ve Roller" },
      { href: "/staj", yazi: "Staj Dosyaları" }
    );
  }

  return (
    <>
      <header className="ust">
        <div className="ust-ic">
          <Link href="/panel" className="logo">
            Ders Yönetim Sistemi
          </Link>
          <div className="kullanici">
            <span data-test="kullanici-adi">
              {profil.ad} {profil.soyad}
            </span>
            <span className={`rozet rol-${profil.rol}`} data-test="kullanici-rolu">
              {ROL_ADLARI[profil.rol]}
            </span>
            <form action="/cikis" method="post">
              <button type="submit" className="ikincil kucuk">
                Oturumu kapat
              </button>
            </form>
          </div>
        </div>
        <nav className="menu">
          {baglantilar.map((b) => (
            <Link key={b.href} href={b.href}>
              {b.yazi}
            </Link>
          ))}
        </nav>
      </header>
      <main className="icerik">{children}</main>
    </>
  );
}
