import { redirect } from "next/navigation";
import { access, canOpenAdmin, canViewEmployeeRoster } from "@/lib/access";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const who = await access();
  if (!canOpenAdmin(who) && !canViewEmployeeRoster(who)) redirect("/");
  return children;
}
