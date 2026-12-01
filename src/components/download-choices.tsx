import { ghostButton } from "@/components/ui";

export function DownloadChoices({ csvHref, pdfHref }: { csvHref: string; pdfHref: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <a className={ghostButton} href={csvHref}>
        Download CSV
      </a>
      <a className={ghostButton} href={pdfHref}>
        Download PDF
      </a>
    </div>
  );
}
