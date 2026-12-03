import { requirePermission } from "@/lib/access";

export default async function ManagerTrainingLayout({ children }: { children: React.ReactNode }) {
  await requirePermission("view_manager_training");
  return children;
}
