import { redirect } from "next/navigation";
import { BulkSignOff } from "@/components/bulk-sign-off";
import { PageHeader } from "@/components/ui";
import { access, allows } from "@/lib/access";
import { listSignOffModules, listStoreChoices } from "@/lib/data";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bulk Sign-Off" };

export default async function BulkSignOffPage() {
  const who = await access();
  if (!allows(who, "sign_off")) redirect("/trainees");
  const [stores, modules] = await Promise.all([listStoreChoices(), listSignOffModules()]);
  return (
    <div>
      <PageHeader
        kicker="Training"
        title="Bulk Sign-Off"
        description="Sign off people who were already trained. Choose one store or All Stores, then filter by name or position. Finished sign-offs are left as they are."
      />
      <BulkSignOff stores={stores} modules={modules} />
    </div>
  );
}
