import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Rol } from "./yardimci";

export type Profil = { id: string; ad: string; soyad: string; rol: Rol };

// Oturumdaki kullanıcının profilini getirir; oturum yoksa giriş sayfasına yönlendirir.
export const profilGetir = cache(async (): Promise<Profil> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/giris");

  const { data } = await supabase
    .from("kullanicilar")
    .select("id, ad, soyad, rol")
    .eq("id", user.id)
    .single();
  if (!data) redirect("/giris?hata=" + encodeURIComponent("Profil bulunamadı."));
  return data as Profil;
});

// Sayfayı yalnızca belirtilen rollere açar.
export async function rolGerekli(...roller: Rol[]): Promise<Profil> {
  const profil = await profilGetir();
  if (!roller.includes(profil.rol)) {
    redirect(
      "/panel?hata=" + encodeURIComponent("Bu sayfaya erişim yetkiniz yok.")
    );
  }
  return profil;
}
