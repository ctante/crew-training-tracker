import { NextResponse } from "next/server";
import { parseCsv } from "@/lib/csv";
import { syncTrainersFromEmployeeRoster } from "@/lib/development";
import { employeeRosterWriteBlocked, mapJobTitle, readRosterTable, rosterCsvBody, syncEmployeeSnapshot } from "@/lib/employees";
import { safeEqual } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (await employeeRosterWriteBlocked(request.headers.get("cookie"))) {
    return NextResponse.json({ ok: false, error: "Only an Owner or Admin can change the employee roster." }, { status: 403 });
  }
  const expected = process.env.SYNC_TOKEN;
  if (!expected) {
    return NextResponse.json({ ok: false, error: "Roster sync is not configured." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const provided = /^Bearer\s+(\S+)\s*$/i.exec(header)?.[1] ?? "";
  if (!provided || !safeEqual(provided, expected)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const text = await request.text();
  const contentType = request.headers.get("content-type") ?? "";
  let rows;
  let skipped: { store: string; row: number }[] = [];
  if (rosterCsvBody(text, contentType)) {
    try {
      const parsed = readRosterTable(parseCsv(text));
      rows = parsed.people.map((row) => ({
        store: row.store,
        name: row.name,
        employeeId: row.employeeId || undefined,
        position: row.position,
        row: row.row,
      }));
      skipped = parsed.skipped;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The roster file could not be read.";
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }
  } else {
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ ok: false, error: "Send a JSON array or a CSV with Store, Name, and Job Title." }, { status: 400 });
    }
    if (!Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: "Send a JSON array of employees." }, { status: 400 });
    }
    rows = body.flatMap((item, index) => {
      if (!item || typeof item !== "object") return [];
      const row = item as { store?: unknown; employeeId?: unknown; name?: unknown; position?: unknown };
      const store = typeof row.store === "string" ? row.store : "";
      const name = typeof row.name === "string" ? row.name : "";
      if (!store) return [];
      return [
        {
          store,
          name,
          row: index + 1,
          employeeId: typeof row.employeeId === "string" ? row.employeeId : undefined,
          position: mapJobTitle(typeof row.position === "string" ? row.position : ""),
        },
      ];
    });
  }
  const result = await syncEmployeeSnapshot(rows, skipped);
  if (result.rejected) {
    return NextResponse.json({ ok: false, error: result.error, skipped: result.skipped }, { status: 400 });
  }
  const trainers = await syncTrainersFromEmployeeRoster();
  return NextResponse.json({ ok: true, ...result, trainers });
}
