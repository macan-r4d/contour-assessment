import { GraduationCap } from "lucide-react";
import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center gap-8 bg-muted/40 p-6 md:p-10">
      <Link
        href="/"
        className="flex items-center gap-2 text-lg font-semibold tracking-tight"
      >
        <GraduationCap className="size-6" aria-hidden />
        Contour Learning
      </Link>

      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
