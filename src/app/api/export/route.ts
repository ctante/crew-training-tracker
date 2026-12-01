import { exportAllCsv, exportAllPdf } from "@/lib/data";
import { downloadFormat, fileResponse } from "@/lib/download-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const format = downloadFormat(new URL(request.url).searchParams.get("format"));
  if (format === "pdf") {
    const file = await exportAllPdf();
    return fileResponse(file.filename, file.bytes, "pdf");
  }
  const file = await exportAllCsv();
  return fileResponse(file.filename, file.csv, "csv");
}
