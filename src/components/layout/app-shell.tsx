import type { ReactNode } from "react";

import { FounderPinGate } from "@/components/auth/founder-pin-gate";
import { Toaster } from "@/components/ui/sonner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <FounderPinGate>
      <SidebarProvider>
        <div className="flex min-h-svh w-full min-w-0">
          <AppSidebar />
          <SidebarInset className="min-w-0">
            <AppHeader title="Workspace" />
            <div className="min-w-0 flex-1">{children}</div>
          </SidebarInset>
        </div>
      </SidebarProvider>
      <Toaster position="bottom-center" />
    </FounderPinGate>
  );
}
