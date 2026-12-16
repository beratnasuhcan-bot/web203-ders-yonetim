import Bildirim from "@/components/Bildirim";
import { rolDegistir } from "@/app/islemler";
import { rolGerekli } from "@/lib/oturum";
import { createClient } from "@/lib/supabase/server";
import { ROL_ADLARI, tarihYaz, type Rol } from "@/lib/yardimci";
import type { SayfaParams } from "@/lib/sayfa";

// Yönetici: bütün kullanıcıları adları ve rolleriyle listeler, rolleri değiştirir.
export default async function Kullanicilar({ searchParams }: { searchParams: SayfaParams }) {
  const sp = await searchParams;
  const profil = await rolGerekli("yonetici");
  const supabase = await createClient();
  const geri = "/yonetim/kullanicilar";

  const { data } = await supabase
    .from("kullanicilar")
    .select("id, ad, soyad, rol, olusturulma")
    .order("ad")
    .order("soyad")
    .returns<{ id: string; ad: string; soyad: string; rol: Rol; olusturulma: string }[]>();
  const kullanicilar = data ?? [];

  return (
    <>
      <Bildirim hata={sp.hata} mesaj={sp.mesaj} />
      <h1>Kullanıcılar ve Roller</h1>
      <table>
        <thead>
          <tr><th>Ad Soyad</th><th>Rol</th><th>Hesap açılışı</th><th>Rolü değiştir</th></tr>
        </thead>
        <tbody>
          {kullanicilar.map((k) => (
            <tr key={k.id}>
              <td>
                {k.ad} {k.soyad} {k.id === profil.id && <span className="soluk">(siz)</span>}
              </td>
              <td><span className={`rozet rol-${k.rol}`}>{ROL_ADLARI[k.rol]}</span></td>
              <td>{tarihYaz(k.olusturulma)}</td>
              <td>
                <form action={rolDegistir} className="satir">
                  <input type="hidden" name="geri" value={geri} />
                  <input type="hidden" name="kullanici_id" value={k.id} />
                  <select name="rol" defaultValue={k.rol} aria-label={`${k.ad} ${k.soyad} rolü`}>
                    {(Object.keys(ROL_ADLARI) as Rol[]).map((r) => (
                      <option key={r} value={r}>{ROL_ADLARI[r]}</option>
                    ))}
                  </select>
                  <button type="submit" className="kucuk">Kaydet</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
