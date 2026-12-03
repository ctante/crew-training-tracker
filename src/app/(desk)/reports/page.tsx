import type { ReactNode } from "react";
import { ReportFilters } from "@/components/report-filters";
import { DownloadChoices } from "@/components/download-choices";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui";
import { access, allows } from "@/lib/access";
import { parseCsv } from "@/lib/csv";
import { developmentCsv, getDevelopment } from "@/lib/development";
import { many, one, sessionWindow, storeLabel, todayIso } from "@/lib/format";
import { emptyTrainingExport, REPORTS, getReports, reportCsv, reportHeading, statusOptions, type ReportKind } from "@/lib/reports";
import { reportTypeOptions, trainingAreaLabel, type TrainingArea } from "@/lib/schedule";

export const dynamic = "force-dynamic";

export const metadata = { title: "Reports" };

const LABELS: Record<ReportKind, string> = {
  completion: "Completion",
  overdue: "Overdue",
  trainers: "Trainers",
  time: "Time to Complete",
  path: "Needs a Path",
  modules: "By Module",
  schedule: "Individual Schedule",
  development: "Development",
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const who = await access();
  const canDevelopment = allows(who, "view_development");
  const typeOptions = reportTypeOptions(who);
  const requestedKind = one(params.report);
  const requestedType = one(params.type);
  const trainingType = (
    typeOptions.some((item) => item.value === requestedType)
      ? requestedType
      : requestedKind === "development" && canDevelopment
        ? "development"
        : "crew"
  ) as TrainingArea;
  const report = (
    trainingType === "development"
      ? "development"
      : REPORTS.includes(requestedKind as ReportKind) && requestedKind !== "development"
        ? requestedKind
        : "completion"
  ) as ReportKind;
  const requested = many(params.store);
  const none = one(params.org) === "0";
  const entire = !none && (one(params.org) === "1" || requested.length === 0);
  const range = one(params.range) || "all";
  const moduleFilter = one(params.moduleFilter) === "1";
  const moduleSortOrders = moduleFilter
    ? many(params.module)
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value))
    : null;
  const personFilter = one(params.personFilter) === "1";
  const personIds = personFilter ? many(params.person) : null;
  const statusFilter = one(params.statusFilter) === "1";
  const statuses = statusFilter ? many(params.status) : null;
  const reports = REPORTS.filter((id) => id !== "development" || canDevelopment).map((id) => ({ id, label: LABELS[id] }));
  const typeLabel = trainingAreaLabel(trainingType);

  if (trainingType === "crew-trainer" || trainingType === "manager-training") {
    const file = emptyTrainingExport(typeLabel, LABELS[report]);
    return (
      <ReportScreen
        title={LABELS[report]}
        description={`${typeLabel} has no modules yet.`}
        heading={{ title: LABELS[report], restaurants: file.restaurants, filters: file.filters }}
        headers={file.headers}
        rows={file.rows}
        download={downloadQuery({ report, type: trainingType, entire: false, none: true, stores: [] })}
        filters={
          <ReportFilters
            report={report}
            reports={reports}
            trainingType={trainingType}
            trainingTypes={typeOptions}
            stores={[]}
            selectedStores={[]}
            entireOrg={false}
            locked
            restaurantLabel="Your Restaurants"
            people={[]}
            selectedPeople={null}
            modules={[]}
            selectedModules={null}
            path=""
            position=""
            positions={[]}
            range="all"
            from=""
            to=""
            week=""
            weeks={[]}
            rows="work"
            statusOptions={statusOptions(report, false)}
            selectedStatuses={null}
            showDates={false}
            showModules
            showPath={false}
            showWeek={false}
            showRows={false}
          />
        }
      />
    );
  }

  if (trainingType === "development") {
    const activityFilter = one(params.activityFilter) === "1";
    const activities = activityFilter ? many(params.activity) : null;
    const legacyDate = !one(params.range) ? one(params.date) || one(params.week) : "";
    const developmentRange = one(params.range) || (legacyDate ? "custom" : "all");
    const developmentWindow =
      developmentRange === "all"
        ? null
        : sessionWindow(todayIso(), developmentRange, legacyDate || one(params.from), legacyDate || one(params.to));
    const data = await getDevelopment({
      date: developmentWindow?.start,
      storeNumbers: entire ? undefined : requested,
      none,
      position: one(params.position),
      staffIds: personIds,
      allDates: !developmentWindow,
      from: developmentWindow?.start,
      to: developmentWindow?.end,
    });
    const file = await developmentCsv({
      date: data.date,
      storeNumbers: entire ? undefined : data.selectedStores,
      none: data.selectedStores.length === 0,
      position: data.position,
      staffIds: personIds,
      includeEmpty: one(params.rows) === "all",
      statuses,
      activities,
      typeLabel,
      allDates: !developmentWindow,
      from: developmentWindow?.start,
      to: developmentWindow?.end,
    });
    const parsed = parseCsv(file.csv);
    return (
      <ReportScreen
        title={LABELS.development}
        description="Development hours and activities for the selected dates. All Dates, a preset, or a custom range applies to the table, CSV, PDF, and print. Each activity is its own row."
        heading={{ title: "Development", restaurants: file.restaurants, filters: file.filters }}
        headers={parsed[0] ?? []}
        rows={parsed.slice(1)}
        download={downloadQuery({
          report,
          type: trainingType,
          entire,
          none: data.selectedStores.length === 0,
          stores: data.selectedStores,
          range: developmentRange,
          from: developmentWindow && developmentRange === "custom" ? developmentWindow.start : "",
          to: developmentWindow && developmentRange === "custom" ? developmentWindow.end : "",
          position: data.position,
          personIds,
          rows: one(params.rows) === "all" ? "all" : "",
          statuses,
          activities,
        })}
        filters={
          <ReportFilters
            report={report}
            reports={reports}
            trainingType={trainingType}
            trainingTypes={typeOptions}
            stores={data.stores}
            selectedStores={data.selectedStores}
            entireOrg={entire && data.selectedStores.length === data.stores.length}
            locked={!data.canChooseStores}
            restaurantLabel={data.canChooseStores ? "All Restaurants" : storeLabel(data.selectedStores[0] ?? "")}
            people={data.peopleChoices}
            selectedPeople={personIds}
            modules={data.tasks.map((label, index) => ({
              section: "DEVELOPMENT",
              sectionTitle: "Activities",
              sortOrder: index + 1,
              name: label,
              value: label,
            }))}
            selectedModules={activities}
            moduleParam="activity"
            path=""
            position={data.position}
            positions={data.positionOptions}
            range={developmentRange}
            from={developmentWindow && developmentRange === "custom" ? developmentWindow.start : ""}
            to={developmentWindow && developmentRange === "custom" ? developmentWindow.end : ""}
            week=""
            weeks={[]}
            rows={one(params.rows) === "all" ? "all" : "work"}
            statusOptions={statusOptions("development", (personIds?.length ?? 0) === 1)}
            selectedStatuses={statuses}
            showDates
            showModules
            showPath={false}
            showWeek={false}
            showRows
          />
        }
      />
    );
  }

  const data = await getReports({
    storeNumbers: requested,
    entireOrg: entire,
    none,
    range,
    from: one(params.from),
    to: one(params.to),
    query: one(params.q),
    path: one(params.path),
    position: one(params.position),
    moduleSortOrders,
    personIds,
    statuses,
  });
  const file = reportCsv(report, data);
  const parsed = parseCsv(file.csv);
  const heading = reportHeading(report, data, typeLabel);
  const dated = report === "overdue" || report === "trainers" || report === "time";
  return (
    <ReportScreen
      title={LABELS[report]}
      description={description(report)}
      heading={heading}
      headers={parsed[0] ?? []}
      rows={parsed.slice(1)}
        download={downloadQuery({
        report,
        type: trainingType,
        entire: data.entireOrg,
        none: data.selected.length === 0,
        stores: data.selected,
        range: data.range,
        from: data.range === "custom" ? data.start : "",
        to: data.range === "custom" ? data.end : "",
        path: data.path,
        position: data.position,
        personIds: data.personIds,
        moduleSortOrders: data.moduleSortOrders,
        statuses: data.statuses,
      })}
      filters={
          <ReportFilters
          report={report}
          reports={reports}
          trainingType={trainingType}
          trainingTypes={typeOptions}
          stores={data.stores}
          selectedStores={data.selected}
          entireOrg={data.entireOrg}
          locked={data.locked}
          restaurantLabel={data.orgWide ? "All Restaurants" : "Your Restaurants"}
          people={data.peopleChoices}
          selectedPeople={data.personIds}
          modules={data.moduleChoices}
          selectedModules={data.moduleSortOrders?.map(String) ?? null}
          path={data.path}
          position={data.position}
          positions={data.positionChoices}
          range={data.range}
          from={data.range === "custom" ? data.start : ""}
          to={data.range === "custom" ? data.end : ""}
          week=""
          weeks={[]}
          rows="work"
          statusOptions={statusOptions(report, data.singlePerson)}
          selectedStatuses={data.statuses}
          showDates={dated}
          showModules
          showPath={report !== "path"}
          showWeek={false}
          showRows={false}
        />
      }
    />
  );
}

