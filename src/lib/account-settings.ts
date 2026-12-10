/** Shared form validation; Supabase still authorizes each profile write using RLS. */
export function validAccountName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 80;
}

export const accountPasswordMinimum = 12;

export function validAccountPassword(value: string): boolean {
  return value.length >= accountPasswordMinimum;
}
