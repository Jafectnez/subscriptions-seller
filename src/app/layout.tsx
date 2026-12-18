import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import SessionGuard from "@/components/SessionGuard";
import { LocaleProvider } from "@/i18n/client";
import { getLocale, getT } from "@/i18n/server";

const geist = Geist({ subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: "Subscriptions Seller",
    description: t('Gestión de suscripciones de streaming'),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    <html lang={locale} className="h-full">
      <body className={`${geist.className} bg-gray-950 text-white h-full`}>
        <LocaleProvider locale={locale}>
          <SessionGuard />
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