function ReportScreen({
  title,
  description,
  heading,
  headers,
  rows,
  download,
  filters,
}: {
  title: string;
  description: string;
  heading: { title: string; restaurants: string; filters: string[] };
  headers: string[];
  rows: string[][];
  download: string;
  filters: ReactNode;
}) {
  return (
    <div>
      <div className="print:hidden">
        <PageHeader kicker="Reports" title={title} description={description} />
        {filters}
      </div>
      <div className="mt-5 hidden print:block">
        <h1 className="font-display text-3xl">{heading.title}</h1>
        <p className="mt-2 text-sm">Restaurants: {heading.restaurants}</p>
        {heading.filters.map((line) => (
          <p key={line} className="text-sm">
            {line}
          </p>
        ))}
      </div>
      <div className="mt-5 print:mt-4">
        <div className="mb-3 flex flex-wrap gap-2 print:hidden">
          <DownloadChoices csvHref={`/api/reports?${download}`} pdfHref={`/api/reports?${download}${download ? "&" : ""}format=pdf`} />
          <PrintButton />
        </div>
        <ResultTable headers={headers} rows={rows} />
      </div>
    </div>
  );
}

function ResultTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-line bg-card print:overflow-visible print:border-0">
      <table className="w-full min-w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase tracking-[0.12em] text-ink/50">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-3 font-bold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="px-3 py-6 text-ink/60" colSpan={Math.max(headers.length, 1)}>
                Nothing in this selection.
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={`${row.join("-")}-${index}`} className="border-t border-line/70">
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="whitespace-normal px-3 py-3 align-top [overflow-wrap:normal] [word-break:normal]">
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function description(report: ReportKind) {
  if (report === "completion") return "Trainees, average percent complete, finished and still active, still in progress, and overdue sessions.";
  if (report === "overdue") return "Sessions dated before today that are not completed. A date range keeps only sessions inside those dates.";
  if (report === "trainers") return "Sessions marked completed in the selected dates, counted for each trainer.";
  if (report === "time") return "Days from the start date to Foundation completed, and to the first path completed. Foundation, Service, and Production show the date that path was completed. A date range keeps people who finished Foundation or a path in those dates.";
  if (report === "modules") return "Each module for the selected people whose path includes it.";
  if (report === "schedule") return "The Individual Training Schedule for the selected people. Finished paths stay hidden, the same as on the person's page.";
  return "Trainees who still need a Service or Production path.";
}

