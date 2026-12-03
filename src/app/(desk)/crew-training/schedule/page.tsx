import { ScheduleScreen } from "../../schedule/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crew Training Schedule" };

export default function CrewTrainingSchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <ScheduleScreen searchParams={searchParams} lockedType="crew" />;
}
