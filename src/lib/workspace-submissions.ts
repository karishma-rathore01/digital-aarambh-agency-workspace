import { z } from "zod";

export const submissionCategories = {
  work_update: "Work update",
  client: "Client",
  sales: "Sales",
  shoot: "Shoot",
  meeting: "Meeting",
  other: "Other",
} as const;

export const submissionSchema = z.object({
  category: z.enum(["work_update", "client", "sales", "shoot", "other"]),
  title: z.string().trim().min(1, "Enter a title.").max(160),
  details: z.string().trim().min(1, "Enter the submission details.").max(4000),
});

export const submissionPageSize = 20;
export const inboxSchema = z.object({
  page: z.number().int().min(0).max(10000),
  filter: z.enum(["pending", "reviewed", "all"]),
});
export const reviewSchema = z.object({ id: z.string().uuid() });

export type SubmissionInput = z.infer<typeof submissionSchema>;
export type InboxInput = z.infer<typeof inboxSchema>;
export type Submission = Omit<SubmissionInput, "category"> & {
  category: keyof typeof submissionCategories;
  id: string;
  member_id: string | null;
  created_at: string;
  reviewed_at: string | null;
  memberName: string;
};
