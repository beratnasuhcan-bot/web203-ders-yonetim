// Sayfa adresindeki ?hata= veya ?mesaj= değerini kutu olarak gösterir.
export default function Bildirim({
  hata,
  mesaj,
}: {
  hata?: string | string[];
  mesaj?: string | string[];
}) {
  const h = Array.isArray(hata) ? hata[0] : hata;
  const m = Array.isArray(mesaj) ? mesaj[0] : mesaj;
  if (!h && !m) return null;
  return (
    <div role={h ? "alert" : "status"} className={h ? "kutu hata" : "kutu basari"}>
      {h ?? m}
    </div>
  );
}
