import { requirePermission } from "@/lib/access";

export default async function CrewTrainerTrainingLayout({ children }: { children: React.ReactNode }) {
  await requirePermission("view_crew_trainer_training");
  return children;
}
