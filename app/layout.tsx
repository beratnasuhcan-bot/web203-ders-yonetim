import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ders Yönetim Sistemi",
  description: "WEB 203 Veritabanı Yönetim Sistemleri final projesi",
};

export default function KokDuzen({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
