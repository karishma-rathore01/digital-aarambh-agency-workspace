import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Sparkles } from "lucide-react";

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
} from "@/components/ui/sidebar";
import { BrandMark } from "./brand-mark";

const mainNav = [{ title: "Overview", url: "/", icon: LayoutDashboard }] as const;

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4 group-data-[collapsible=icon]:px-2">
        <Link to="/" className="flex items-center gap-3 overflow-hidden">
          <BrandMark />
          <div className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-display text-base font-semibold text-sidebar-foreground">
              Digital Aarambh
            </span>
            <span className="truncate text-xs text-sidebar-muted">Agency Workspace</span>
          </div>
        </Link>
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
                      className="h-9 data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"
                    >
                      <Link to={item.url}>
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

        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel className="eyebrow text-sidebar-muted">Modules</SidebarGroupLabel>
          <SidebarGroupContent>
            <p className="rounded-md border border-dashed border-sidebar-border px-3 py-3 text-xs leading-relaxed text-sidebar-muted">
              Modules will appear here as they're added.
            </p>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="px-3 pb-4 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:items-center">
        <div className="flex items-center gap-2 text-xs text-sidebar-muted">
          <Sparkles className="size-4 shrink-0 text-sidebar-primary" />
          <span className="truncate group-data-[collapsible=icon]:hidden">Internal workspace</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
