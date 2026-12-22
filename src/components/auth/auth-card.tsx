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
    <main className="grid min-h-svh bg-background lg:grid-cols-[1fr_1fr]">
      <div className="workspace-hero auth-hero m-3 hidden flex-col gap-20 rounded-2xl p-12 lg:flex">
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark className="size-11" />
          <div>
            <p className="font-semibold">Digital Aarambh</p>
            <p className="text-xs opacity-75">Agency workspace</p>
          </div>
        </div>
        <div className="relative z-10 max-w-lg">
          <h2 className="text-5xl font-semibold leading-[1.05] xl:text-6xl">
            Every good day has a good beginning.
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-relaxed opacity-80">
            Attendance, clients, shoots and deadlines for the Digital Aarambh team.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <BrandMark />
            <span className="text-sm font-semibold">Digital Aarambh</span>
          </div>
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
            {subtitle && (
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <div className="workspace-panel">{children}</div>
        </div>
      </div>
    </main>
  );
}
