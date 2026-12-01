import { mkdirSync, writeFileSync } from "node:fs";
import { renderReportPdf } from "../src/lib/pdf-report";

const out = "/opt/cursor/artifacts";
mkdirSync(out, { recursive: true });

const completion = renderReportPdf(
  {
    title: "Completion",
    restaurants: "05207, 07276, 11237",
    filters: ["Dates: Current Snapshot"],
    headers: ["Store", "Trainees", "Avg %", "Completed", "In Progress", "Overdue Sessions"],
    rows: [
      ["05207", "6", "72%", "2", "4", "1"],
      ["07276", "4", "81%", "3", "1", "0"],
      ["11237", "5", "54%", "1", "4", "2"],
      ["Total", "15", "69%", "6", "9", "3"],
    ],
  },
  new Date("2026-12-01T18:00:00Z"),
);

const development = renderReportPdf(
  {
    title: "Development",
    restaurants: "05207",
    filters: ["Due Week: Week of Mon 12/07", "Position: All Positions"],
    headers: ["Employee", "Restaurant", "Position", "Due Week", "Training Hours Needed", "Development Activity", "Comments"],
    rows: [
      ["Riley Sample", "05207", "Crew Person", "Week of Mon 12/07", "2", "Inventory", "Count the freezer."],
      ["Riley Sample", "05207", "Crew Person", "Week of Mon 12/07", "1", "ITS Training", "Service path review."],
      ["Morgan Sample", "05207", "Shift Manager", "Week of Mon 12/07", "3", "Cash Audit", "Close the drawer."],
      ["Avery Sample", "05207", "Crew Trainer", "Week of Mon 12/07", "4", "Food Safety", "Walk the line."],
    ],
  },
  new Date("2026-12-01T18:00:00Z"),
);

writeFileSync(`${out}/sample-completion.pdf`, completion);
writeFileSync(`${out}/sample-development.pdf`, development);
console.log("wrote sample pdfs");
