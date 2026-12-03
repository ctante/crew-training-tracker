"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetUserPasswordAction } from "@/app/actions";
import { UserForm } from "@/components/user-form";
import { Disclosure } from "@/components/disclosure";
import { fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { formatDateTimeEt } from "@/lib/format";
import { offersPasswordReset, type RoleDefaultMap, type UserRole } from "@/lib/permissions";
import type { UserRecord } from "@/lib/users";

const ROLE_TITLE: Record<UserRole, string> = {
  USER: "User",
  MANAGER: "Manager",
  SUPERVISOR: "Supervisor",
  ADMIN: "Admin",
};

export function UserList({
  users,
  stores,
  roles,
  canGrant,
  defaults,
  editId: _editId,
}: {
  users: UserRecord[];
  stores: { id: string; number: string }[];
  roles: UserRole[];
  canGrant: boolean;
  defaults: RoleDefaultMap;
  editId?: string;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <div className="mt-4">
      {users.length > 0 ? (
        <div className="mb-4 flex flex-wrap gap-2 print:hidden">
          <button className={ghostButton} type="button" onClick={() => setOpen(Object.fromEntries(users.map((user) => [user.id, true])))}>
            Expand All
          </button>
          <button className={ghostButton} type="button" onClick={() => setOpen(Object.fromEntries(users.map((user) => [user.id, false])))}>
            Collapse All
          </button>
        </div>
      ) : null}
      <div className="space-y-3">
        {users.map((user) => {
          const expanded = open[user.id] === true;
          return (
            <section key={user.id} className="rounded-3xl border border-line bg-card">
              <button
                type="button"
                className="flex w-full items-start px-4 py-3 text-left"
                aria-expanded={expanded}
                onClick={() => setOpen((current) => ({ ...current, [user.id]: !expanded }))}
              >
                <Disclosure open={expanded} className="min-w-0 flex-1">
                  <span>
                    <span className="font-semibold">{user.name}</span>
                    <span className="ml-2 text-sm text-ink/60">
                      {user.login} · {ROLE_TITLE[user.role]} · {user.storeNumbers.length ? user.storeNumbers.join(", ") : "All restaurants"}
                    </span>
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${user.active ? "bg-moss/15 text-moss" : "bg-sun text-sun-deep"}`}>
                      {user.active ? "Active" : "Inactive"}
                    </span>
                    {Object.keys(user.overrides).length > 0 ? (
                      <span className="ml-2 rounded-full bg-sun px-2 py-0.5 text-xs font-bold text-sun-deep">Override</span>
                    ) : null}
                    <span className="mt-1 block text-sm text-ink/60">
                      Last sign-in: {user.lastSignedInAt ? formatDateTimeEt(user.lastSignedInAt) : "Never"}
                    </span>
                  </span>
                </Disclosure>
              </button>
              {expanded ? (
                <div className="px-4 pb-4">
                  <UserForm
                    stores={stores}
                    roles={roles.includes(user.role) ? roles : [user.role, ...roles]}
                    user={user}
                    canGrant={canGrant}
                    defaults={defaults}
                  />
                  {offersPasswordReset(user.role) && roles.includes(user.role) ? <ResetPassword userId={user.id} /> : null}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ResetPassword({ userId }: { userId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="mt-4 border-t border-line pt-4">
      <button className={ghostButton} type="button" onClick={() => setOpen((value) => !value)}>
        <Disclosure open={open}>Reset Password</Disclosure>
      </button>
      {open ? (
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setError("");
            startTransition(async () => {
              const result = await resetUserPasswordAction({
                userId,
                password: String(form.get("password") || ""),
                confirm: String(form.get("confirm") || ""),
              });
              if (result && "error" in result && result.error) setError(result.error);
              else {
                setOpen(false);
                router.refresh();
              }
            });
          }}
        >
          <label className="text-sm font-semibold">
            New Password
            <input className={`${fieldClass} mt-1`} type="password" name="password" autoComplete="new-password" required />
          </label>
          <label className="text-sm font-semibold">
            Type It Again
            <input className={`${fieldClass} mt-1`} type="password" name="confirm" autoComplete="new-password" required />
          </label>
          {error ? <p className="text-sm text-brick-dark sm:col-span-2">{error}</p> : null}
          <div>
            <button className={primaryButton} type="submit" disabled={pending}>
              {pending ? "Saving" : "Save Password"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
