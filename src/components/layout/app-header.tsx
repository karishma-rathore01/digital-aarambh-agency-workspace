import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader({ title }: { title?: string }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6">
      <SidebarTrigger className="-ml-1 text-foreground hover:bg-secondary" />
      <Separator orientation="vertical" className="h-5" />
      <span className="truncate font-display text-base font-semibold">{title}</span>

      <div className="ml-auto flex items-center gap-3">
        <div className="relative hidden sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search workspace"
            aria-label="Search workspace"
            className="h-9 w-56 rounded-full border-input bg-card pl-9 shadow-soft lg:w-72"
          />
        </div>
      </div>
    </header>
  );
}
