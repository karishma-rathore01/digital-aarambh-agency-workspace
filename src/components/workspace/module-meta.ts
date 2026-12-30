import {
  Building2,
  CalendarDays,
  ClipboardList,
  KanbanSquare,
  UsersRound,
  Video,
  ClipboardCheck,
  ChartNoAxesColumn,
} from "lucide-react";
import type { Module } from "@/lib/workspace-mvp";

export const moduleMeta = {
  clients: {
    label: "Clients",
    description: "See client graphics, shoots and shared notes.",
    icon: Building2,
  },
  pipeline: {
    label: "Sales",
    description: "Daily call register, team follow-ups and priority clients.",
    icon: KanbanSquare,
  },
  team: {
    label: "Team access",
    description: "See workspace roles and enable access for existing team accounts.",
    icon: UsersRound,
  },
  tasks: {
    label: "Tasks",
    description: "Assign work with detailed briefs, team ownership and posting dates.",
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
  attendance: {
    label: "Attendance",
    description: "Daily attendance, leave and monthly working hours.",
    icon: ClipboardCheck,
  },
  "team-work": {
    label: "Team analytics",
    description: "See pending assignments and weekly completions by member.",
    icon: ChartNoAxesColumn,
  },
} satisfies Record<Module, { label: string; description: string; icon: typeof Building2 }>;
