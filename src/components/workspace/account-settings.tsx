import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { accountPasswordMinimum, validAccountName, validAccountPassword } from "@/lib/account-settings";

const ACCOUNT_KEY = ["my-account-profile"] as const;

async function loadAccount() {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Please sign in again to view your account.");
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", auth.user.id)
    .single();
  if (error) throw new Error("Could not load your profile. Please try again.");
  return { email: auth.user.email ?? "", fullName: data.full_name ?? "", userId: auth.user.id };
}

export function useAccountProfile() {
  return useQuery({ queryKey: ACCOUNT_KEY, queryFn: loadAccount, staleTime: 30_000, retry: 1 });
}

export function AccountSettings({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const account = useAccountProfile();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const displayName = name || account.data?.fullName || "";

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setNameError(null);
    const trimmed = displayName.trim().replace(/\s+/g, " ");
    if (!validAccountName(trimmed)) {
      setNameError("Enter a name between 2 and 80 characters.");
      return;
    }
    setNameBusy(true);
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user || auth.user.id !== account.data?.userId) {
        throw new Error("Your session changed. Please sign in again.");
      }
      const { data, error } = await supabase
        .from("profiles")
        .update({ full_name: trimmed })
        .eq("id", auth.user.id)
        .select("id")
        .single();
      if (error || !data) throw new Error("Could not save your name. Please try again.");
      await client.invalidateQueries({ queryKey: ACCOUNT_KEY });
      setName("");
      toast.success("Your display name has been updated.");
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "Could not update name.");
    } finally {
      setNameBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (!validAccountPassword(newPassword)) {
      setPasswordError("Use at least 12 characters for your new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("The passwords do not match.");
      return;
    }
    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      // Revoke the current sign-in so the member/Founder must authenticate with the new password.
      await supabase.auth.signOut();
      client.clear();
      onOpenChange(false);
      toast.success("Password changed. Sign in with your new password.");
      await navigate({ to: "/auth", search: { redirect: "/" }, replace: true });
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "Could not change password.");
    } finally {
      setPasswordBusy(false);
    }
  }

  function close(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setName("");
      setNewPassword("");
      setConfirmPassword("");
      setNameError(null);
      setPasswordError(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Account Settings</DialogTitle>
          <DialogDescription>Manage the name shown in your workspace and your sign-in password.</DialogDescription>
        </DialogHeader>
        {account.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading account…</p>
        ) : account.isError ? (
          <p role="alert" className="text-sm text-destructive">{account.error.message}</p>
        ) : (
          <div className="space-y-6">
            <form onSubmit={saveName} className="space-y-3">
              <h3 className="font-semibold">Profile</h3>
              <div className="space-y-1.5">
                <Label htmlFor="account-email">Email (managed by your administrator)</Label>
                <Input id="account-email" type="email" readOnly value={account.data?.email ?? ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-name">Your display name</Label>
                <Input id="account-name" autoComplete="name" maxLength={80} value={displayName} onChange={(e) => setName(e.target.value)} required />
              </div>
              {nameError && <p role="alert" className="text-sm text-destructive">{nameError}</p>}
              <Button type="submit" disabled={nameBusy}>{nameBusy ? "Saving…" : "Save name"}</Button>
            </form>
            <div className="border-t pt-5">
              <form onSubmit={changePassword} className="space-y-3">
                <h3 className="font-semibold">Change password</h3>
                <p className="text-xs text-muted-foreground">At least 12 characters. After changing your password, you'll sign in again. Founder PIN stays unchanged.</p>
                <div className="space-y-1.5">
                  <Label htmlFor="account-new-password">New password</Label>
                  <Input id="account-new-password" type="password" autoComplete="new-password" minLength={accountPasswordMinimum} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-confirm-password">Confirm new password</Label>
                  <Input id="account-confirm-password" type="password" autoComplete="new-password" minLength={accountPasswordMinimum} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </div>
                {passwordError && <p role="alert" className="text-sm text-destructive">{passwordError}</p>}
                <Button type="submit" disabled={passwordBusy}>{passwordBusy ? "Updating…" : "Change password"}</Button>
              </form>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
