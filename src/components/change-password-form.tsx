"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/app/actions";
import { fieldClass, primaryButton } from "@/components/ui";

export function ChangePasswordForm() {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="mt-5 grid max-w-md gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        setError("");
        setSaved(false);
        startTransition(async () => {
          const result = await changePasswordAction({
            current: String(data.get("current") || ""),
            password: String(data.get("password") || ""),
            confirm: String(data.get("confirm") || ""),
          });
          if (result && "error" in result && result.error) setError(result.error);
          else {
            setSaved(true);
            form.reset();
          }
        });
      }}
    >
      <label className="text-sm font-semibold">
        Current Password
        <input className={`${fieldClass} mt-1`} type="password" name="current" autoComplete="current-password" required />
      </label>
      <label className="text-sm font-semibold">
        New Password
        <input className={`${fieldClass} mt-1`} type="password" name="password" autoComplete="new-password" required />
      </label>
      <label className="text-sm font-semibold">
        Type It Again
        <input className={`${fieldClass} mt-1`} type="password" name="confirm" autoComplete="new-password" required />
      </label>
      {error ? <p className="text-sm text-brick-dark">{error}</p> : null}
      {saved ? <p className="text-sm text-moss">Password saved.</p> : null}
      <div>
        <button className={primaryButton} type="submit" disabled={pending}>
          {pending ? "Saving" : "Save Password"}
        </button>
      </div>
    </form>
  );
}
