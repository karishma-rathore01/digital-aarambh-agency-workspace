import { describe, expect, it } from "vitest";
import { dailyPlanSchema, memberClassificationSchema, leaveRequestSchema } from "@/lib/workspace-mvp";

describe("daily-work input safety", () => {
  it("requires at least one valid task", () => {
    expect(dailyPlanSchema.safeParse({tasks:[]}).success).toBe(false);
    expect(dailyPlanSchema.safeParse({tasks:["Edit client reel"]}).success).toBe(true);
    expect(dailyPlanSchema.safeParse({tasks:Array(21).fill("Task")}).success).toBe(false);
  });
  it("restricts team job classifications", () => {
    const member_id="63844769-680e-446a-b73a-71ef36bba70e";
    expect(memberClassificationSchema.safeParse({member_id,seniority:"intern",department:"video_editor"}).success).toBe(true);
    expect(memberClassificationSchema.safeParse({member_id,seniority:"founder",department:"video_editor"}).success).toBe(false);
  });
  it("rejects reversed or overlong leave periods", () => {
    expect(leaveRequestSchema.safeParse({start_date:"2026-12-08",end_date:"2026-12-07",reason:"Family event"}).success).toBe(false);
    expect(leaveRequestSchema.safeParse({start_date:"2026-12-08",end_date:"2027-02-01",reason:"Family event"}).success).toBe(false);
    expect(leaveRequestSchema.safeParse({start_date:"2026-12-08",end_date:"2026-12-10",reason:"Family event"}).success).toBe(true);
  });
});
