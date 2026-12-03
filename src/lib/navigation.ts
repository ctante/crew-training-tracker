export type NavItem = { href: string; label: string };

export type NavGate = "admin" | "reports" | "development" | "crewTrainerTraining" | "managerTraining";

export type NavNode =
  | { kind: "link"; label: string; href: string; gate?: NavGate }
  | { kind: "group"; label: string; gate?: NavGate; items: NavItem[] };

export const MAIN_NAV: NavNode[] = [
  { kind: "link", label: "Schedule", href: "/schedule" },
  {
    kind: "group",
    label: "Crew Training",
    items: [
      { href: "/crew-training/board", label: "Board" },
      { href: "/crew-training/schedule", label: "Schedule" },
      { href: "/trainees", label: "Trainees" },
      { href: "/path", label: "Path" },
    ],
  },
  {
    kind: "group",
    label: "Crew Trainer Training",
    gate: "crewTrainerTraining",
    items: [
      { href: "/crew-trainer-training", label: "Board" },
      { href: "/crew-trainer-training/schedule", label: "Schedule" },
      { href: "/crew-trainer-training/trainees", label: "Trainees" },
      { href: "/crew-trainer-training/path", label: "Path" },
    ],
  },
  {
    kind: "group",
    label: "Manager Training",
    gate: "managerTraining",
    items: [
      { href: "/manager-training", label: "Board" },
      { href: "/manager-training/schedule", label: "Schedule" },
      { href: "/manager-training/trainees", label: "Trainees" },
      { href: "/manager-training/path", label: "Path" },
    ],
  },
  {
    kind: "group",
    label: "Manager Development",
    gate: "development",
    items: [
      { href: "/manager-development/schedule", label: "Schedule" },
      { href: "/development", label: "Development" },
    ],
  },
  { kind: "link", label: "Reports", href: "/reports", gate: "reports" },
  { kind: "link", label: "Help", href: "/help" },
  { kind: "link", label: "Admin", href: "/admin", gate: "admin" },
];

export function navigationLabels(
  flags: {
    admin?: boolean;
    reports?: boolean;
    development?: boolean;
    crewTrainerTraining?: boolean;
    managerTraining?: boolean;
  } = { admin: true, reports: true, development: true, crewTrainerTraining: true, managerTraining: true },
) {
  return MAIN_NAV.filter((node) => {
    if (node.gate === "admin") return flags.admin !== false;
    if (node.gate === "reports") return flags.reports !== false;
    if (node.gate === "development") return flags.development !== false;
    if (node.gate === "crewTrainerTraining") return flags.crewTrainerTraining !== false;
    if (node.gate === "managerTraining") return flags.managerTraining !== false;
    return true;
  }).map((node) =>
    node.kind === "link" ? { label: node.label, items: [] as string[] } : { label: node.label, items: node.items.map((item) => item.label) },
  );
}

export function activeNavHref(pathname: string, hrefs: string[]) {
  const matches = hrefs.filter((href) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  });
  matches.sort((left, right) => right.length - left.length);
  return matches[0] ?? "";
}
