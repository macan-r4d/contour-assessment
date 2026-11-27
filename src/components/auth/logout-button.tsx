"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const logout = async () => {
    setIsSigningOut(true);
    await createClient().auth.signOut();

    router.push("/auth/login");
    // Clears the server components rendered for the old session, so the
    // previous user's name is not still on screen behind the login page.
    router.refresh();
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={logout}
      disabled={isSigningOut}
    >
      <LogOut className="size-4" aria-hidden />
      <span className="hidden sm:inline">
        {isSigningOut ? "Signing out…" : "Sign out"}
      </span>
    </Button>
  );
}
