import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import "@/styles/globetrotter.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Globetrotter",
  description: "Plan, run and settle up trips.",
};

export const viewport: Viewport = {
  themeColor: "#F6F0E4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="gt">{children}</body>
    </html>
  );
}
