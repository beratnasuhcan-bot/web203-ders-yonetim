import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// E-posta doğrulama bağlantısından dönen kullanıcının oturumunu açar.
export async function GET(istek: NextRequest) {
  const kod = istek.nextUrl.searchParams.get("code");
  if (kod) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(kod);
    if (!error) return NextResponse.redirect(new URL("/panel", istek.url));
  }
  return NextResponse.redirect(
    new URL(
      "/giris?mesaj=" +
        encodeURIComponent("E-posta adresiniz doğrulandı. Şimdi oturum açabilirsiniz."),
      istek.url
    )
  );
}
