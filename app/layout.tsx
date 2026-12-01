import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuantBuild",
  description: "Photo estimates for delivered construction materials and wall material usage",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "QuantBuild", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#d97706", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden>▦</span> QuantBuild
          </Link>
          <nav>
            <Link href="/count">Check delivery</Link>
            <Link href="/wall">Wall estimate</Link>
          </nav>
        </header>
        <main className="container">{children}</main>
        <footer className="footer">
          Results are AI estimates from photos, not exact measurements. Recount by hand before disputing a delivery.
        </footer>
      </body>
    </html>
  );
}
