import { fireEvent, screen } from "@testing-library/react";

/** Opens a record's Edit menu the way a keyboard user does. */
export async function openEdit(name: string) {
  fireEvent.keyDown(await screen.findByRole("button", { name: `Edit ${name}` }), { key: "Enter" });
  return screen.findByRole("menu");
}
export async function choose(name: string, action: string) {
  await openEdit(name);
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
}
