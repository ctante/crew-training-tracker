import { downloadFormat, fileResponse } from "@/lib/download-response";
import { many } from "@/lib/format";
import { REPORTS, getReports, reportCsv, reportPdf, type ReportKind } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("report");
  if (!kind || !REPORTS.includes(kind as ReportKind)) {
    return Response.json({ error: "Unknown report." }, { status: 400 });
  }
  const data = await getReports({
    storeNumbers: many(url.searchParams.getAll("store")),
    entireOrg: url.searchParams.get("org") === "1" || url.searchParams.getAll("store").length === 0,
    range: url.searchParams.get("range") ?? "all",
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });
  const format = downloadFormat(url.searchParams.get("format"));
  if (format === "pdf") {
    const file = reportPdf(kind as ReportKind, data);
    return fileResponse(file.filename, file.bytes, "pdf");
  }
  const file = reportCsv(kind as ReportKind, data);
  return fileResponse(file.filename, file.csv, "csv");
}
