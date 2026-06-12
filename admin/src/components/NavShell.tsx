"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearToken } from "@/lib/api";

export function NavShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  function onLogout() {
    clearToken();
    router.push("/");
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-[color:var(--border)] px-6 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold">TikTok Admin</span>
          <nav className="flex items-center gap-4 text-sm text-[color:var(--muted)]">
            <Link
              className={pathname?.startsWith("/organizations") ? "text-[color:var(--text)]" : ""}
              href="/organizations"
            >
              Organizations
            </Link>
            <Link
              className={pathname?.startsWith("/attendance") ? "text-[color:var(--text)]" : ""}
              href="/attendance"
            >
              Attendance
            </Link>
          </nav>
        </div>
        <button
          onClick={onLogout}
          className="rounded-md border border-[color:var(--border)] px-3 py-1.5 text-sm text-[color:var(--muted)] hover:text-[color:var(--text)]"
        >
          Logout
        </button>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}
