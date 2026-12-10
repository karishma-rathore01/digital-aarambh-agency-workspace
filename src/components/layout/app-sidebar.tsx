import { moduleMeta } from "@/components/workspace/module-meta";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";
import { isShared, modules } from "@/lib/workspace-mvp";
import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Settings, Sparkles, X } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./brand-mark";

const mainNav = [{ title: "Overview", url: "/", icon: LayoutDashboard }] as const;

export function AppSidebar({ onOpenAccount }: { onOpenAccount: () => void }) {
  const role = useWorkspaceRole();
  const { setOpenMobile, isMobile } = useSidebar();
  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <Sidebar collapsible="icon" className="workspace-sidebar">
      <SidebarHeader className="flex-row items-center justify-between gap-2 px-3 py-4 group-data-[collapsible=icon]:px-2">
        <Link to="/" onClick={closeMobile} className="flex items-center gap-3 overflow-hidden">
          <BrandMark />
          <div className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-display text-base font-semibold text-sidebar-foreground">
              Digital Aarambh
            </span>
            <span className="truncate text-xs text-sidebar-muted">Agency Workspace</span>
          </div>
        </Link>
        {isMobile && (
          <Button
            variant="ghost"
            aria-label="Close navigation"
            className="size-11 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent"
            onClick={closeMobile}
          >
            <X />
          </Button>
        )}
      </SidebarHeader>

      <SidebarContent className="px-1">
        <SidebarGroup>
          <SidebarGroupLabel className="eyebrow text-sidebar-muted">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNav.map((item) => {
                const active = pathname === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.title}
                      className="h-11 lg:h-10 data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"
                    >
                      <Link
                        to={item.url}
                        onClick={closeMobile}
                        aria-current={active ? "page" : undefined}
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {[
          { title: "Client operations", items: ["clients", "pipeline", "calendar", "shoots"] },
          { title: "Team & delivery", items: ["tasks", "attendance", "team-work", "team"] },
        ].map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel className="eyebrow text-sidebar-muted">
              {group.title}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {modules
                  .filter(
                    (module) =>
                      group.items.includes(module) && (role === "founder" || isShared(module)),
                  )
                  .map((module) => {
                    const { label, icon: Icon } = moduleMeta[module];
                    const active = pathname === `/ops/${module}`;
                    return (
                      <SidebarMenuItem key={module}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={label}
                          className="h-11 lg:h-10"
                        >
                          <Link
                            to="/ops/$module"
                            params={{ module }}
                            onClick={closeMobile}
                            aria-current={active ? "page" : undefined}
                          >
                            <Icon />
                            <span>{label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="px-3 pb-4 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:items-center">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Account Settings"
              onClick={() => {
                closeMobile();
                onOpenAccount();
              }}
              className="h-11 lg:h-10"
            >
              <Settings />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-2 text-xs text-sidebar-muted">
          <Sparkles className="size-4 shrink-0 text-sidebar-primary" />
          <span className="truncate group-data-[collapsible=icon]:hidden">Private workspace</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
