"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Camera, ChefHat, ListChecks, UtensilsCrossed } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Scan Fridge", icon: Camera },
  { href: "/review", label: "Ingredients", icon: ListChecks },
  { href: "/recipes", label: "Recipes", icon: UtensilsCrossed },
  { href: "/planner", label: "Weekly Planner", icon: CalendarDays },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5DCCD] bg-[#FAF6F0]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2D6A4F] text-white shadow-sm transition group-hover:bg-[#1B4332]">
            <ChefHat className="h-5 w-5" />
          </span>
          <div>
            <span className="block text-lg font-bold tracking-tight text-[#1F2924]">
              Fridge to Feast
            </span>
            <span className="block text-xs text-[#5C6460]">
              Snap ingredients, cook smarter
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2" aria-label="Primary">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-[#2D6A4F] text-white shadow-sm"
                    : "text-[#37423C] hover:bg-[#EDE4D6]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
