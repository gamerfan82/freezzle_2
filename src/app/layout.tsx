import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import { SessionProvider } from "@/components/SessionProvider";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vazirmatn",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "فری‌زل | خرید و فروش خودرو در مناطق آزاد",
  description: "بازار تخصصی خودروهای ژاپنی، آلمانی و کره‌ای در مناطق آزاد ایران - freezzle",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className={`${vazirmatn.variable} font-sans antialiased`}>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}