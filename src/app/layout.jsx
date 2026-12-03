import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter"
});

export const metadata = {
  title: "BringAs | Crewing Management System",
  description: "BringAs Crewing Management System — Crewing & Maritime Management Solution",
  icons: { icon: "/images/brand/bringas-mark.png" }
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen antialiased font-sans">{children}</body>
    </html>
  );
}
