import { exportTraineeCsv, exportTraineePdf } from "@/lib/data";
import { downloadFormat, fileResponse } from "@/lib/download-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const format = downloadFormat(new URL(request.url).searchParams.get("format"));
  if (format === "pdf") {
    const file = await exportTraineePdf(id);
    if (!file) return new Response("Trainee not found", { status: 404 });
    return fileResponse(file.filename, file.bytes, "pdf");
  }
  const file = await exportTraineeCsv(id);
  if (!file) return new Response("Trainee not found", { status: 404 });
  return fileResponse(file.filename, file.csv, "csv");
}
