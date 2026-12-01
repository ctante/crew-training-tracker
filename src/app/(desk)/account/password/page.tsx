import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/change-password-form";
import { PageHeader } from "@/components/ui";
import { access, canChangeOwnPassword } from "@/lib/access";

export const dynamic = "force-dynamic";

export const metadata = { title: "Change Password" };

export default async function ChangePasswordPage() {
  const who = await access();
  if (!canChangeOwnPassword(who)) redirect("/");
  return (
    <div>
      <PageHeader
        kicker="Account"
        title="Change Password"
        description="The new password replaces the one you use to sign in. It is not shown again."
      />
      <ChangePasswordForm />
    </div>
  );
}
