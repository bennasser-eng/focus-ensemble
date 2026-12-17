import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Focus ensemble — concentre-toi, tu n'es pas seul",
  description: "Sessions de concentration, d'etude et de travail profond, en presence d'autres personnes, en temps reel. Anonyme, sans compte.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
