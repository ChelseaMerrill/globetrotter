import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { ConnectionBanner } from "@/components/offline";
import { fontVariables } from "./fonts";
import "@/styles/globetrotter.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Globetrotter",
  description: "Plan, run and settle up trips.",
  // Installed to the home screen (F30); the manifest is src/app/manifest.ts.
  appleWebApp: { capable: true, title: "Globetrotter", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#F6F0E4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="gt">
        <Suspense fallback={null}>
          <ConnectionBanner />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
