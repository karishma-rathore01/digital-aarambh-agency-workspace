import type { ReactNode } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type RecordAction = {
  label: string;
  icon?: LucideIcon;
  run: () => void;
  /** The option already in effect, such as the current status. */
  current?: boolean;
  danger?: boolean;
  disabled?: boolean;
};
export type RecordActionGroup = { title?: string; actions: (RecordAction | false | null | undefined)[] };

/**
 * The one way to act on a record anywhere in the workspace: a single Edit button.
 * Clicking a record's name opens its details; everything that changes it lives here.
 */
export function RecordMenu({
  name,
  groups,
  busy = false,
  highlight = false,
  error,
}: {
  name: string;
  groups: (RecordActionGroup | false | null | undefined)[];
  busy?: boolean;
  /** Something here is waiting for a decision. */
  highlight?: boolean;
  error?: ReactNode;
}) {
  const shown = groups
    .filter((group): group is RecordActionGroup => Boolean(group))
    .map((group) => ({
      ...group,
      actions: group.actions.filter((action): action is RecordAction => Boolean(action)),
    }))
    .filter((group) => group.actions.length > 0);
  if (!shown.length) return null;
  return (
    <div className="min-w-0">
      {/* Not modal, so an action can open a dialog without the page staying locked. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant={highlight ? "default" : "outline"}
            className="min-h-10"
            aria-label={`Edit ${name}`}
            disabled={busy}
          >
            {busy ? "Saving…" : "Edit"} <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionPadding={8}
          className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-52 max-w-72 overflow-y-auto"
        >
          {shown.map((group, index) => (
            <div key={group.title ?? index} role="group" aria-label={group.title}>
              {index > 0 && <DropdownMenuSeparator />}
              {group.title && (
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                  {group.title}
                </DropdownMenuLabel>
              )}
              {group.actions.map((action) => (
                <DropdownMenuItem
                  key={action.label}
                  disabled={Boolean(action.disabled || action.current)}
                  className={`min-h-10 gap-2 ${action.danger ? "text-destructive focus:text-destructive" : ""} ${action.current ? "font-semibold data-[disabled]:opacity-100" : ""}`}
                  onSelect={action.run}
                >
                  {action.current ? (
                    <Check aria-hidden="true" className="size-4 text-primary" />
                  ) : action.icon ? (
                    <action.icon aria-hidden="true" className="size-4" />
                  ) : (
                    <span aria-hidden="true" className="size-4" />
                  )}
                  <span className="min-w-0 break-words">{action.label}</span>
                  {action.current && <span className="sr-only">(current)</span>}
                </DropdownMenuItem>
              ))}
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="mt-1 max-w-56 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
