import { useRouterState } from "@tanstack/react-router";
import { moduleMeta } from "@/components/workspace/module-meta";
import { moduleSchema } from "@/lib/workspace-mvp";
import { WorkspaceSearch } from "./workspace-search";
import { CalendarDays, LogOut, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { useAccountProfile } from "@/components/workspace/account-settings";

import { TaskNotificationBell } from "@/components/workspace/daily-work-and-leave";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader({ onOpenAccount }: { onOpenAccount: () => void }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const module = moduleSchema.safeParse(path.split("/").at(-1));
  const title = module.success ? moduleMeta[module.data].label : "Overview";
  // Rendered after hydration so server and browser time zones can't mismatch.
  const [today, setToday] = useState<string | null>(null);
  useEffect(
    () =>
      setToday(
        new Intl.DateTimeFormat("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        }).format(new Date()),
      ),
    [],
  );
  const [darkMode, setDarkMode] = useState(false);
  useEffect(() => {
    const stored = window.localStorage.getItem("aarambh-workspace-theme");
    const dark =
      stored === "dark" ||
      (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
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
      <span className="min-w-0 truncate text-sm font-semibold">{title}</span>

      <div className="ml-auto flex items-center">
        <WorkspaceSearch onOpenAccount={onOpenAccount} />
      </div>
      <div className="hidden items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-soft sm:flex">
        <CalendarDays className="size-3.5 text-primary" />
        <span className="whitespace-nowrap">{today}</span>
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
        <span
          className="hidden max-w-32 truncate text-sm font-medium text-foreground md:block"
          title={profile.data.fullName}
        >
          {profile.data.fullName}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        aria-label="Sign out"
        onClick={signOut}
        className="h-11 min-w-11 shrink-0 sm:ml-0"
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </header>
  );
}
