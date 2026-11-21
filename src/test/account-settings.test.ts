import { describe, expect, it } from "vitest";
import { validAccountName, validAccountPassword } from "@/lib/account-settings";

describe("account settings validation", () => {
  it("rejects empty, short, or oversized names", () => {
    expect(validAccountName(" ")).toBe(false);
    expect(validAccountName("A")).toBe(false);
    expect(validAccountName("Aarambh Member")).toBe(true);
    expect(validAccountName("A".repeat(81))).toBe(false);
  });
  it("requires strong minimum length for a new password", () => {
    expect(validAccountPassword("shortpass")).toBe(false);
    expect(validAccountPassword("a sufficiently long passphrase")).toBe(true);
  });
});
