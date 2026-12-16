"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function GirisFormu() {
  const router = useRouter();
  const params = useSearchParams();
  const [hata, setHata] = useState<string | null>(params.get("hata"));
  const [bekliyor, setBekliyor] = useState(false);

  async function gonder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHata(null);
    setBekliyor(true);
    const fd = new FormData(e.currentTarget);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(fd.get("email")).trim(),
      password: String(fd.get("sifre")),
    });
    setBekliyor(false);
    if (error) {
      setHata(
        error.code === "email_not_confirmed"
          ? "E-posta adresiniz henüz doğrulanmamış. Gelen kutunuzdaki bağlantıya tıklayın."
          : "E-posta adresi veya şifre hatalı."
      );
      return;
    }
    router.replace("/panel");
    router.refresh();
  }

  return (
    <main className="dar">
      <h1>Ders Yönetim Sistemi</h1>
      <section className="kart">
        <h2>Oturum aç</h2>
        {params.get("mesaj") && <div className="kutu basari">{params.get("mesaj")}</div>}
        {hata && <div className="kutu hata" role="alert">{hata}</div>}
        <form onSubmit={gonder} className="form">
          <label>
            E-posta
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Şifre
            <input name="sifre" type="password" required autoComplete="current-password" />
          </label>
          <button type="submit" disabled={bekliyor}>
            {bekliyor ? "Giriş yapılıyor…" : "Giriş yap"}
          </button>
        </form>
        <p>
          Hesabınız yok mu? <Link href="/kayit">Hesap açın</Link>
        </p>
      </section>
    </main>
  );
}

export default function GirisSayfasi() {
  return (
    <Suspense>
      <GirisFormu />
    </Suspense>
  );
}
