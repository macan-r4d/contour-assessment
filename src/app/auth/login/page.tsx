import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export default function Page() {
  return (
    // The form reads `next` from the query string, which makes it dependent on
    // the request; the boundary lets the rest of the page render first.
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <LoginForm />
    </Suspense>
  );
}
