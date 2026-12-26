import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { FridgeProvider } from "@/components/FridgeContext";
import { Navbar } from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Fridge to Feast | Turn Fridge Photos into Meals",
  description:
    "Upload a fridge photo, confirm visible ingredients, discover ranked recipes, and plan your weekly meals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-[#FAF6F0] text-[#1F2924]">
        <FridgeProvider>
          <Suspense fallback={<div className="h-16 border-b border-[#E5DCCD] bg-[#FAF6F0]" />}>
            <Navbar />
          </Suspense>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
          <footer className="border-t border-[#E5DCCD] bg-[#F3ECE1]/60 py-5 text-center text-xs text-[#5C6460]">
            Fridge to Feast • Confirm visible ingredients before cooking • No freshness or food safety estimates are inferred from photos
          </footer>
        </FridgeProvider>
      </body>
    </html>
  );
}
