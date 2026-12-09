import { Caveat, Fraunces, Inter, Special_Elite } from "next/font/google";

/** UI and body text, including money (tabular figures via `.num` / `.money`). */
export const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

/** Trip titles and headings. */
export const fraunces = Fraunces({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-fraunces",
});

/** Owner's notes only, never data. */
export const caveat = Caveat({ subsets: ["latin"], variable: "--font-caveat" });

/** Passport stamps. */
export const specialElite = Special_Elite({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-special-elite",
});

export const fontVariables = [inter, fraunces, caveat, specialElite]
  .map((f) => f.variable)
  .join(" ");
