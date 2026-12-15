import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "./navbar/navbar";
import { LibraryProvider } from "./ui/library-state";

const bodyFont = Geist({
  subsets: ["latin"],
  variable: "--font-body",
});

const monoFont = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-code",
});

export const metadata: Metadata = {
  title: "VideoX — Video, from upload to playback",
  description:
    "A full-stack video platform for direct uploads, cloud processing, and finished playback.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scheme-only-dark">
      <body className={`${bodyFont.variable} ${monoFont.variable} antialiased`}>
        <a
          href="#main-content"
          className="fixed left-4 top-4 z-999 -translate-y-24 rounded-lg bg-foreground px-3 py-2 text-sm font-medium text-background focus:translate-y-0"
        >
          Skip to content
        </a>
        <LibraryProvider>
          <Navbar />
          {children}
        </LibraryProvider>
      </body>
    </html>
  );
}
