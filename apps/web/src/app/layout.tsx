import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/providers/providers";

const title = "CTOS — Chemical Terminal Operating System";
const description =
  "Manage chemical shipment transfers from pre-arrival planning through live execution, reconciliation, and closure.";

// Link previews need the full address of their picture (opengraph-image.png). Vercel fills in the site's own.
const siteHost = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "ctos-eta.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${siteHost}`),
  title,
  description,
  openGraph: { type: "website", siteName: "CTOS", title, description },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
