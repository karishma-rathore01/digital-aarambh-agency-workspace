import { z } from "zod";

export const modules = ["clients", "pipeline", "team", "tasks", "calendar"] as const;
export const moduleSchema = z.enum(modules);
export type Module = z.infer<typeof moduleSchema>;

export const stages = ["new", "contacted", "proposal", "won", "lost"] as const;
export const taskStatuses = ["todo", "in_progress", "done"] as const;
export const contentStatuses = ["planned", "in_review", "approved", "published"] as const;
export const clientStatuses = ["active", "paused", "archived"] as const;
export const categories = [
  "Restaurant",
  "Clinic",
  "Jewellery",
  "Resort",
  "Retail",
  "Real Estate",
  "Interior Design",
  "Other",
] as const;
export const channels = ["instagram", "facebook", "linkedin", "youtube", "other"] as const;
const date = z.string().date();
const id = z.string().uuid();
const title = z.string().trim().min(1, "A name is required.").max(160);
const optionalText = z.string().trim().max(250).optional();
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Use an https:// or http:// link.")
  .optional();

export const createSchema = z.discriminatedUnion("module", [
  z.object({
    module: z.literal("clients"),
    business_name: title,
    category: z.enum(categories),
    contact_name: optionalText,
    phone: optionalText,
    email: z.string().trim().max(254).email().optional(),
    location: optionalText,
    instagram_url: optionalUrl,
    website_url: optionalUrl,
    joined_on: date.optional(),
  }),
  z.object({
    module: z.literal("pipeline"),
    title,
    contact: optionalText,
    follow_up: date.optional(),
  }),
  z.object({ module: z.literal("team"), email: z.string().trim().max(254).email() }),
  z.object({
    module: z.literal("tasks"),
    title,
    client_id: id.optional(),
    assignee_id: id.optional(),
    due_on: date.optional(),
  }),
  z.object({
    module: z.literal("calendar"),
    title,
    client_id: id,
    assignee_id: id.optional(),
    scheduled_on: date,
    channel: z.enum(channels),
  }),
]);

export const updateSchema = z.discriminatedUnion("module", [
  z.object({ module: z.literal("clients"), id, status: z.enum(clientStatuses) }),
  z.object({ module: z.literal("pipeline"), id, status: z.enum(stages) }),
  z.object({ module: z.literal("tasks"), id, status: z.enum(taskStatuses) }),
  z.object({ module: z.literal("calendar"), id, status: z.enum(contentStatuses) }),
]);

export const listSchema = z.object({
  module: moduleSchema,
  month: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
    .optional(),
});
export type CreateItem = z.infer<typeof createSchema>;
export type UpdateItem = z.infer<typeof updateSchema>;

export type Item = {
  id: string;
  title: string;
  detail?: string | null;
  status?: string;
  date?: string | null;
  client_id?: string | null;
  assignee_id?: string | null;
};
export type Choice = { id: string; name: string };
export type WorkspaceView = {
  role: "founder" | "member";
  items: Item[];
  clients: Choice[];
  people: Choice[];
};
export const isShared = (module: Module) => module === "tasks" || module === "calendar";
export function monthBounds(month: string) {
  const year = Number(month.slice(0, 4));
  const n = Number(month.slice(5, 7));
  return [
    `${month}-01`,
    `${n === 12 ? year + 1 : year}-${String(n === 12 ? 1 : n + 1).padStart(2, "0")}-01`,
  ] as const;
}

export function canUpdateStatus(role: "founder" | "member", input: UpdateItem) {
  return (
    role === "founder" ||
    input.module === "tasks" ||
    (input.module === "calendar" && (input.status === "planned" || input.status === "in_review"))
  );
}
