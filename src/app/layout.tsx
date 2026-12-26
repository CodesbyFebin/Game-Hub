import "./globals.css";
import type { Metadata, Viewport } from "next";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "GameHub PRO — Gaming platform",
  description: "GameHub gaming library, competitions, community and AI assistant.",
  applicationName: "GameHub PRO",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "GameHub PRO", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" }
};

export const viewport: Viewport = {
  themeColor: "#070913",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skiplink" href="#content">Skip to content</a>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
