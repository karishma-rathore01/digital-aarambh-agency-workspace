import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-brand font-display text-sm font-semibold text-primary-foreground shadow-elevated",
        className,
      )}
      aria-hidden="true"
    >
      DA
    </div>
  );
}
