import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { siteUrl } from "@/lib/config";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "MedScribeAI | Connected clinic workflows",
    template: "%s | MedScribeAI",
  },
  description:
    "An academic healthcare workspace for clinic coordination and clinician-led documentation.",
  openGraph: {
    type: "website",
    siteName: "MedScribeAI",
    title: "MedScribeAI",
    description: "Connected clinic workflows and clinician-led documentation.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only">
          Skip to content
        </a>
        <header className="border-b border-border bg-background print:hidden">
          <div className="wrap flex flex-wrap items-center justify-between gap-4 py-4">
            <Brand />
            <nav
              aria-label="Main navigation"
              className="order-last flex w-full flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium sm:order-none sm:w-auto"
            >
              <Link href="/product">Product</Link>
              <Link href="/solutions">Solutions</Link>
              <Link href="/clinical-intelligence">Clinical intelligence</Link>
              <Link href="/security">Security</Link>
              <Link href="/resources">Resources</Link>
            </nav>
            <div className="flex items-center gap-3">
              <Link href="/login" className="text-sm font-semibold">
                Sign in
              </Link>
              <Button asChild>
                <Link href="/demo">Request demo</Link>
              </Button>
            </div>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="border-t border-border brand-night py-10 text-slate-100 print:hidden">
          <div className="wrap flex flex-wrap justify-between gap-8">
            <div>
              <Brand mode="dark" />
              <p className="mt-3 max-w-xs text-sm text-slate-300">
                An academic healthcare software prototype for synthetic data.
              </p>
            </div>
            <nav
              aria-label="Footer"
              className="grid grid-cols-2 gap-x-9 gap-y-3 text-sm"
            >
              <Link href="/about">About</Link>
              <Link href="/docs">Documentation</Link>
              <Link href="/contact">Contact</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
