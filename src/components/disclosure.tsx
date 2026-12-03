import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export function Disclosure({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx("disclosure", className)} data-open={open ? "true" : "false"}>
      {children}
    </span>
  );
}
