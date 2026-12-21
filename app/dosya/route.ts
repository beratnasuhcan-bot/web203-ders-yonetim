import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

import { KOVA, MATERYAL_KOVA } from "@/lib/sabitler";

// Teslim dosyasını (ya da ?kova=materyal ile ders materyalini) açar: kullanıcının oturumuyla 60 saniyelik imzalı
// bağlantı oluşturur. Kullanıcının dosyayı görme yetkisi yoksa
// storage.objects üzerindeki RLS politikası isteği reddeder.
export async function GET(istek: NextRequest) {
  const yol = istek.nextUrl.searchParams.get("yol");
  if (!yol) return new NextResponse("Dosya yolu belirtilmedi.", { status: 400 });

  const kova = istek.nextUrl.searchParams.get("kova") === "materyal" ? MATERYAL_KOVA : KOVA;

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(kova).createSignedUrl(yol, 60);
  if (error || !data) {
    return new NextResponse("Bu dosyayı görme yetkiniz yok ya da dosya bulunamadı.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.redirect(data.signedUrl);
}
