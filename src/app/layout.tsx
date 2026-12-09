import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Globetrotter",
  description: "Plan, run and settle up trips.",
};

// Fonts and the visual system arrive in issue #2.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
