import { describe, expect, it } from "vitest";
import { festivalsForMonth } from "@/lib/workspace-festivals";

describe("workspace festive dates", () => {
  it("shows year-specific dates without carrying the prior year's festival forward", () => {
    expect(festivalsForMonth("2026-11")).toContainEqual(
      expect.objectContaining({ date: "2026-11-08", name: "Diwali" }),
    );
    expect(festivalsForMonth("2027-10")).toContainEqual(
      expect.objectContaining({ date: "2027-10-29", name: "Diwali" }),
    );
    expect(festivalsForMonth("2028-10").find((item) => item.name === "Diwali")).toBeUndefined();
  });

  it("keeps multiple events on the same day and regional labels", () => {
    expect(festivalsForMonth("2026-09").filter((item) => item.date === "2026-09-14")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Ganesh Chaturthi", region: "India" }),
        expect.objectContaining({ name: "Hartalika Teej", region: "Chhattisgarh" }),
      ]),
    );
  });

  it("marks moon-sighting dates as tentative and continues fixed dates", () => {
    expect(festivalsForMonth("2027-03").find((item) => item.name === "Eid al-Fitr")?.note).toMatch(
      /tentative/i,
    );
    expect(festivalsForMonth("2028-11")).toContainEqual(
      expect.objectContaining({ date: "2028-11-01", name: "Chhattisgarh Foundation Day" }),
    );
    expect(festivalsForMonth("2027-13")).toEqual([]);
  });
});