function downloadQuery(input: {
  report: string;
  type: string;
  entire: boolean;
  none: boolean;
  stores: string[];
  week?: string;
  date?: string;
  range?: string;
  from?: string;
  to?: string;
  path?: string;
  position?: string;
  personIds?: string[] | null;
  moduleSortOrders?: number[] | null;
  rows?: string;
  statuses?: string[] | null;
  activities?: string[] | null;
}) {
  const csv = new URLSearchParams();
  csv.set("report", input.report);
  csv.set("type", input.type);
  if (input.entire) csv.set("org", "1");
  else if (input.none || input.stores.length === 0) csv.set("org", "0");
  else input.stores.forEach((number) => csv.append("store", number));
  if (input.date) csv.set("date", input.date);
  else if (input.week) csv.set("date", input.week);
  if (input.range && input.range !== "all") csv.set("range", input.range);
  if (input.range === "custom" && input.from && input.to) {
    csv.set("from", input.from);
    csv.set("to", input.to);
  }
  if (input.path) csv.set("path", input.path);
  if (input.position) csv.set("position", input.position);
  if (input.personIds) {
    csv.set("personFilter", "1");
    input.personIds.forEach((id) => csv.append("person", id));
  }
  if (input.moduleSortOrders) {
    csv.set("moduleFilter", "1");
    input.moduleSortOrders.forEach((order) => csv.append("module", String(order)));
  }
  if (input.rows) csv.set("rows", input.rows);
  if (input.statuses) {
    csv.set("statusFilter", "1");
    input.statuses.forEach((status) => csv.append("status", status));
  }
  if (input.activities) {
    csv.set("activityFilter", "1");
    input.activities.forEach((activity) => csv.append("activity", activity));
  }
  return csv.toString();
}
