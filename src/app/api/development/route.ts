import { developmentCsv, developmentPdf } from "@/lib/development";
import { downloadFormat, fileResponse } from "@/lib/download-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const file = await developmentCsv({
    date: url.searchParams.get("date") ?? url.searchParams.get("week") ?? undefined,
    store: url.searchParams.get("store") ?? undefined,
    position: url.searchParams.get("position") ?? undefined,
    query: url.searchParams.get("q") ?? undefined,
    includeEmpty: url.searchParams.get("people") === "all",
  });
  const format = downloadFormat(url.searchParams.get("format"));
  if (format === "pdf") {
    const pdf = developmentPdf(file);
    return fileResponse(pdf.filename, pdf.bytes, "pdf");
  }
  return fileResponse(file.filename, file.csv, "csv");
}
