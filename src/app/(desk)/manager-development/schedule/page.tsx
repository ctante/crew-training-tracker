import { ScheduleScreen } from "../../schedule/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manager Development Schedule" };

export default function ManagerDevelopmentSchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <ScheduleScreen searchParams={searchParams} lockedType="development" />;
}
