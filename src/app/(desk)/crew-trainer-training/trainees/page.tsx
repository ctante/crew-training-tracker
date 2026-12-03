import { ComingSoon } from "@/components/coming-soon";
import { requirePermission } from "@/lib/access";

export const metadata = { title: "Coming Soon" };

export default async function Page() {
  await requirePermission("view_crew_trainer_training");
  return <ComingSoon group="Crew Trainer Training" page="Trainees" />;
}
