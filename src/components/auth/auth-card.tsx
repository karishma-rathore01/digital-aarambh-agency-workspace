import type { ReactNode } from "react";

import { BrandMark } from "@/components/layout/brand-mark";

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-warm px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border bg-card p-5 shadow-card sm:p-8">
        <div className="mb-6 flex justify-center">
          <BrandMark />
        </div>
        <h1 className="text-center font-display text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-sm text-muted-foreground">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
