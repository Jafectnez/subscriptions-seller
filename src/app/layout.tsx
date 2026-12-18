import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import SessionGuard from "@/components/SessionGuard";

const geist = Geist({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Subscriptions Seller",
  description: "Gestión de suscripciones de streaming",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full">
      <body className={`${geist.className} bg-gray-950 text-white h-full`}>
        <SessionGuard />
        {children}
      </body>
    </html>
  );
}
