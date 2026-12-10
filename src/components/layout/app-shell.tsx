import { useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

import { AccountSettings } from "@/components/workspace/account-settings";
import { FounderPinGate } from "@/components/auth/founder-pin-gate";
import { Toaster } from "@/components/ui/sonner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [accountOpen, setAccountOpen] = useState(false);
  return (
    <FounderPinGate>
      <SidebarProvider>
        <div className="flex min-h-svh w-full min-w-0">
          <AppSidebar onOpenAccount={() => setAccountOpen(true)} />
          <SidebarInset className="min-w-0">
            <AppHeader onOpenAccount={() => setAccountOpen(true)} />
            <main key={pathname} className="workspace-page min-w-0 flex-1" id="workspace-main">
              {children}
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
      <AccountSettings open={accountOpen} onOpenChange={setAccountOpen} />
      <Toaster position="bottom-center" />
    </FounderPinGate>
  );
}
