import { format } from "date-fns";
import { CalendarDays, LogOut, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { useAccountProfile } from "@/components/workspace/account-settings";

import { TaskNotificationBell } from "@/components/workspace/daily-work-and-leave";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader({ title }: { title?: string }) {
  // Rendered after hydration so server and browser time zones can't mismatch.
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(format(new Date(), "EEEE, d MMMM yyyy")), []);
  const [darkMode, setDarkMode] = useState(false);
  useEffect(() => {
    const stored = window.localStorage.getItem("aarambh-workspace-theme");
    const dark = stored === "dark" || (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    setDarkMode(dark);
  }, []);
  const toggleTheme = () => {
    const next = !darkMode;
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("aarambh-workspace-theme", next ? "dark" : "light");
    setDarkMode(next);
  };
  const signOut = useSignOut();
  const profile = useAccountProfile();

  return (
    <header className="sticky top-0 z-20 flex min-h-14 shrink-0 items-center gap-2 sm:min-h-16 sm:gap-3 border-b bg-background/85 px-4 backdrop-blur-md md:px-6">
      <SidebarTrigger
        className="-ml-2 size-11 shrink-0 text-foreground hover:bg-secondary"
        aria-label="Toggle navigation"
      />
      <Separator orientation="vertical" className="h-5" />
      <span className="truncate font-display text-base font-semibold">{title}</span>

      <div className="ml-auto hidden items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-soft sm:flex">
        <CalendarDays className="size-3.5 text-primary" />
        <span className="min-w-32">{today}</span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 shrink-0"
        aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
        title={darkMode ? "Light mode" : "Dark mode"}
        onClick={toggleTheme}
      >
        {darkMode ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>
      <TaskNotificationBell />
      {profile.data?.fullName && (
        <span className="hidden max-w-32 truncate text-sm font-medium text-foreground md:block" title={profile.data.fullName}>
          {profile.data.fullName}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        aria-label="Sign out"
        onClick={signOut}
        className="ml-auto h-11 min-w-11 shrink-0 sm:ml-0"
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </header>
  );
}
