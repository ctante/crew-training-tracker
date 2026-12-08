"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { broadcastSectionExpand } from "@/components/section-expand";
import { cx } from "@/lib/format";
import { activeNavHref, MAIN_NAV, type NavItem, type NavNode } from "@/lib/navigation";

export function SideNav({
  showAdmin = true,
  showReports = true,
  showDevelopment = true,
  showCrewTrainerTraining = false,
  showManagerTraining = false,
  showEmployeeRoster = false,
}: {
  showAdmin?: boolean;
  showReports?: boolean;
  showDevelopment?: boolean;
  showCrewTrainerTraining?: boolean;
  showManagerTraining?: boolean;
  showEmployeeRoster?: boolean;
}) {
  const pathname = usePathname();
  const nodes = visibleNodes({ showAdmin, showReports, showDevelopment, showCrewTrainerTraining, showManagerTraining, showEmployeeRoster });
  const hrefs = nodes.flatMap((node) => (node.kind === "link" ? [node.href] : node.items.map((item) => item.href)));
  const activeHref = activeNavHref(pathname, hrefs);
  const activeGroup = nodes.find((node) => node.kind === "group" && node.items.some((item) => item.href === activeHref))?.label ?? "";
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const groups = nodes.filter((node) => node.kind === "group");
  function isOpen(label: string) {
    if (label in open) return open[label];
    return label === activeGroup;
  }
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4" aria-label="Main">
      <div className="mb-2 flex gap-2">
        <button
          type="button"
          className="min-h-9 rounded-full border border-white/20 px-3 text-xs font-semibold"
          onClick={() => {
            setOpen(Object.fromEntries(groups.map((group) => [group.label, true])));
            broadcastSectionExpand(true);
          }}
        >
          Expand All
        </button>
        <button
          type="button"
          className="min-h-9 rounded-full border border-white/20 px-3 text-xs font-semibold"
          onClick={() => {
            setOpen(Object.fromEntries(groups.map((group) => [group.label, false])));
            broadcastSectionExpand(false);
          }}
        >
          Collapse All
        </button>
      </div>
      {nodes.map((node) =>
        node.kind === "link" ? (
          <NavLink key={node.href} href={node.href} label={node.label} active={node.href === activeHref} />
        ) : (
          <section key={node.label}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between rounded-2xl px-3 text-left text-sm font-semibold text-white"
              aria-expanded={isOpen(node.label)}
              onClick={() => setOpen((current) => ({ ...current, [node.label]: !isOpen(node.label) }))}
            >
              <Disclosure open={isOpen(node.label)}>{node.label}</Disclosure>
            </button>
            {isOpen(node.label) ? (
              <div className="ml-3 space-y-1 border-l border-white/15 pl-2">
                {node.items.map((item) => (
                  <NavLink key={item.href} href={item.href} label={item.label} active={item.href === activeHref} nested />
                ))}
              </div>
            ) : null}
          </section>
        ),
      )}
    </nav>
  );
}

export function TabNav({
  showAdmin = true,
  showReports = true,
  showDevelopment = true,
  showCrewTrainerTraining = false,
  showManagerTraining = false,
  showEmployeeRoster = false,
}: {
  showAdmin?: boolean;
  showReports?: boolean;
  showDevelopment?: boolean;
  showCrewTrainerTraining?: boolean;
  showManagerTraining?: boolean;
  showEmployeeRoster?: boolean;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  return (
    <div className="print:hidden lg:hidden">
      {menuOpen ? (
        <div className="fixed inset-x-0 bottom-16 z-30 max-h-[70vh] overflow-y-auto border-t border-white/10 bg-bark text-white shadow-xl">
          <SideNav
            showAdmin={showAdmin}
            showReports={showReports}
            showDevelopment={showDevelopment}
            showCrewTrainerTraining={showCrewTrainerTraining}
            showManagerTraining={showManagerTraining}
            showEmployeeRoster={showEmployeeRoster}
          />
        </div>
      ) : null}
      <button
        type="button"
        className="fixed inset-x-0 bottom-0 z-20 min-h-14 border-t border-white/10 bg-bark pb-[max(0.4rem,env(safe-area-inset-bottom))] text-sm font-semibold text-white"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((value) => !value)}
      >
        <Disclosure open={menuOpen}>{menuOpen ? "Close Menu" : "Menu"}</Disclosure>
      </button>
    </div>
  );
}

function visibleNodes(flags: {
  showAdmin: boolean;
  showReports: boolean;
  showDevelopment: boolean;
  showCrewTrainerTraining: boolean;
  showManagerTraining: boolean;
  showEmployeeRoster: boolean;
}): NavNode[] {
  return MAIN_NAV.filter((node) => {
    if (node.gate === "admin") return flags.showAdmin;
    if (node.gate === "reports") return flags.showReports;
    if (node.gate === "development") return flags.showDevelopment;
    if (node.gate === "crewTrainerTraining") return flags.showCrewTrainerTraining;
    if (node.gate === "managerTraining") return flags.showManagerTraining;
    if (node.gate === "employeeRoster") return flags.showEmployeeRoster;
    return true;
  });
}

function NavLink({ href, label, active, nested = false }: { href: string; label: string; active: boolean; nested?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex min-h-11 items-center rounded-2xl px-3 text-sm font-semibold",
        nested ? "" : "",
        active ? "bg-sun text-bark" : "text-white/80 hover:bg-white/10 hover:text-white",
      )}
    >
      {label}
    </Link>
  );
}

export type { NavItem };
