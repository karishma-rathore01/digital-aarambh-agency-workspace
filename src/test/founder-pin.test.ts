import { describe, expect, it } from "vitest";

import { hashPin, isValidPin, verifyPinHash } from "@/lib/pin-crypto";

const PEPPER = "test-pepper-0123456789abcdefghijklmnopqrstuvwxyz";

describe("Founder PIN rules", () => {
  it("accepts only exactly 4 digits", () => {
    expect(isValidPin("0427")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("12345")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
    expect(isValidPin(1234)).toBe(false);
  });

  it("stores a salted hash, never the PIN itself", async () => {
    const a = await hashPin("0427", PEPPER);
    const b = await hashPin("0427", PEPPER);
    expect(a).not.toContain("0427");
    expect(a).not.toBe(b);
  });

  it("verifies the right PIN and rejects a wrong one", async () => {
    const stored = await hashPin("0427", PEPPER);
    expect(await verifyPinHash("0427", stored, PEPPER)).toBe(true);
    expect(await verifyPinHash("0428", stored, PEPPER)).toBe(false);
  });

  it("needs the server secret to verify", async () => {
    const stored = await hashPin("0427", PEPPER);
    expect(await verifyPinHash("0427", stored, `${PEPPER}-other`)).toBe(false);
  });

  it("refuses to hash without a strong server secret", async () => {
    await expect(hashPin("0427", "short")).rejects.toThrow();
  });
});
