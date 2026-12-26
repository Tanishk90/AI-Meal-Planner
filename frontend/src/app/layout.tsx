import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { FridgeProvider } from "@/components/FridgeContext";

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
      <body className="min-h-full bg-[#EFECE3] text-[#1E241E]">
        <FridgeProvider>
          <AppShell>{children}</AppShell>
        </FridgeProvider>
      </body>
    </html>
  );
}
