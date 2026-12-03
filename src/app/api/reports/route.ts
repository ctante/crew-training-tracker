import { access, allows } from "@/lib/access";
import { downloadFormat, fileResponse } from "@/lib/download-response";
import { developmentCsv, developmentPdf } from "@/lib/development";
import { many } from "@/lib/format";
import { REPORTS, getReports, reportCsv, reportPdf, type ReportKind } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("report");
  if (!kind || !REPORTS.includes(kind as ReportKind)) {
    return Response.json({ error: "Unknown report." }, { status: 400 });
  }
  const who = await access();
  if (!allows(who, "reports")) {
    return Response.json({ error: "Not allowed." }, { status: 403 });
  }
  const stores = url.searchParams.getAll("store");
  const org = url.searchParams.get("org");
  const none = org === "0";
  const entireOrg = !none && (org === "1" || stores.length === 0);
  const moduleFilter = url.searchParams.get("moduleFilter") === "1";
  const personFilter = url.searchParams.get("personFilter") === "1";
  const personIds = personFilter ? many(url.searchParams.getAll("person")) : null;
  const statusFilter = url.searchParams.get("statusFilter") === "1";
  const statuses = statusFilter ? many(url.searchParams.getAll("status")) : null;
  if (kind === "development") {
    if (!allows(who, "view_development")) {
      return Response.json({ error: "Not allowed." }, { status: 403 });
    }
    const file = await developmentCsv({
      date: url.searchParams.get("date") ?? url.searchParams.get("week") ?? undefined,
      storeNumbers: entireOrg ? undefined : many(stores),
      none,
      position: url.searchParams.get("position") ?? undefined,
      staffIds: personIds,
      includeEmpty: url.searchParams.get("rows") === "all",
      statuses,
    });
    const format = downloadFormat(url.searchParams.get("format"));
    if (format === "pdf") {
      const pdf = developmentPdf(file);
      return fileResponse(pdf.filename, pdf.bytes, "pdf");
    }
    return fileResponse(file.filename, file.csv, "csv");
  }
  const data = await getReports({
    storeNumbers: many(stores),
    entireOrg,
    none,
    range: url.searchParams.get("range") ?? "all",
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    query: url.searchParams.get("q") ?? undefined,
    path: url.searchParams.get("path") ?? undefined,
    position: url.searchParams.get("position") ?? undefined,
    personIds,
    statuses,
    moduleSortOrders: moduleFilter
      ? many(url.searchParams.getAll("module"))
          .map((value) => Number(value))
          .filter((value) => Number.isInteger(value))
      : null,
  });
  const format = downloadFormat(url.searchParams.get("format"));
  if (format === "pdf") {
    const file = reportPdf(kind as ReportKind, data);
    return fileResponse(file.filename, file.bytes, "pdf");
  }
  const file = reportCsv(kind as ReportKind, data);
  return fileResponse(file.filename, file.csv, "csv");
}
