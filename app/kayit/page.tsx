"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function KayitSayfasi() {
  const router = useRouter();
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  async function gonder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHata(null);
    const fd = new FormData(e.currentTarget);
    const ad = String(fd.get("ad")).trim();
    const soyad = String(fd.get("soyad")).trim();
    const sifre = String(fd.get("sifre"));
    if (!ad || !soyad) return setHata("Ad ve soyad boş bırakılamaz.");
    if (sifre.length < 6) return setHata("Şifre en az 6 karakter olmalıdır.");

    setBekliyor(true);
    // Profil (kullanicilar satırı) veritabanındaki tetikleyici tarafından
    // "ogrenci" rolüyle otomatik oluşturulur.
    const { data, error } = await createClient().auth.signUp({
      email: String(fd.get("email")).trim(),
      password: sifre,
      options: {
        data: { ad, soyad },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBekliyor(false);
    if (error) {
      setHata(
        error.code === "user_already_exists"
          ? "Bu e-posta adresiyle zaten bir hesap var."
          : error.code === "weak_password"
            ? "Şifre çok zayıf. Daha uzun bir şifre seçin."
            : error.code === "over_email_send_rate_limit"
              ? "Hesap açılamadı: doğrulama e-postası gönderme sınırı aşıldı. Supabase panelinde \"Confirm email\" ayarı kapatılmalı ya da bir süre sonra tekrar denenmeli."
              : error.code === "email_address_invalid"
                ? "Geçersiz e-posta adresi."
                : "Hesap açılamadı: " + error.message
      );
      return;
    }
    if (data.session) {
      router.replace("/panel");
      router.refresh();
    } else {
      setBilgi(
        "Hesabınız oluşturuldu. E-posta adresinize gönderilen doğrulama bağlantısına tıkladıktan sonra oturum açabilirsiniz."
      );
    }
  }

  return (
    <main className="dar">
      <h1>Ders Yönetim Sistemi</h1>
      <section className="kart">
        <h2>Hesap aç</h2>
        {hata && <div className="kutu hata" role="alert">{hata}</div>}
        {bilgi ? (
          <div className="kutu basari">{bilgi}</div>
        ) : (
          <form onSubmit={gonder} className="form">
            <div className="ikili">
              <label>
                Ad
                <input name="ad" required autoComplete="given-name" />
              </label>
              <label>
                Soyad
                <input name="soyad" required autoComplete="family-name" />
              </label>
            </div>
            <label>
              E-posta
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label>
              Şifre (en az 6 karakter)
              <input name="sifre" type="password" required minLength={6} autoComplete="new-password" />
            </label>
            <button type="submit" disabled={bekliyor}>
              {bekliyor ? "Hesap açılıyor…" : "Hesap aç"}
            </button>
          </form>
        )}
        <p>
          Zaten hesabınız var mı? <Link href="/giris">Oturum açın</Link>
        </p>
      </section>
    </main>
  );
}
