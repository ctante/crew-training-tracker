import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/access";

export const metadata = { title: "Coming Soon" };

export default async function Page() {
  await requirePermission("view_manager_training");
  return <ComingSoon group="Manager Training" page="Schedule" />;
}
