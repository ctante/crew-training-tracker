import { PageHeader } from "@/components/ui";

export const COMING_SOON_TITLE = "Coming Soon";

export function ComingSoon({ group, page }: { group: string; page: string }) {
  return (
    <PageHeader
      kicker={group}
      title={COMING_SOON_TITLE}
      description={`${page} in ${group} is not available yet. ${COMING_SOON_TITLE}.`}
    />
  );
}
