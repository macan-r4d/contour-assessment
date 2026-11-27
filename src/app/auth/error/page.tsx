import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function ErrorMessage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <p className="text-sm text-muted-foreground">
      {error ?? "An unspecified error occurred."}
    </p>
  );
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Sorry, something went wrong</CardTitle>
      </CardHeader>
      <CardContent>
        <Suspense fallback={null}>
          <ErrorMessage searchParams={searchParams} />
        </Suspense>
      </CardContent>
      <CardFooter>
        <Button asChild variant="outline">
          <Link href="/auth/login">Back to sign in</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
