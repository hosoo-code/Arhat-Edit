import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";
import { getAccess } from "@/lib/access";

export const metadata: Metadata = {
  title: "ARHAT EDIT — Mobile Legends account showcase editor",
  description:
    "Premium Mobile Legends аккаунт showcase edit хийх онлайн засварлагч. Зурагнууд серверт хадгалагдахгүй, зөвхөн таны төхөөрөмж дээр.",
  applicationName: "ARHAT EDIT",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#05060a",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const access = await getAccess();
  return (
    <html lang="mn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Oswald:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased">
        <Header access={access} />
        <main className="pb-24 pt-[72px]">{children}</main>
        <footer className="border-t border-white/8 py-10 text-center text-xs text-white/35">
          <div className="section-pad space-y-1">
            <p className="font-display text-sm uppercase tracking-[.3em] text-white/55">ARHAT EDIT</p>
            <p>Edit зургууд серверт хадгалагдахгүй · Төлбөр: MonPay гар аргаар баталгаажна</p>
            <p>© {new Date().getFullYear()} ARHAT EDIT</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
