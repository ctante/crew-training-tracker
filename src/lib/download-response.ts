export function fileResponse(filename: string, body: string | Uint8Array, format: "csv" | "pdf") {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export function downloadFormat(value: string | null): "csv" | "pdf" {
  return value === "pdf" ? "pdf" : "csv";
}
