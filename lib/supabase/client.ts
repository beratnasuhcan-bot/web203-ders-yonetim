import { createBrowserClient } from "@supabase/ssr";

// Tarayıcıda çalışan istemci (kayıt, giriş, dosya yükleme ve teslim).
// Anahtar NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY adıyla okunur; Vercel’in
// Supabase entegrasyonunun tanımladığı NEXT_PUBLIC_SUPABASE_ANON_KEY de kabul edilir.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
  );
}
