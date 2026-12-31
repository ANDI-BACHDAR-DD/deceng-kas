import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SITE } from "@/lib/site";
import "./globals.css";

const jakarta = localFont({ src: "../fonts/plus-jakarta-sans-latin-wght-normal.woff2", variable: "--font-jakarta", weight: "200 800", display: "swap" });
const jetbrains = localFont({ src: "../fonts/jetbrains-mono-latin-wght-normal.woff2", variable: "--font-jetbrains", weight: "100 800", display: "swap" });

const origin = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: { default: `${SITE.name}: ${SITE.tagline.toLowerCase()}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.author.name, url: SITE.author.url }],
  creator: SITE.author.name,
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "black-translucent" },
  openGraph: { title: SITE.name, description: SITE.description, type: "website", locale: "id_ID" },
};
export const viewport: Viewport = { themeColor: "#07090e", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Before the first paint, so that the light theme doesn't jump into place and hidden amounts never flash up.
const looks = `try{var d=document.documentElement,l=localStorage;if(l.getItem("deceng-kas-theme")==="light"){d.dataset.theme="light";document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#f4f6fb")}if(l.getItem("deceng-kas-hide")==="on")d.dataset.hide="on"}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" data-theme="dark" data-hide="off" suppressHydrationWarning className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: looks }} />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
