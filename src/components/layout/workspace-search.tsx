import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, Search, Settings } from "lucide-react";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { moduleMeta } from "@/components/workspace/module-meta";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";
import { isShared, modules } from "@/lib/workspace-mvp";

export function WorkspaceSearch({ onOpenAccount }: { onOpenAccount: () => void }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const role = useWorkspaceRole();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open workspace search"
        className="workspace-search"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden lg:inline">Jump to anything…</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-[10px] lg:inline">
          Ctrl K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg p-3">
          <DialogTitle className="px-2 pt-2">Navigate workspace</DialogTitle>
          <DialogDescription className="px-2">
            Find a module or open your settings.
          </DialogDescription>
          <Command className="border">
            <CommandInput placeholder="Search modules…" />
            <CommandList>
              <CommandEmpty>No matching modules.</CommandEmpty>
              <CommandGroup heading="Workspace">
                <CommandItem
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/" });
                  }}
                >
                  <LayoutDashboard className="size-4" /> Overview
                </CommandItem>
                {modules
                  .filter((module) => role === "founder" || isShared(module))
                  .map((module) => {
                    const meta = moduleMeta[module];
                    return (
                      <CommandItem
                        key={module}
                        value={meta.label + " " + meta.description}
                        onSelect={() => {
                          setOpen(false);
                          void navigate({ to: "/ops/$module", params: { module } });
                        }}
                      >
                        <meta.icon className="size-4" />
                        {meta.label}
                      </CommandItem>
                    );
                  })}
                <CommandItem
                  onSelect={() => {
                    setOpen(false);
                    onOpenAccount();
                  }}
                >
                  <Settings className="size-4" /> Account settings
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
