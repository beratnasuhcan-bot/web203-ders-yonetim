import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Oturum açmadan girilebilen sayfalar
const ACIK_SAYFALAR = ["/giris", "/kayit", "/auth"];

function acikSayfaMi(yol: string) {
  return ACIK_SAYFALAR.some((s) => yol === s || yol.startsWith(s + "/"));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Süresi dolmak üzere olan oturumu bu satır yeniler; yeni anahtar yukarıdaki
  // setAll ile çereze yazılır. createServerClient ile bu satır arasına kod yazma.
  const { data } = await supabase.auth.getClaims();
  const girisYapti = Boolean(data?.claims);
  const yol = request.nextUrl.pathname;

  // Korumalı sayfalar: oturum yoksa giriş sayfasına
  if (!girisYapti && !acikSayfaMi(yol)) {
    const url = request.nextUrl.clone();
    url.pathname = "/giris";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Oturum açmış kullanıcı giriş/kayıt sayfasına gelirse panele
  if (girisYapti && (yol === "/giris" || yol === "/kayit")) {
    const url = request.nextUrl.clone();
    url.pathname = "/panel";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
