import type { Metadata, Viewport } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Safarinet · See Kenya before you choose",
  description: "A live 3D map of Kenya built from satellite and elevation data. Save the places you'd wake up in and Safarinet flies your route.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0C110F", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${geistMono.variable}`}>
      {/* Extensions such as Grammarly add attributes to <body> before hydration. This only ignores body's own attributes, not its children. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
