import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Sunucuda (sayfalar, server action'lar, route handler'lar) çalışan istemci.
// Kullanıcının oturum çereziyle çalışır; bütün sorgular kullanıcının
// kimliğiyle gider ve veritabanındaki RLS kuralları uygulanır.
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component çerez yazamaz; oturumu proxy.ts yeniler.
          }
        },
      },
    },
  );
}
