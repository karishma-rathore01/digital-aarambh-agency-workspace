import { format } from "date-fns";
import { CalendarDays, LogOut } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader({ title }: { title?: string }) {
  // Rendered after hydration so server and browser time zones can't mismatch.
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(format(new Date(), "EEEE, d MMMM yyyy")), []);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6">
      <SidebarTrigger className="-ml-1 text-foreground hover:bg-secondary" />
      <Separator orientation="vertical" className="h-5" />
      <span className="truncate font-display text-base font-semibold">{title}</span>

      <div className="ml-auto hidden items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-soft sm:flex">
        <CalendarDays className="size-3.5 text-primary" />
        <span className="min-w-32">{today}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={signOut} className="ml-auto sm:ml-0">
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </header>
  );
}
