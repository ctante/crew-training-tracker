import Link from "next/link";
import { access, adminSections } from "@/lib/access";

export async function AdminNav({ current }: { current: string }) {
  const who = await access();
  const links = adminSections(who);

  return (
    <nav className="mb-4 flex gap-2 overflow-x-auto pb-1" aria-label="Admin sections">
      {links.map((link) => {
        const active = current === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold ${
              active ? "border-bark bg-bark text-white" : "border-line bg-card text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
