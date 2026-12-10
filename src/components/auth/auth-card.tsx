import type { ReactNode } from "react";
import { ShieldCheck, Layers3, ArrowUpRight } from "lucide-react";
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
      <div className="workspace-hero m-3 hidden flex-col justify-between rounded-2xl p-12 lg:flex">
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark className="size-11" />
          <div>
            <p className="font-semibold">Digital Aarambh</p>
            <p className="text-xs opacity-75">Agency workspace</p>
          </div>
        </div>
        <div className="relative z-10 max-w-lg">
          <Layers3 className="mb-7 size-10 opacity-75" />
          <p className="eyebrow opacity-75">The agency operating system</p>
          <h2 className="mt-4 text-5xl font-semibold leading-tight xl:text-6xl">
            Great work starts with clarity.
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-relaxed opacity-80">
            One private space for people, clients, creative production and every deadline that
            matters.
          </p>
        </div>
        <div className="relative z-10 flex items-center justify-between border-t border-current/20 pt-5 text-xs opacity-80">
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4" /> Invitation-only access
          </span>
          <ArrowUpRight className="size-4" />
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <BrandMark />
            <span className="text-sm font-semibold">Digital Aarambh</span>
          </div>
          <div>
            <p className="eyebrow text-primary">Secure workspace</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && (
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <div className="workspace-panel">{children}</div>
          <p className="text-center text-xs text-muted-foreground">
            Digital Aarambh · Internal operations
          </p>
        </div>
      </div>
    </main>
  );
}
