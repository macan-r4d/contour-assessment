import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

import { createServerSupabaseClient } from "@/server/supabase/server-client";

/**
 * Email link confirmation (sign-up confirmation and password recovery).
 *
 * `next` arrives in a URL the user clicked from an email, so it is only
 * honoured when it is a path on this site. Redirecting to whatever it says
 * would turn a link in one of our own emails into an open redirect — a
 * convincing way to send someone to an attacker's sign-in page.
 */
function safeNext(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//")) {
    return "/";
  }

  return value;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  if (!tokenHash || !type) {
    redirect("/auth/error?error=This confirmation link is not valid.");
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

  if (error) {
    redirect("/auth/error?error=This confirmation link has expired or has already been used.");
  }

  redirect(next);
}
