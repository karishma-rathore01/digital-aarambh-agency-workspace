import {
  Building2,
  CalendarDays,
  ClipboardList,
  KanbanSquare,
  UsersRound,
  Video,
  CalendarClock,
  ClipboardCheck,
  ChartNoAxesColumn,
} from "lucide-react";
import type { Module } from "@/lib/workspace-mvp";

export const moduleMeta = {
  clients: {
    label: "Clients",
    description: "Manage active accounts and keep their contact details in one place.",
    icon: Building2,
  },
  pipeline: {
    label: "Sales",
    description: "Track leads, proposals and your next follow-up.",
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
  shoots: {
    label: "Shoots",
    description: "Plan production dates, locations and shoot requirements.",
    icon: Video,
  },
  meetings: {
    label: "Meetings",
    description: "Schedule meetings and keep notes with each booking.",
    icon: CalendarClock,
  },
  attendance: {
    label: "Attendance",
    description: "Review attendance records by month.",
    icon: ClipboardCheck,
  },
  "team-work": {
    label: "Team Work Dashboard",
    description: "See each team member’s work and upcoming commitments.",
    icon: ChartNoAxesColumn,
  },
} satisfies Record<Module, { label: string; description: string; icon: typeof Building2 }>;
