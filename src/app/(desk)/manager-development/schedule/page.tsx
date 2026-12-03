import { redirect } from "next/navigation";
import { access } from "@/lib/access";
import { scheduleShowsDevelopment } from "@/lib/schedule";
import { ScheduleScreen } from "../../schedule/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manager Development Schedule" };

export default async function ManagerDevelopmentSchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!scheduleShowsDevelopment(await access())) redirect("/");
  return <ScheduleScreen searchParams={searchParams} lockedType="development" />;
}
