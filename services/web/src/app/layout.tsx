import type { Metadata } from "next";
import { IBM_Plex_Mono, Public_Sans, Spectral } from "next/font/google";
import "./globals.css";

const spectral = Spectral({ variable: "--font-spectral", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700", "800"] });
const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700", "800"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Sauti — Campaign OS",
  description: "Campaign operating system for Kenyan political campaigns",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${spectral.variable} ${publicSans.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
