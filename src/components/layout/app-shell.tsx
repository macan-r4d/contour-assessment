import { GraduationCap } from "lucide-react";
import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { type NavLink, NavLinks } from "@/components/layout/nav-links";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS } from "@/domain/enums/role";
import type { Actor } from "@/server/auth/actor";

/**
 * The signed-in chrome.
 *
 * Navigation is built from the actor resolved server-side, so an admin-only
 * link is never sent to a student's browser at all — rather than rendered and
 * hidden with CSS. The links it does render are still backed by the layout
 * guards and the API's own policies; this only decides what is worth showing.
 */
function linksFor(actor: Actor): NavLink[] {
  if (actor.isAdmin) {
    return [{ href: "/admin/consultations", label: "All consultations" }];
  }

  return [{ href: "/dashboard", label: "My consultations" }];
}

export function AppShell({
  actor,
  children,
}: {
  actor: Actor;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <GraduationCap className="size-5" aria-hidden />
            <span className="hidden sm:inline">Contour Learning</span>
          </Link>

          <div className="ml-2">
            <NavLinks links={linksFor(actor)} />
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-none">{actor.name}</p>
              <p className="text-xs text-muted-foreground">{actor.email}</p>
            </div>
            <Badge variant={actor.isAdmin ? "default" : "secondary"}>
              {ROLE_LABELS[actor.role]}
            </Badge>
            <ThemeSwitcher />
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
