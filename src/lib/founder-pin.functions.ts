import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isValidPin } from "./pin-crypto";

// Validators throw a generic message so the submitted PIN never appears in errors or logs.
function parsePin(input: unknown): { pin: string } {
  const pin = (input as { pin?: unknown } | null)?.pin;
  if (!isValidPin(pin)) throw new Error("PIN must be exactly 4 digits.");
  return { pin };
}

function parseNewPin(input: unknown): { pin: string; confirm: string } {
  const { pin } = parsePin(input);
  const confirm = (input as { confirm?: unknown }).confirm;
  if (typeof confirm !== "string" || confirm !== pin) throw new Error("The two PINs don't match.");
  return { pin, confirm };
}

export const getFounderPinStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadFounderPinStatus } = await import("./founder-pin.server");
    return loadFounderPinStatus(context);
  });

export const setFounderPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parseNewPin)
  .handler(async ({ context, data }) => {
    const { createFounderPin } = await import("./founder-pin.server");
    return createFounderPin(context, data.pin, data.confirm);
  });

export const verifyFounderPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parsePin)
  .handler(async ({ context, data }) => {
    const { checkFounderPin } = await import("./founder-pin.server");
    return checkFounderPin(context, data.pin);
  });

export const touchFounderPinSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { touchFounderPin } = await import("./founder-pin.server");
    return { active: await touchFounderPin(context) };
  });
