import { Building2, CalendarDays, ClipboardList, KanbanSquare, UsersRound } from "lucide-react";
import type { Module } from "@/lib/workspace-mvp";

export const moduleMeta = {
  clients: {
    label: "Clients",
    description: "Manage active accounts and keep their contact details in one place.",
    icon: Building2,
  },
  pipeline: {
    label: "Lead pipeline",
    description: "Track outreach, proposals and your next follow-up.",
    icon: KanbanSquare,
  },
  team: {
    label: "Team access",
    description: "See workspace roles and enable access for existing team accounts.",
    icon: UsersRound,
  },
  tasks: {
    label: "Tasks",
    description: "Assign work, set a due date and track progress.",
    icon: ClipboardList,
  },
  calendar: {
    label: "Content calendar",
    description: "Plan client content across channels and track approvals.",
    icon: CalendarDays,
  },
} satisfies Record<Module, { label: string; description: string; icon: typeof Building2 }>;
