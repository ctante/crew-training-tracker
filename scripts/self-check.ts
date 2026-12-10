import assert from "node:assert/strict";
import { compareTrainers, rosterTrainerPosition, trainerPositionRank } from "../src/lib/constants";
import { addCatalogModule, addSecondPath, bulkSignOff, commitImport, createTrainee, deleteTrainee, exportTraineeCsv, getDashboard, getRosterPage, getSchedule, getScheduledSessions, getSignOffRoster, getTrainee, markModuleLinkOk, matchLogin, updateProgress, moveCatalogModule, moveCatalogModuleToSection, previewImport, removeCatalogModule, setStorePassword, syncDevelopmentReport, updateModuleTemplate } from "../src/lib/data";
import { parseModuleLinks } from "../src/lib/drive";
import { spanishTextUpdate } from "../src/lib/translate";
import { getReports, listDate, reportCsv, reportPdf } from "../src/lib/reports";
import { addEmployee, chooseDisplayName, employeeOnRosterList, isPlaceholderName, linkEmployees, listEmployees, mapJobTitle, namesMatch, onActiveRoster, parseRosterCsv, refreshRosterPositions, rosterList, rosterNamesLikelySame, setEmployeeActive, syncEmployeeSnapshot, titleCasePersonName, uniqueNameMatches } from "../src/lib/employees";
import { prisma } from "../src/lib/db";
import { addDays, daysBetween, formatLongDate, parseLooseDate, selectReportStores, sessionWindow, todayIso } from "../src/lib/format";
import { activeNavHref, navigationLabels } from "../src/lib/navigation";
import { COMING_SOON_TITLE } from "../src/components/coming-soon";
import { HELP_GUIDES } from "../src/lib/help";
import { addDevelopmentPerson, addDevelopmentWork, convertHours, copyDevelopmentWeek, deactivateDevelopmentPerson, deleteDevelopmentEntry, developmentCsv, developmentDayHeading, developmentDurationLabel, developmentHours, boardWeekLabel, dueWeekLabel, formatHourTotal, getDevelopment, importDevelopmentRows, mondayOf, nextWeek, parseWeekLabel, preferredWeek, restoreDevelopmentPerson, sortTaskLabels, syncTrainersFromEmployeeRoster, updateDevelopmentEntry, updateDevelopmentPerson, weekChoices, weekLabel } from "../src/lib/development";
import { adminSections, allows, canOpenAdmin, canViewEmployeeRoster, requirePermission, showEmployeeRosterLink } from "../src/lib/access";
import { CODE_ROLE_DEFAULTS, effectivePermissions, offersPasswordReset, overridesFor, PERMISSIONS, roleDefaults } from "../src/lib/permissions";
import { changeOwnerPassword } from "../src/lib/owner";
import { matchUserLogin, resetAppUserPassword, saveAppUser } from "../src/lib/users";
import { loadModuleSeeds } from "../src/lib/module-csv";
import { developmentScheduleHref, reportTypeOptions, scheduleTypeOptions } from "../src/lib/schedule";
import { schedulePeopleCount, schedulePeopleLabel, scheduleShowsTrainer, scheduleTypeSections } from "../src/lib/schedule-sections";
import { HOME_PATH, safeNextPath } from "../src/lib/session";
import { renderReportPdf, reportPdfSections } from "../src/lib/pdf-report";
import { filterComboOptions } from "../src/components/choice-menu";
import { inferPathChoice, summarize, trainingPaths } from "../src/lib/progress";
import { parseDevelopmentReport } from "../src/lib/roster/parse";
import { csvDevelopmentReportSource } from "../src/lib/roster/source";

async function main() {
  assert.deepEqual(
    navigationLabels().map((item) => item.label),
    ["Schedule", "Crew Training", "Crew Trainer Training", "Manager Training", "Manager Development", "Reports", "Help", "Admin"],
  );
  assert.deepEqual(navigationLabels().find((item) => item.label === "Crew Training")?.items, ["Board", "Schedule", "Trainees", "Path"]);
  assert.equal(HOME_PATH, "/schedule");
  assert.equal(safeNextPath(undefined), "/schedule");
  assert.equal(safeNextPath("/"), "/schedule");
  assert.equal(safeNextPath("/trainees"), "/trainees");
  const navHrefs = [
    "/schedule",
    "/crew-training/board",
    "/crew-training/schedule",
    "/trainees",
    "/crew-trainer-training",
    "/crew-trainer-training/trainees",
    "/manager-training",
    "/manager-training/schedule",
    "/manager-development/schedule",
    "/development",
    "/reports",
    "/help",
    "/admin",
  ];
  assert.equal(activeNavHref("/crew-trainer-training/trainees", navHrefs), "/crew-trainer-training/trainees");
  assert.equal(activeNavHref("/crew-trainer-training", navHrefs), "/crew-trainer-training");
  assert.equal(activeNavHref("/manager-training/path", [...navHrefs, "/manager-training/path"]), "/manager-training/path");
  assert.equal(activeNavHref("/trainees/person-1", navHrefs), "/trainees");
  assert.equal(activeNavHref("/crew-training/board", navHrefs), "/crew-training/board");
  assert.equal(activeNavHref("/schedule", navHrefs), "/schedule");
  assert.equal(activeNavHref("/admin/users", navHrefs), "/admin");
  assert.deepEqual(navigationLabels().find((item) => item.label === "Manager Development")?.items, ["Board", "Schedule"]);
  const comboNames = [
    { value: "", label: "—" },
    { value: "a", label: "Adrian Sample" },
    { value: "b", label: "Ada Lane" },
    { value: "c", label: "José García" },
  ];
  assert.deepEqual(filterComboOptions(comboNames, "Adr").map((item) => item.value), ["a"]);
  assert.deepEqual(filterComboOptions(comboNames, "ada l").map((item) => item.value), ["b"]);
  assert.deepEqual(filterComboOptions(comboNames, "jose").map((item) => item.value), ["c"]);
  assert.equal(filterComboOptions(comboNames, "").some((item) => item.value === ""), true);
  assert.equal(
    filterComboOptions(
      Array.from({ length: 80 }, (_, index) => ({ value: String(index), label: `Person ${index}` })),
      "person",
    ).length,
    50,
  );
  assert.deepEqual(navigationLabels({ development: false }).map((item) => item.label).includes("Manager Development"), false);
  assert.equal(
    navigationLabels({ crewTrainerTraining: false, managerTraining: false }).some(
      (item) => item.label === "Crew Trainer Training" || item.label === "Manager Training",
    ),
    false,
  );
  assert.equal(navigationLabels().some((item) => item.label === "Employee Roster"), false);
  assert.equal(navigationLabels({ employeeRoster: true }).some((item) => item.label === "Employee Roster"), true);
  assert.equal(navigationLabels({ crewTrainerTraining: true, managerTraining: false }).some((item) => item.label === "Crew Trainer Training"), true);
  assert.equal(navigationLabels({ crewTrainerTraining: true, managerTraining: false }).some((item) => item.label === "Manager Training"), false);
  assert.equal(COMING_SOON_TITLE, "Coming Soon");
  for (const guide of HELP_GUIDES) {
    assert.ok(guide.steps.some((step) => step.includes("View Crew Trainer Training") && step.includes("View Manager Training")));
  }
  assert.ok(HELP_GUIDES.find((guide) => guide.id === "ADMIN")?.steps.some((step) => step.includes("Role Defaults")));
  assert.equal(mapJobTitle("PRIMARY MAIN. PERSON"), "Crew Person");
  const samplePdf = Buffer.from(
    renderReportPdf({
      title: "Completion",
      restaurants: "05207, 07276",
      filters: ["Dates: Current Snapshot"],
      headers: ["Store", "Trainees", "Completed"],
      rows: Array.from({ length: 80 }, (_, index) => [`05${String(index).padStart(3, "0")}`, "4", "1"]),
    }),
  );
  const sampleText = samplePdf.toString("latin1");
  assert.ok(sampleText.startsWith("%PDF-1.4"));
  assert.ok(sampleText.includes("(Completion)"));
  assert.ok(sampleText.includes("05207, 07276"));
  assert.ok(sampleText.includes("(Individual Training System)"));
  assert.ok(sampleText.includes("(Page 1 of "));
  assert.ok(sampleText.includes("(Page 2 of "));
  const listed = Buffer.from(
    renderReportPdf({
      title: "By Module",
      restaurants: "05207",
      filters: ["Person: All People", "Modules: Food Safety", "Status: Completed"],
      headers: ["Restaurant", "Person", "Module", "Status", "Date"],
      rows: [
        ["05207", "Zenayda Ortiz", "Food Safety", "Completed", "Nov 2, 2026"],
        ["05207", "Tony White", "Food Safety", "Not Completed", "Not completed"],
      ],
    }),
  ).toString("latin1");
  assert.ok(listed.includes("Zenayda Ortiz"));
  assert.ok(listed.includes("Tony White"));
  assert.equal(listed.includes("Zenayda Ort)"), false);
  assert.equal(listed.includes("(Page 2 of "), false);
  const completionHeaders = ["Restaurant", "Person", "Status", "Date"];
  const completionRows = [
    ["05207", "Ada Lane", "Completed", "Nov 2, 2026"],
    ["07276", "Bea Lane", "In Progress", "In progress"],
  ];
  const completionSections = reportPdfSections(completionHeaders, completionRows);
  assert.deepEqual(completionSections?.map((section) => section.heading), ["Restaurant: 05207", "Restaurant: 07276"]);
  assert.equal(
    reportPdfSections(completionHeaders, [
      ["05207", "Ada Lane", "Completed", "Nov 2, 2026"],
      ["05207", "Bea Lane", "In Progress", "In progress"],
    ]),
    undefined,
  );
  const moduleHeaders = ["Restaurant", "Person", "Module", "Status"];
  const moduleSections = reportPdfSections(moduleHeaders, [
    ["05207", "Ada Lane", "Food Safety", "Completed"],
    ["05207", "Bea Lane", "Food Safety", "Completed"],
    ["05207", "Ada Lane", "Fries", "Not Completed"],
    ["07276", "Cal Lane", "Food Safety", "Completed"],
  ]);
  assert.deepEqual(moduleSections?.map((section) => section.heading), [
    "Restaurant: 05207, Module: Food Safety",
    "Restaurant: 05207, Module: Fries",
    "Restaurant: 07276, Module: Food Safety",
  ]);
  assert.equal(moduleSections?.[0].rows.length, 2);
  assert.deepEqual(
    reportPdfSections(["Module", "Status", "Date"], [
      ["Food Safety", "Completed", "Nov 2, 2026"],
      ["Fries", "Not Completed", "Not completed"],
    ])?.map((section) => section.heading),
    ["Module: Food Safety", "Module: Fries"],
  );
  const singleHeaders = ["Module", "Status", "Date"];
  const singleRows = [
    ["Food Safety", "Completed", "Nov 2, 2026"],
    ["Food Safety", "Completed", "Nov 3, 2026"],
  ];
  assert.equal(reportPdfSections(singleHeaders, singleRows), undefined);
  const singleReport = {
    title: "Overdue",
    restaurants: "05207",
    filters: ["Dates: All Dates", "Position: Crew Person"],
    headers: singleHeaders,
    rows: singleRows,
  };
  assert.equal(
    Buffer.from(renderReportPdf({ ...singleReport, sections: reportPdfSections(singleHeaders, singleRows) })).toString("latin1"),
    Buffer.from(renderReportPdf(singleReport)).toString("latin1"),
  );
  const trainerSections = reportPdfSections(["Restaurant", "Trainer", "Person", "Module"], [
    ["05207", "Ann Coach", "Ada Lane", "Food Safety"],
    ["05207", "Bo Coach", "Ada Lane", "Fries"],
    ["05207", "Ann Coach", "Bea Lane", "Fries"],
  ]);
  assert.deepEqual(trainerSections?.map((section) => section.heading), ["Module: Food Safety", "Module: Fries"]);
  assert.equal(trainerSections?.[1].rows.length, 2);
  const developmentSections = reportPdfSections(["Restaurant", "Person", "Position"], [
    ["05207", "Ada Lane", "Crew Person"],
    ["Store note", "05207", ""],
    ["07276", "Bea Lane", "Shift Manager"],
  ]);
  assert.deepEqual(developmentSections?.map((section) => section.heading), ["Restaurant: 05207", "Restaurant: 07276"]);
  assert.equal(developmentSections?.[0].rows.length, 2);
  assert.equal(developmentSections?.[0].rows[1]?.[0], "Store note");
  assert.equal(
    reportPdfSections(["Restaurant", "Person", "Position"], [
      ["05207", "Ada Lane", "Crew Person"],
      ["05207", "Bea Lane", "Shift Manager"],
      ["Store note", "05207", ""],
    ]),
    undefined,
  );
  const pickedPeople = { splitPeople: true };
  assert.deepEqual(
    reportPdfSections(completionHeaders, [
      ["05207", "Ada Lane", "Completed", "Nov 2, 2026"],
      ["05207", "Bea Lane", "In Progress", "In progress"],
    ], pickedPeople)?.map((section) => section.heading),
    ["Person: Ada Lane", "Person: Bea Lane"],
  );
  assert.deepEqual(
    reportPdfSections(moduleHeaders, [
      ["05207", "Ada Lane", "Food Safety", "Completed"],
      ["05207", "Ada Lane", "Fries", "Not Completed"],
      ["05207", "Bea Lane", "Food Safety", "Completed"],
      ["07276", "Bea Lane", "Fries", "Completed"],
    ], pickedPeople)?.map((section) => section.heading),
    [
      "Restaurant: 05207, Person: Ada Lane, Module: Food Safety",
      "Restaurant: 05207, Person: Ada Lane, Module: Fries",
      "Restaurant: 05207, Person: Bea Lane, Module: Food Safety",
      "Restaurant: 07276, Person: Bea Lane, Module: Fries",
    ],
  );
  const pickedTrainers = reportPdfSections(["Restaurant", "Trainer", "Person", "Module"], [
    ["05207", "Ann Coach", "Ada Lane", "Food Safety"],
    ["05207", "Bo Coach", "Ada Lane", "Fries"],
    ["05207", "Ann Coach", "Bea Lane", "Fries"],
  ], pickedPeople);
  assert.deepEqual(pickedTrainers?.map((section) => section.heading), ["Person: Ada Lane, Module: Food Safety", "Person: Ada Lane, Module: Fries", "Person: Bea Lane, Module: Fries"]);
  assert.equal(pickedTrainers?.[2].rows.length, 1);
  const pickedDevelopment = reportPdfSections(["Restaurant", "Person", "Position"], [
    ["05207", "Ada Lane", "Crew Person"],
    ["05207", "Bea Lane", "Shift Manager"],
    ["Store note", "05207", ""],
  ], pickedPeople);
  assert.deepEqual(pickedDevelopment?.map((section) => section.heading), ["Person: Ada Lane", "Person: Bea Lane"]);
  assert.equal(pickedDevelopment?.[1].rows.at(-1)?.[0], "Store note");
  assert.equal(pickedDevelopment?.some((section) => section.heading.includes("Store note")), false);
  const paged = Buffer.from(
    renderReportPdf({
      title: "Completion",
      restaurants: "05207, 07276",
      filters: ["Dates: All Dates"],
      headers: ["Restaurant", "Person"],
      rows: [
        ["05207", "Ada Lane"],
        ["07276", "Bea Lane"],
      ],
      sections: completionSections,
    }),
  ).toString("latin1");
  assert.ok(paged.includes("(Restaurant: 05207)"));
  assert.ok(paged.includes("(Restaurant: 07276)"));
  assert.equal(paged.includes("(Person:"), false);
  assert.ok(paged.includes("(Page 1 of 2)"));
  assert.ok(paged.includes("(Page 2 of 2)"));
  assert.equal(paged.includes("(Page 3 of "), false);
  const overflow = Buffer.from(
    renderReportPdf({
      title: "Overdue",
      restaurants: "05207, 07276",
      filters: ["Dates: All Dates"],
      headers: ["Restaurant", "Person", "Module"],
      rows: [],
      sections: [
        { heading: "Restaurant: 05207", rows: Array.from({ length: 70 }, (_, index) => ["05207", "Ada Lane", `Module ${index}`]) },
        { heading: "Restaurant: 07276", rows: [["07276", "Bea Lane", "Module"]] },
      ],
    }),
  ).toString("latin1");
  assert.ok((overflow.match(/\(Dates: All Dates\)/g) ?? []).length >= 3);
  assert.ok((overflow.match(/\(Restaurant: 05207\)/g) ?? []).length >= 2);
  assert.ok(overflow.includes("(Restaurant: 07276)"));
  assert.ok(overflow.includes("(Page 1 of "));
  assert.equal(overflow.trimEnd().endsWith("%%EOF"), true);
  assert.equal(onActiveRoster({ employeeId: null, employee: null }), true);
  assert.equal(onActiveRoster({ employeeId: "e", employee: { active: true } }), true);
  assert.equal(onActiveRoster({ employeeId: "e", employee: { active: false } }), false);
  assert.equal(rosterList(undefined), "active");
  assert.equal(rosterList("1"), "all");
  assert.equal(rosterList("only"), "only");
  assert.equal(employeeOnRosterList(false, "active"), false);
  assert.equal(employeeOnRosterList(false, "all"), true);
  assert.equal(employeeOnRosterList(true, "only"), false);
  assert.equal(employeeOnRosterList(false, "only"), true);
  assert.equal(mapJobTitle("BACKUP MAINTENANCE PERSON"), "Crew Person");
  assert.equal(mapJobTitle("CERT. SWING MGR."), "Cert. Swing Mgr.");
  assert.equal(mapJobTitle("CREW PERSON"), "Crew Person");
  assert.equal(mapJobTitle("DEPT MGR III W/ CREW PUNCHES"), "Dept Mgr III W/ Crew Punches");
  assert.equal(rosterTrainerPosition("Cert. Swing Mgr."), "Shift Manager");
  assert.equal(rosterTrainerPosition("CERT. SWING MGR."), "Shift Manager");
  assert.equal(rosterTrainerPosition("Swing Mgr"), "Shift Manager");
  assert.equal(rosterTrainerPosition("Shift Mgr"), "Shift Manager");
  assert.equal(rosterTrainerPosition("Dept Mgr III W/ Crew Punches"), "Area Manager");
  assert.equal(rosterTrainerPosition("Department Manager"), "Area Manager");
  assert.equal(rosterTrainerPosition("Dept Mgr"), "Area Manager");
  assert.equal(rosterTrainerPosition("Area Mgr"), "Area Manager");
  assert.equal(rosterTrainerPosition("1st Asst"), "Assistant Manager");
  assert.equal(rosterTrainerPosition("2nd Asst Mgr"), "Assistant Manager");
  assert.equal(rosterTrainerPosition("Asst Mgr"), "Assistant Manager");
  assert.equal(rosterTrainerPosition("GM"), "General Manager");
  assert.equal(rosterTrainerPosition("Gen Mgr"), "General Manager");
  assert.equal(rosterTrainerPosition("Crew Trainer"), "Crew Trainer");
  assert.equal(rosterTrainerPosition("Certified Crew Trainer"), "Crew Trainer");
  assert.equal(rosterTrainerPosition("Crew Person"), null);
  assert.equal(rosterTrainerPosition("Primary Main Person"), null);
  assert.equal(rosterTrainerPosition("Backup Maintenance Person"), null);
  assert.equal(rosterTrainerPosition(""), null);
  assert.equal(roleDefaults("ADMIN").roster_import, true);
  assert.equal(roleDefaults("ADMIN").edit_development, true);
  assert.equal(roleDefaults("MANAGER").roster_import, false);
  assert.equal(roleDefaults("MANAGER").edit_development, false);
  assert.equal(roleDefaults("SUPERVISOR").roster_import, false);
  assert.equal(roleDefaults("SUPERVISOR").edit_development, false);
  assert.equal(roleDefaults("USER").roster_import, false);
  assert.equal(titleCasePersonName("Noris Cruz rodriguez"), "Noris Cruz Rodriguez");
  assert.equal(titleCasePersonName("Walter Hook iii"), "Walter Hook III");
  assert.equal(titleCasePersonName("Jameca Mcdougal"), "Jameca McDougal");
  assert.equal(titleCasePersonName("Makenzie Mccracken"), "Makenzie McCracken");
  assert.equal(titleCasePersonName("Maria de la Cruz"), "Maria de la Cruz");
  assert.equal(titleCasePersonName("Blanca Antillon de burgos"), "Blanca Antillon de Burgos");
  assert.equal(titleCasePersonName("Megan O'keeffe"), "Megan O'Keeffe");
  assert.equal(titleCasePersonName("Bryan Camacho-arias"), "Bryan Camacho-Arias");
  assert.equal(titleCasePersonName("William Long jr"), "William Long Jr");
  assert.equal(titleCasePersonName("Jesus Tamayo macias"), "Jesus Tamayo Macias");
  assert.equal(chooseDisplayName("Noris Cruz rodriguez", "Noris Cruz Rodriguez"), "Noris Cruz Rodriguez");
  assert.equal(chooseDisplayName("Noris Cruz rodriguez", "Noris Cruz rodriguez"), "Noris Cruz Rodriguez");
  const feed = parseRosterCsv("Store,Name,Job Title\n5207,Alex Rivera,PRIMARY MAIN. PERSON\n");
  const qsr = parseRosterCsv("Store #,First Name,Last Name,Primary Job Title Code Description\n7276,Alex,Rivera,BACKUP MAINTENANCE PERSON\n");
  assert.equal(qsr[0]?.name, "Alex Rivera");
  assert.equal(qsr[0]?.position, "Crew Person");
  assert.throws(() => parseRosterCsv("Store,Name\n5207,Alex Rivera\n"), /position column/);
  assert.equal(feed[0]?.position, "Crew Person");
  assert.equal(feed[0]?.store, "5207");
  assert.equal(namesMatch("José García", "Jose Garcia"), true);
  assert.equal(namesMatch("John Smith", "John Q Smith"), true);
  assert.equal(namesMatch("Jon Smith", "Jonathan Smith"), true);
  assert.equal(namesMatch("John Smith", "Jane Smith"), false);
  const paired = uniqueNameMatches(
    [{ name: "Jon Smith" }, { name: "Pat Lee" }],
    [{ name: "Jonathan Smith" }, { name: "Patrick Lee" }, { name: "Patricia Lee" }],
  );
  assert.equal(paired.pairs.length, 1);
  assert.equal(paired.pairs[0]?.right.name, "Jonathan Smith");
  assert.equal(paired.ambiguous.some((row) => row.name === "Pat Lee"), true);
  const driveFile = parseModuleLinks("https://drive.google.com/file/d/abc123/view");
  assert.equal(driveFile.files[0]?.embed, "https://drive.google.com/file/d/abc123/preview");
  assert.equal(driveFile.files[0]?.href, "https://drive.google.com/file/d/abc123/view");
  assert.equal(parseModuleLinks("https://drive.google.com/open?id=abc123").files[0]?.id, "abc123");
  assert.equal(parseModuleLinks("https://drive.google.com/uc?id=abc123&export=download").files[0]?.id, "abc123");
  assert.equal(parseModuleLinks("https://docs.google.com/file/d/abc123/edit").files[0]?.embed, "https://drive.google.com/file/d/abc123/preview");
  const folder = parseModuleLinks("https://drive.google.com/drive/folders/folder1");
  assert.equal(folder.files.length, 0);
  assert.equal(folder.folders[0]?.href, "https://drive.google.com/drive/folders/folder1");
  assert.equal(parseModuleLinks("https://drive.google.com/folderview?id=folder1").folders[0]?.id, "folder1");
  const campus = parseModuleLinks("https://campus.example/course");
  assert.equal(campus.files.length, 0);
  assert.equal(campus.other[0], "https://campus.example/course");
  const several = parseModuleLinks("https://drive.google.com/file/d/one/view\nhttps://drive.google.com/file/d/two/preview");
  assert.deepEqual(several.files.map((file) => file.id), ["one", "two"]);
  const sharing = parseModuleLinks("https://drive.google.com/file/d/abc123/view?usp=sharing");
  assert.equal(sharing.files[0]?.id, "abc123");
  assert.equal(sharing.files[0]?.href, "https://drive.google.com/file/d/abc123/view");
  assert.equal(sharing.files[0]?.embed, "https://drive.google.com/file/d/abc123/preview");
  const accountPath = parseModuleLinks("https://drive.google.com/file/u/1/d/abc123/view");
  assert.equal(accountPath.files[0]?.id, "abc123");
  assert.equal(accountPath.files[0]?.embed, "https://drive.google.com/file/d/abc123/preview");
  const download = parseModuleLinks("https://drive.usercontent.google.com/download?id=abc123&export=download");
  assert.equal(download.files[0]?.id, "abc123");
  assert.equal(download.files[0]?.href, "https://drive.google.com/file/d/abc123/view");
  const schemeless = parseModuleLinks("drive.google.com/file/d/abc123/view");
  assert.equal(schemeless.files[0]?.id, "abc123");
  assert.equal(schemeless.files[0]?.href, "https://drive.google.com/file/d/abc123/view");
  const keyed = parseModuleLinks("https://drive.google.com/file/d/abc123/view?usp=sharing&resourcekey=0-abc");
  assert.equal(keyed.files[0]?.href, "https://drive.google.com/file/d/abc123/view?resourcekey=0-abc");
  assert.equal(keyed.files[0]?.embed, "https://drive.google.com/file/d/abc123/preview?resourcekey=0-abc");
  const slides = parseModuleLinks("https://docs.google.com/presentation/d/slides123/edit?usp=sharing");
  assert.equal(slides.files.length, 0);
  assert.equal(slides.folders.length, 0);
  assert.equal(slides.other[0], "https://docs.google.com/presentation/d/slides123/edit?usp=sharing");
  const keptSpanish = spanishTextUpdate({
    manual: true,
    force: false,
    english: { name: "Fries", videoTitles: "Salt", note: "", link: "https://campus.example/new" },
    spanish: { name: "Papas", videoTitles: "Sal", note: "", link: "https://campus.example/es" },
    previousEnglishLink: "https://campus.example/old",
    translated: { name: "Papas fritas", videoTitles: "Sal", note: "" },
  });
  assert.equal(keptSpanish.text.name, "Papas");
  assert.equal(keptSpanish.link, "https://campus.example/es");
  assert.equal(keptSpanish.manual, true);
  const copied = spanishTextUpdate({
    manual: false,
    force: false,
    english: { name: "Fries", videoTitles: "Salt", note: "Hot", link: "https://campus.example/new" },
    spanish: { name: "Papas", videoTitles: "", note: "", link: "https://campus.example/old" },
    previousEnglishLink: "https://campus.example/old",
    translated: { name: "Papas fritas", videoTitles: "Sal", note: "Caliente" },
  });
  assert.equal(copied.text.name, "Papas fritas");
  assert.equal(copied.link, "https://campus.example/new");
  assert.equal(copied.manual, false);
  const keptDrive = spanishTextUpdate({
    manual: false,
    force: false,
    english: { name: "Fries", videoTitles: "", note: "", link: "https://drive.google.com/file/d/changedVid/view" },
    spanish: { name: "Papas", videoTitles: "", note: "", link: "https://drive.google.com/file/d/sharedVid/view" },
    previousEnglishLink: "https://drive.google.com/file/d/sharedVid/view",
    translated: { name: "Papas fritas", videoTitles: "", note: "" },
  });
  assert.equal(keptDrive.link, "https://drive.google.com/file/d/sharedVid/view");
  const emptySpanish = spanishTextUpdate({
    manual: false,
    force: false,
    english: { name: "Fries", videoTitles: "", note: "", link: "https://drive.google.com/file/d/changedVid/view" },
    spanish: { name: "Papas", videoTitles: "", note: "", link: "" },
    previousEnglishLink: "https://drive.google.com/file/d/sharedVid/view",
    translated: { name: "Papas fritas", videoTitles: "", note: "" },
  });
  assert.equal(emptySpanish.link, "https://drive.google.com/file/d/changedVid/view");
  const failed = spanishTextUpdate({
    manual: false,
    force: false,
    english: { name: "Fries", videoTitles: "", note: "", link: "" },
    spanish: { name: "", videoTitles: "", note: "", link: "" },
    previousEnglishLink: "",
    translated: null,
  });
  assert.equal(failed.text.name, "Fries");
  assert.match(failed.warning ?? "", /English text was kept/);

  const seeds = loadModuleSeeds();
  assert.equal(seeds.length, 72);
  assert.equal(seeds.filter((row) => row.language === "en" && row.link).length, 24);
  assert.equal(seeds.filter((row) => row.language === "es" && row.link).length, 23);
  assert.equal(seeds.filter((row) => row.needsReview).length, 2);
  assert.ok(seeds.filter((row) => row.link.includes("cours000000000020034")).every((row) => row.linkVerified && !row.needsReview));
  assert.ok(seeds.filter((row) => row.link.includes("cours000000000057227")).every((row) => !row.linkVerified && row.needsReview));
  assert.equal(parseLooseDate("Wednesday, November 4, 2026"), "2026-11-04");
  assert.equal(formatLongDate("2026-11-04"), "Wednesday, November 4, 2026");

  const stalled = summarize(
    [
      {
        sortOrder: 1,
        section: "FOUNDATION",
        name: "One",
        timeMinutes: 60,
        completed: true,
        completedDate: "2026-10-01",
        scheduledDate: "2026-10-01",
        trainerLabel: "Orientation",
      },
      {
        sortOrder: 2,
        section: "FOUNDATION",
        name: "Two",
        timeMinutes: 30,
        completed: false,
        completedDate: null,
        scheduledDate: null,
        trainerLabel: "",
      },
    ],
    { startDate: "2026-09-01", status: "ACTIVE", today: "2026-11-18" },
  );
  assert.equal(stalled.stalled, true);
  assert.equal(stalled.overdueCount, 0);
  assert.equal(inferPathChoice(4, 1), "SERVICE");
  assert.equal(inferPathChoice(1, 4), "PRODUCTION");
  assert.equal(inferPathChoice(2, 2), null);
  assert.equal(inferPathChoice(0, 0), null);
  assert.deepEqual(trainingPaths("SERVICE", "PRODUCTION"), ["SERVICE", "PRODUCTION"]);
  assert.deepEqual(trainingPaths("SERVICE", "SERVICE"), ["SERVICE"]);
  assert.deepEqual(selectReportStores({ role: "store", ownStore: "05207", requested: ["07276"], entireOrg: true, known: ["05207", "07276"] }), ["05207"]);
  assert.deepEqual(selectReportStores({ role: "admin", requested: [], entireOrg: false, known: ["05207", "07276"] }), ["05207", "07276"]);
  assert.deepEqual(selectReportStores({ role: "admin", requested: [], entireOrg: false, none: true, known: ["05207", "07276"] }), []);
  assert.deepEqual(selectReportStores({ role: "admin", requested: ["07276"], entireOrg: false, known: ["05207", "07276"] }), ["07276"]);
  assert.equal(daysBetween("2026-11-01", "2026-11-15"), 14);
  const both = summarize(
    [
      { sortOrder: 1, section: "FOUNDATION", name: "Foundation", timeMinutes: 10, completed: true, completedDate: "2026-11-01", scheduledDate: null, trainerLabel: "" },
      { sortOrder: 11, section: "SERVICE", name: "Service", timeMinutes: 10, completed: true, completedDate: "2026-11-02", scheduledDate: null, trainerLabel: "" },
      { sortOrder: 27, section: "PRODUCTION", name: "Production", timeMinutes: 10, completed: false, completedDate: null, scheduledDate: "2026-11-01", trainerLabel: "" },
    ],
    { startDate: "2026-11-01", status: "ACTIVE", today: "2026-11-19", paths: ["SERVICE", "PRODUCTION"] },
  );
  assert.equal(both.total, 3);
  assert.equal(both.completed, 2);
  assert.equal(both.overdueCount, 1);
  const wednesday = sessionWindow("2026-11-19", "this-week");
  assert.equal(wednesday.start, "2026-11-16");
  assert.equal(wednesday.end, "2026-11-22");
  assert.equal(sessionWindow("2026-11-16", "this-week").start, "2026-11-16");
  assert.equal(sessionWindow("2026-11-22", "this-week").end, "2026-11-22");
  assert.equal(sessionWindow("2026-11-19", "last-week").start, "2026-11-09");
  assert.equal(sessionWindow("2026-11-19", "next-week").end, "2026-11-29");
  assert.deepEqual(sessionWindow("2026-11-19", "this-month"), {
    range: "this-month",
    start: "2026-11-01",
    end: "2026-11-30",
  });
  const scoped = summarize(
    [
      {
        sortOrder: 1,
        section: "FOUNDATION",
        name: "Foundation",
        timeMinutes: 10,
        completed: true,
        completedDate: "2026-11-01",
        scheduledDate: null,
        trainerLabel: "",
      },
      {
        sortOrder: 11,
        section: "SERVICE",
        name: "Service",
        timeMinutes: 10,
        completed: false,
        completedDate: null,
        scheduledDate: null,
        trainerLabel: "",
      },
      {
        sortOrder: 27,
        section: "PRODUCTION",
        name: "Production",
        timeMinutes: 10,
        completed: false,
        completedDate: null,
        scheduledDate: "2026-11-01",
        trainerLabel: "",
      },
    ],
    { startDate: "2026-11-01", status: "ACTIVE", today: "2026-11-19", path: "SERVICE" },
  );
  assert.equal(scoped.total, 2);
  assert.equal(scoped.completed, 1);
  assert.equal(scoped.percent, 50);
  assert.equal(scoped.overdueCount, 0);
  assert.equal(scoped.sections.map((section) => section.section).join(","), "ORIENTATION,FOUNDATION,SERVICE");
  assert.equal(scoped.sections.find((section) => section.section === "ORIENTATION")?.total, 0);
  assert.equal(scoped.percent, 50);
  const unset = summarize(
    [
      {
        sortOrder: 1,
        section: "FOUNDATION",
        name: "Foundation",
        timeMinutes: 10,
        completed: false,
        completedDate: null,
        scheduledDate: null,
        trainerLabel: "",
      },
      {
        sortOrder: 11,
        section: "SERVICE",
        name: "Service",
        timeMinutes: 10,
        completed: true,
        completedDate: "2026-11-01",
        scheduledDate: null,
        trainerLabel: "",
      },
    ],
    { startDate: "2026-11-01", status: "ACTIVE", today: "2026-11-19", path: null },
  );
  assert.equal(unset.total, 1);
  assert.equal(unset.completed, 0);

  const [stores, modules, trainees, flagged] = await Promise.all([
    prisma.store.count(),
    prisma.module.count(),
    prisma.trainee.count(),
    prisma.module.count({ where: { needsReview: true } }),
  ]);
  assert.equal(stores, 10);
  assert.equal(modules, 72);
  assert.equal(trainees, 24);
  assert.equal(flagged, 2);
  const verifiedLinks = await prisma.module.findMany({ where: { link: { contains: "cours000000000020034" } } });
  assert.equal(verifiedLinks.length, 2);
  assert.ok(verifiedLinks.every((row) => row.linkVerified && !row.needsReview));
  const grilling = await prisma.module.findFirstOrThrow({ where: { language: "en", name: "Grilling" } });
  assert.equal(grilling.needsReview, true);
  assert.equal(grilling.linkVerified, false);
  const mop = verifiedLinks.find((row) => row.language === "en");
  assert.ok(mop);
  await updateModuleTemplate(mop.id, {
    name: mop.name,
    timeLabel: mop.timeLabel,
    videoCount: mop.videoCount === null ? "" : String(mop.videoCount),
    credit: mop.credit ?? "",
    link: mop.link,
    videoTitles: mop.videoTitles,
    note: mop.note,
  });
  const mopAfter = await prisma.module.findUniqueOrThrow({ where: { id: mop.id } });
  assert.equal(mopAfter.linkVerified, true);
  assert.equal(mopAfter.needsReview, false);
  await markModuleLinkOk(grilling.id);
  const grillingMarked = await prisma.module.findUniqueOrThrow({ where: { id: grilling.id } });
  assert.equal(grillingMarked.linkVerified, true);
  assert.equal(grillingMarked.needsReview, false);
  await prisma.module.updateMany({
    where: { sortOrder: grilling.sortOrder, link: grilling.link },
    data: { linkVerified: false, needsReview: true },
  });
  assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: grilling.id } })).needsReview, true);

  const dueRow = await prisma.traineeModule.findFirst({
    where: { completed: false, scheduledDate: { not: null }, trainee: { status: "ACTIVE" } },
  });
  assert.ok(dueRow);
  const dueDate = dueRow.scheduledDate;
  await prisma.traineeModule.update({ where: { id: dueRow.id }, data: { scheduledDate: todayIso() } });
  const board = await getDashboard({ status: "ACTIVE" });
  await prisma.traineeModule.update({ where: { id: dueRow.id }, data: { scheduledDate: dueDate } });
  assert.ok(board.rows.some((row) => row.progress.overdueCount > 0));
  assert.ok(board.rows.some((row) => row.progress.stalled));
  assert.ok(board.stats.dueToday > 0);

  const riley = board.rows.find((row) => row.name === "Riley Sample");
  assert.ok(riley);
  const rileyDetail = await getTrainee(riley.id);
  assert.ok(rileyDetail);
  assert.equal(rileyDetail.path, "SERVICE");
  assert.equal(
    rileyDetail.modules.some((module) => module.section === "PRODUCTION"),
    false,
  );
  const file = await exportTraineeCsv(riley.id);
  assert.ok(file);
  assert.ok(file.csv.includes("Module,Time,Videos,Credit,Date,Trainer,Completed"));
  const preview = await previewImport(file.csv, {
    storeNumber: "05207",
    trainee: "Riley Sample",
    language: "en",
    startDate: "2026-10-27",
    position: "Crew",
  });
  assert.equal(preview.applicable, rileyDetail.modules.length, JSON.stringify(preview.issues));
  assert.equal(preview.issues.length, 0);

  const memberships = await prisma.trainee.findMany({ select: { storeId: true } });
  const perStore = new Map<string, number>();
  for (const membership of memberships) {
    perStore.set(membership.storeId, (perStore.get(membership.storeId) ?? 0) + 1);
  }
  assert.equal(perStore.size, 10);
  for (const count of perStore.values()) {
    assert.ok(count >= 2 && count <= 3);
  }
  const ordered = [
    { position: "General Manager", name: "Zoe" },
    { position: "Crew Trainer", name: "Zoe" },
    { position: "Area Manager", name: "Amy" },
    { position: "Shift Manager", name: "Amy" },
    { position: "Assistant Manager", name: "Amy" },
    { position: "Gen Mgr", name: "Amy" },
    { position: "Crew Trainer", name: "Amy" },
  ].sort(compareTrainers);
  assert.deepEqual(
    ordered.map((person) => `${person.position}:${person.name}`),
    [
      "Crew Trainer:Amy",
      "Crew Trainer:Zoe",
      "Area Manager:Amy",
      "Shift Manager:Amy",
      "Assistant Manager:Amy",
      "Gen Mgr:Amy",
      "General Manager:Zoe",
    ],
  );
  assert.ok(trainerPositionRank("Area Mgr") < trainerPositionRank("Shift Mgr"));

  const parsed = parseDevelopmentReport("Name,Store,Position,Qualified\nPat Example,5207,Crew Trainer,Yes\n");
  assert.equal(parsed.entries[0]?.storeNumber, "05207");
  assert.equal(parsed.entries[0]?.qualified, true);

  const rosterNames = ["Aaa Qualified", "Zed Unqualified", "Keeper Qualified"];
  try {
    await syncDevelopmentReport(
      csvDevelopmentReportSource(`Name,Store,Position,Qualified
Aaa Qualified,05207,Crew Trainer,Yes
Zed Unqualified,05207,Shift Manager,No
`),
    );
    const during = await getTrainee(riley.id);
    assert.ok(during);
    assert.ok(during.trainers.some((trainer) => trainer.name === "Aaa Qualified"));
    assert.equal(
      during.trainers.some((trainer) => trainer.name === "Zed Unqualified"),
      false,
    );
    const crewIndex = during.trainers.findIndex((trainer) => trainer.position === "Crew Trainer");
    const gmIndex = during.trainers.findIndex((trainer) => trainer.position === "General Manager");
    assert.ok(crewIndex >= 0 && gmIndex > crewIndex);
    await syncDevelopmentReport(
      csvDevelopmentReportSource("Name,Store,Position,Qualified\nKeeper Qualified,5207,Area Manager,Yes\n"),
    );
    const after = await getTrainee(riley.id);
    assert.ok(after);
    assert.equal(
      after.trainers.some((trainer) => trainer.name === "Aaa Qualified"),
      false,
    );
    assert.ok(after.trainers.some((trainer) => trainer.name === "Keeper Qualified"));
    const crewNames = after.trainers.filter((trainer) => trainer.position === "Crew Trainer").map((trainer) => trainer.name);
    assert.deepEqual(crewNames, [...crewNames].sort((a, b) => a.localeCompare(b, "en")));
  } finally {
    await prisma.staff.deleteMany({ where: { name: { in: rosterNames } } });
    await prisma.rosterSync.deleteMany();
  }

  const sheet = `Store Number,Trainee,Language,Start Date,Section,Module,Time,Date,Trainer,Completed
05207,Sheet Check Person,EN,2026-10-01,Foundation,Fries,10 min,2026-10-02,Nobody Known,TRUE
05207,Sheet Check Person,EN,2026-10-01,Foundation,  fries ,2 hr,2026-10-03,Nobody Known,FALSE
05207,Sheet Check Person,EN,2026-10-01,Foundation,Not A Real Module,10 min,,Nobody Known,FALSE
`;
  try {
    const preview = await previewImport(sheet, null);
    assert.equal(preview.mode, "bulk");
    assert.equal(preview.trainees, 1);
    assert.equal(preview.applicable, 2);
    assert.equal(preview.unmatched, 1);
    assert.ok(preview.issues.some((issue) => issue.message.includes("Not A Real Module")));
    const first = await commitImport(sheet, null);
    assert.equal(first.created.length, 1);
    const person = await prisma.trainee.findFirst({
      where: { name: "Sheet Check Person" },
      include: { modules: { include: { module: true } } },
    });
    assert.ok(person);
    assert.equal(person.startDate, "2026-10-01");
    const video = person.modules.find((row) => row.module.name === "Fries" && row.module.timeLabel === "10 min");
    const floor = person.modules.find((row) => row.module.name === "Fries" && row.module.timeLabel === "2 hr");
    assert.equal(video?.completed, true);
    assert.equal(video?.scheduledDate, "2026-10-02");
    assert.equal(video?.trainerLabel, "Nobody Known");
    assert.equal(video?.trainerId, null);
    assert.equal(floor?.completed, false);
    assert.equal(floor?.scheduledDate, "2026-10-03");
    const second = await commitImport(sheet, null);
    assert.equal(second.created.length, 0);
    assert.equal(second.updated.length, 1);
    assert.equal(await prisma.trainee.count({ where: { name: "Sheet Check Person" } }), 1);
  } finally {
    await prisma.trainee.deleteMany({ where: { name: "Sheet Check Person" } });
  }

  const rosterCsv = "Name,Store,Position,Qualified\nIdem Trainer,05207,Crew Trainer,Yes\n";
  const staffBefore = await prisma.staff.findMany({
    where: { store: { number: "05207" } },
    select: { id: true, active: true, qualified: true, isTrainer: true },
  });
  try {
    await syncDevelopmentReport(csvDevelopmentReportSource(rosterCsv));
    await syncDevelopmentReport(csvDevelopmentReportSource(rosterCsv));
    assert.equal(await prisma.staff.count({ where: { name: "Idem Trainer" } }), 1);
    const gone = await syncDevelopmentReport(csvDevelopmentReportSource("Name,Store,Position,Qualified\nOther Trainer,05207,Crew Trainer,Yes\n"));
    assert.ok(gone.deactivatedCount >= 1);
    const retired = await prisma.staff.findFirstOrThrow({ where: { name: "Idem Trainer" } });
    assert.equal(retired.active, false);
    assert.equal(retired.qualified, false);
    const report = await getReports({ storeNumbers: ["05207"], entireOrg: false, range: "all" });
    assert.deepEqual(report.selected, ["05207"]);
    assert.equal(report.completion.length, 1);
    assert.equal(report.completionTotal.trainees, report.completion[0].trainees);
    assert.equal(report.moduleRows.filter((row) => row.section === "ORIENTATION").length, 0);
    assert.ok(report.moduleRows.some((row) => row.section === "FOUNDATION" && row.eligible > 0));
    const everyone = report.timeRows.filter((row) => row.kind === "trainee");
    assert.ok(everyone.length > 1);
    const sample = everyone[0].traineeName;
    const named = await getReports({ storeNumbers: ["05207"], entireOrg: false, range: "all", query: sample });
    const namedPeople = named.timeRows.filter((row) => row.kind === "trainee");
    assert.ok(namedPeople.length > 0);
    assert.ok(namedPeople.length < everyone.length);
    assert.ok(namedPeople.every((row) => row.traineeName.toLowerCase().includes(sample.toLowerCase())));
    assert.ok(named.completion.every((row) => row.storeNumber === "05207"));
    const namedCsv = reportCsv("time", named).csv;
    const namedPdf = Buffer.from(reportPdf("time", named).bytes).toString("latin1");
    assert.ok(namedCsv.includes(sample));
    assert.ok(namedPdf.includes(sample));
    assert.ok(namedPdf.includes(`Person: ${sample}`));
    const person = report.peopleChoices.find((item) => item.name === sample);
    assert.ok(person);
    const byId = await getReports({ storeNumbers: ["05207"], entireOrg: false, range: "all", personIds: [person.id] });
    assert.deepEqual(
      byId.timeRows.filter((row) => row.kind === "trainee").map((row) => row.traineeName),
      [sample],
    );
    assert.ok(byId.scheduleRows.length > 0);
    assert.ok(byId.scheduleRows.every((row) => row.traineeName === sample));
    const scheduleCsv = reportCsv("schedule", byId).csv;
    assert.equal(byId.singlePerson, true);
    assert.ok(scheduleCsv.includes("Status"));
    assert.equal(scheduleCsv.includes(";"), false);
    assert.ok(scheduleCsv.includes(byId.detailLines[0]?.moduleName ?? "Module"));
    for (const row of everyone) {
      if (row.traineeName !== sample) assert.equal(scheduleCsv.includes(row.traineeName), false);
    }
    const completedOnly = await getReports({
      storeNumbers: ["05207"],
      entireOrg: false,
      range: "all",
      statuses: ["Completed"],
    });
    const completedCsv = reportCsv("modules", completedOnly).csv;
    assert.equal(completedCsv.includes(";"), false);
    assert.ok(completedCsv.includes("Completed"));
    assert.equal(completedCsv.includes("Not completed"), false);
    const noStatus = reportCsv("modules", await getReports({ storeNumbers: ["05207"], entireOrg: false, range: "all", statuses: [] })).csv;
    assert.equal(noStatus.split("\n").filter((line) => line.trim()).length, 1);
    for (const row of everyone) {
      if (!row.traineeName.toLowerCase().includes(sample.toLowerCase())) assert.equal(namedCsv.includes(row.traineeName), false);
    }
    const modulePick = report.moduleChoices.find((row) => row.section === "FOUNDATION");
    assert.ok(modulePick);
    const onlyModule = await getReports({
      storeNumbers: ["05207"],
      entireOrg: false,
      range: "all",
      moduleSortOrders: [modulePick.sortOrder],
    });
    assert.ok(onlyModule.moduleRows.length >= 1);
    assert.ok(onlyModule.moduleRows.every((row) => row.sortOrder === modulePick.sortOrder));
    const ancient = await getReports({
      storeNumbers: ["05207"],
      entireOrg: false,
      range: "custom",
      from: "1990-01-01",
      to: "1990-01-02",
    });
    assert.equal(ancient.timeRows.filter((row) => row.kind === "trainee").length, 0);
    const cleared = await getReports({ storeNumbers: [], entireOrg: false, none: true, range: "all" });
    assert.deepEqual(cleared.selected, []);
    assert.equal(cleared.completion.length, 0);
    assert.equal(cleared.timeRows.filter((row) => row.kind === "trainee").length, 0);
    const storeOnly = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
    const createdId = await createTrainee({
      name: "Second Path Check",
      storeId: storeOnly.id,
      startDate: "2026-11-01",
      language: "en",
      position: "",
      path: "SERVICE",
    });
    await assert.rejects(() => addSecondPath(createdId));
    await prisma.traineeModule.updateMany({
      where: { traineeId: createdId, module: { section: { in: ["FOUNDATION", "SERVICE"] } } },
      data: { completed: true, completedDate: "2026-11-02" },
    });
    const completedBefore = await prisma.traineeModule.count({ where: { traineeId: createdId, completed: true } });
    const removed = await prisma.traineeModule.findFirstOrThrow({
      where: { traineeId: createdId, module: { section: "PRODUCTION" } },
    });
    await prisma.traineeModule.delete({ where: { id: removed.id } });
    const moduleCount = await prisma.traineeModule.count({ where: { traineeId: createdId } });
    await addSecondPath(createdId);
    assert.equal(await prisma.traineeModule.count({ where: { traineeId: createdId } }), moduleCount + 1);
    assert.equal(await prisma.traineeModule.count({ where: { traineeId: createdId, completed: true } }), completedBefore);
    const restored = await prisma.traineeModule.findFirstOrThrow({
      where: { traineeId: createdId, moduleId: removed.moduleId },
    });
    assert.equal(restored.completed, false);
    assert.equal(restored.completedDate, null);
    const enrollments = await prisma.traineePath.findMany({ where: { traineeId: createdId } });
    assert.equal(enrollments.length, 2);
    assert.ok(enrollments.find((row) => row.path === "SERVICE")?.completedOn);
    assert.equal(enrollments.find((row) => row.path === "PRODUCTION")?.completedOn, null);
    const after = await getTrainee(createdId);
    assert.equal(after?.secondPath, "PRODUCTION");
    assert.equal(after?.scheduleComplete, false);
    assert.ok(after?.firstPathCompletedOn);
    assert.equal(after?.modules.some((module) => module.section === "PRODUCTION"), true);
    assert.equal(after?.modules.some((module) => module.section === "SERVICE"), false);
    assert.equal(after?.modules.some((module) => module.section === "FOUNDATION"), true);
    assert.equal(await prisma.traineeModule.count({ where: { traineeId: createdId, completed: true, module: { section: "SERVICE" } } }) > 0, true);
    const service = after?.enrollments.find((row) => row.path === "SERVICE");
    const production = after?.enrollments.find((row) => row.path === "PRODUCTION");
    assert.equal(service?.progress.percent, 100);
    assert.equal(service?.history, true);
    assert.equal(production?.history, false);
    assert.equal(production?.progress.completed, 0);
    assert.ok((production?.progress.total ?? 0) > 0);
    await prisma.traineePath.update({
      where: { traineeId_path: { traineeId: createdId, path: "SERVICE" } },
      data: { completedOn: "2026-11-15" },
    });
    const timeCsv = reportCsv(
      "time",
      await getReports({ storeNumbers: [storeOnly.number], entireOrg: false, range: "all" }),
    ).csv;
    const header = timeCsv.split("\n")[0] ?? "";
    assert.ok(header.includes("Foundation Completed"));
    assert.ok(header.includes("Path Completed"));
    assert.ok(header.includes("Service Completed"));
    assert.ok(header.includes("Production Completed"));
    const line = timeCsv.split("\n").find((row) => row.includes("Second Path Check"));
    assert.ok(line);
    assert.ok(line.includes("Nov 15, 2026"));
    assert.ok(line.includes("—"));
  } finally {
    await prisma.trainee.deleteMany({ where: { name: "Second Path Check" } });
    await prisma.staff.deleteMany({ where: { name: { in: ["Idem Trainer", "Other Trainer"] } } });
    for (const person of staffBefore) {
      await prisma.staff.update({
        where: { id: person.id },
        data: { active: person.active, qualified: person.qualified, isTrainer: person.isTrainer },
      });
    }
    await prisma.rosterSync.deleteMany();
  }

  const storeA = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
  const storeB = await prisma.store.findUniqueOrThrow({ where: { number: "07276" } });
  const traineeB = await prisma.trainee.findFirstOrThrow({ where: { storeId: storeB.id } });
  try {
    const hidden = await getTrainee(traineeB.id, { role: "store", storeId: storeA.id, storeNumber: "05207" });
    assert.equal(hidden, null);
    const shown = await getTrainee(traineeB.id, { role: "store", storeId: storeB.id, storeNumber: "07276" });
    assert.equal(shown?.id, traineeB.id);
    await assert.rejects(() => deleteTrainee(traineeB.id, { role: "store", storeId: storeA.id, storeNumber: "05207" }));
    assert.ok(await prisma.trainee.findUnique({ where: { id: traineeB.id } }));
    const versionBefore = storeA.sessionVersion;
    await setStorePassword(storeA.id, "restaurant-pass-1", "restaurant-pass-1");
    const withPassword = await prisma.store.findUniqueOrThrow({ where: { id: storeA.id } });
    assert.ok(withPassword.passwordHash);
    assert.equal(withPassword.passwordHash?.includes("restaurant-pass-1"), false);
    assert.ok(withPassword.sessionVersion > versionBefore);
    const signedIn = await matchLogin("restaurant-pass-1");
    assert.equal(signedIn?.role, "user");
    if (signedIn?.role === "user") {
      const account = await prisma.appUser.findUnique({ where: { id: signedIn.userId }, include: { stores: true } });
      assert.equal(account?.role, "USER");
      assert.equal(account?.login, storeA.number);
      assert.equal(account?.stores[0]?.storeId, storeA.id);
    }
    await assert.rejects(() => setStorePassword(storeB.id, "restaurant-pass-1", "restaurant-pass-1"));
    await assert.rejects(() => setStorePassword(storeA.id, process.env.APP_PASSWORD ?? "", process.env.APP_PASSWORD ?? ""));
    await setStorePassword(storeA.id, "a", "a");
    const shortLogin = await matchLogin("a");
    assert.equal(shortLogin?.role, "user");
    await assert.rejects(() => setStorePassword(storeA.id, "", ""));
    await setStorePassword(storeA.id, "restaurant-pass-2", "restaurant-pass-2");
    const rotated = await prisma.store.findUniqueOrThrow({ where: { id: storeA.id } });
    assert.ok(rotated.sessionVersion > withPassword.sessionVersion);
    assert.equal(await matchLogin("restaurant-pass-1"), null);
    await prisma.ownerAccount.update({ where: { id: "owner" }, data: { passwordHash: null, sessionVersion: 1 } });
    const adminLogin = await matchLogin(process.env.APP_PASSWORD ?? "");
    assert.equal(adminLogin?.role, "owner");
    assert.equal(adminSections({ role: "admin", permissions: roleDefaults("ADMIN") }).some((link) => link.href === "/admin/access" || link.label === "Store Passwords"), false);
    assert.equal(offersPasswordReset("USER"), false);
    assert.equal(offersPasswordReset("MANAGER"), true);
    assert.equal(offersPasswordReset("SUPERVISOR"), true);
    assert.equal(offersPasswordReset("ADMIN"), true);
    assert.equal(roleDefaults("USER").sign_off, true);
    assert.equal(roleDefaults("USER").schedule, false);
    assert.equal(roleDefaults("MANAGER").schedule, true);
    assert.equal(roleDefaults("MANAGER").reports, true);
    assert.equal(roleDefaults("MANAGER").users, false);
    assert.equal(roleDefaults("SUPERVISOR").users, true);
    assert.equal(roleDefaults("SUPERVISOR").view_stores, true);
    assert.equal(roleDefaults("SUPERVISOR").modules, false);
    assert.equal(roleDefaults("ADMIN").store_logins, true);
    assert.equal(roleDefaults("USER").view_employee_roster, false);
    assert.equal(roleDefaults("MANAGER").view_employee_roster, true);
    assert.equal(roleDefaults("SUPERVISOR").view_employee_roster, true);
    assert.equal(roleDefaults("ADMIN").view_employee_roster, true);
    const rosterManager = {
      role: "manager" as const,
      userId: "roster-manager",
      name: "Roster Manager",
      storeId: storeA.id,
      storeNumber: storeA.number,
      permissions: roleDefaults("MANAGER"),
    };
    const rosterSupervisor = {
      role: "supervisor" as const,
      userId: "roster-supervisor",
      name: "Roster Supervisor",
      storeIds: [storeA.id, storeB.id],
      storeNumbers: [storeA.number, storeB.number],
      permissions: roleDefaults("SUPERVISOR"),
    };
    const rosterUser = {
      role: "user" as const,
      userId: "roster-user",
      name: "Roster User",
      storeId: storeA.id,
      storeNumber: storeA.number,
      permissions: roleDefaults("USER"),
    };
    const rosterStore = { role: "store" as const, storeId: storeA.id, storeNumber: storeA.number, permissions: roleDefaults("USER") };
    assert.equal(canViewEmployeeRoster(rosterManager), true);
    assert.equal(canViewEmployeeRoster(rosterSupervisor), true);
    assert.equal(canViewEmployeeRoster({ role: "owner", permissions: roleDefaults("ADMIN") }), true);
    assert.equal(canViewEmployeeRoster(rosterUser), false);
    assert.equal(canViewEmployeeRoster(rosterStore), false);
    assert.equal(canOpenAdmin(rosterManager), false);
    assert.equal(canOpenAdmin(rosterSupervisor), true);
    assert.equal(showEmployeeRosterLink(rosterManager), true);
    assert.equal(showEmployeeRosterLink(rosterSupervisor), false);
    assert.equal(showEmployeeRosterLink({ role: "admin", permissions: roleDefaults("ADMIN") }), false);
    assert.equal(adminSections(rosterManager).some((link) => link.href === "/admin/employees"), true);
    assert.equal(adminSections(rosterManager).some((link) => link.href === "/admin/users"), false);
    assert.equal(adminSections(rosterSupervisor).some((link) => link.href === "/admin/employees"), true);
    assert.equal(adminSections(rosterSupervisor).some((link) => link.href === "/admin/modules"), false);
    const rosterName = "Roster Read Only";
    await prisma.employee.deleteMany({ where: { name: rosterName } });
    await prisma.employee.create({ data: { storeId: storeA.id, name: rosterName, position: "Crew", source: "manual", active: true } });
    await prisma.employee.create({ data: { storeId: storeB.id, name: rosterName, position: "Crew", source: "manual", active: true } });
    const managerRows = await listEmployees(rosterManager);
    assert.deepEqual(
      managerRows.filter((row) => row.name === rosterName).map((row) => row.store.number),
      [storeA.number],
    );
    const supervisorRows = await listEmployees(rosterSupervisor);
    assert.deepEqual(
      supervisorRows.filter((row) => row.name === rosterName).map((row) => row.store.number).sort(),
      [storeA.number, storeB.number].sort(),
    );
    await assert.rejects(() => addEmployee({ storeId: storeA.id, name: "Roster Blocked", position: "Crew" }, rosterManager));
    assert.equal(await prisma.employee.count({ where: { name: "Roster Blocked" } }), 0);
    await prisma.employee.deleteMany({ where: { name: rosterName } });
    const granted = effectivePermissions("USER", { schedule: true });
    assert.equal(granted.schedule, true);
    assert.deepEqual(overridesFor("USER", granted), { schedule: true });
    const supervisor = {
      role: "supervisor" as const,
      userId: "supervisor-check",
      name: "Supervisor Check",
      storeIds: [storeA.id],
      storeNumbers: [storeA.number],
      permissions: roleDefaults("SUPERVISOR"),
    };
    const managerId = await saveAppUser(
      supervisor,
      {
        name: "Manager Check",
        login: "manager-check",
        password: "manager-pass-check",
        confirm: "manager-pass-check",
        role: "MANAGER",
        storeIds: [storeA.id],
        active: true,
        permissions: { ...roleDefaults("MANAGER"), users: true, modules: true },
      },
      CODE_ROLE_DEFAULTS,
    );
    const manager = await prisma.appUser.findUniqueOrThrow({ where: { id: managerId } });
    const managerPermissions = effectivePermissions("MANAGER", manager.permissionOverrides, CODE_ROLE_DEFAULTS);
    assert.equal(managerPermissions.users, false);
    assert.equal(managerPermissions.modules, false);
    assert.equal(managerPermissions.schedule, true);
    await assert.rejects(() =>
      saveAppUser(
        supervisor,
        {
          name: "Admin Check",
          login: "admin-check-user",
          password: "admin-pass-check",
          confirm: "admin-pass-check",
          role: "ADMIN",
          storeIds: [],
          active: true,
          permissions: roleDefaults("ADMIN"),
        },
        CODE_ROLE_DEFAULTS,
      ),
    );
    const onlyAdmin = await saveAppUser(
      { role: "admin", permissions: roleDefaults("ADMIN") },
      {
        name: "Only Admin",
        login: "only-admin-check",
        password: "only-admin-pass",
        confirm: "only-admin-pass",
        role: "ADMIN",
        storeIds: [],
        active: true,
        permissions: roleDefaults("ADMIN"),
      },
      CODE_ROLE_DEFAULTS,
    );
    await assert.rejects(() =>
      saveAppUser(
        { role: "admin", permissions: roleDefaults("ADMIN") },
        {
          id: onlyAdmin,
          name: "Only Admin",
          login: "only-admin-check",
          password: "",
          confirm: "",
          role: "USER",
          storeIds: [storeA.id],
          active: false,
          permissions: roleDefaults("USER"),
        },
        CODE_ROLE_DEFAULTS,
      ),
    );
    await saveAppUser(
      { role: "owner", permissions: roleDefaults("ADMIN") },
      {
        id: onlyAdmin,
        name: "Owner Edited Admin",
        login: "only-admin-check",
        password: "",
        confirm: "",
        role: "ADMIN",
        storeIds: [],
        active: true,
        permissions: roleDefaults("ADMIN"),
      },
      CODE_ROLE_DEFAULTS,
    );
    assert.equal((await prisma.appUser.findUniqueOrThrow({ where: { id: onlyAdmin } })).name, "Owner Edited Admin");
    await assert.rejects(() =>
      saveAppUser(
        { role: "admin", permissions: roleDefaults("ADMIN") },
        {
          name: "Not An Owner",
          login: "not-an-owner",
          password: "not-owner-pass",
          confirm: "not-owner-pass",
          role: "OWNER",
          storeIds: [],
          active: true,
          permissions: roleDefaults("ADMIN"),
        },
        CODE_ROLE_DEFAULTS,
      ),
    );
    const userId = await saveAppUser(
      { role: "admin", permissions: roleDefaults("ADMIN") },
      {
        name: "User Check",
        login: "user-check-login",
        password: "user-pass-check",
        confirm: "user-pass-check",
        role: "USER",
        storeIds: [storeA.id],
        active: true,
        permissions: roleDefaults("USER"),
      },
      CODE_ROLE_DEFAULTS,
    );
    await assert.rejects(() => resetAppUserPassword({ role: "admin", permissions: roleDefaults("ADMIN") }, userId, "user-pass-next", "user-pass-next"));
    await resetAppUserPassword({ role: "owner", permissions: roleDefaults("ADMIN") }, managerId, "manager-pass-reset", "manager-pass-reset");
    assert.equal((await matchUserLogin("manager-check", "manager-pass-reset"))?.userId, managerId);
    await assert.rejects(() => changeOwnerPassword({ role: "admin", permissions: roleDefaults("ADMIN") }, process.env.APP_PASSWORD ?? "", "owner-pass-next", "owner-pass-next"));
    const ownerVersion = await changeOwnerPassword({ role: "owner" }, process.env.APP_PASSWORD ?? "", "owner-pass-next", "owner-pass-next");
    assert.equal((await matchLogin("owner-pass-next"))?.role, "owner");
    assert.equal(await matchLogin(process.env.APP_PASSWORD ?? ""), null);
    assert.ok(ownerVersion > 1);
    const stored = await prisma.ownerAccount.findUniqueOrThrow({ where: { id: "owner" } });
    assert.equal(stored.passwordHash?.includes("owner-pass-next"), false);
    await prisma.ownerAccount.update({ where: { id: "owner" }, data: { passwordHash: null, sessionVersion: 1 } });
    assert.equal((await matchLogin(process.env.APP_PASSWORD ?? ""))?.role, "owner");
    const row = await prisma.traineeModule.findFirst({ where: { traineeId: traineeB.id } });
    assert.ok(row);
    await assert.rejects(() =>
      updateProgress(
        {
          traineeModuleId: row.id,
          scheduledDate: row.scheduledDate === "2099-01-01" ? "2099-01-02" : "2099-01-01",
          trainerValue: "",
          completed: row.completed,
          completedDate: row.completedDate ?? "",
          notes: row.notes,
        },
        { role: "user", userId: "user-check", name: "User Check", storeId: storeB.id, storeNumber: storeB.number, permissions: roleDefaults("USER") },
      ),
    );
  } finally {
    await prisma.appUser.deleteMany({
      where: { login: { in: [storeA.number, storeB.number, "manager-check", "admin-check-user", "only-admin-check", "user-check-login", "not-an-owner"] } },
    });
    await prisma.store.update({ where: { id: storeA.id }, data: { passwordHash: null } });
    await prisma.store.update({ where: { id: storeB.id }, data: { passwordHash: null } });
    await prisma.ownerAccount.update({ where: { id: "owner" }, data: { passwordHash: null, sessionVersion: 1 } });
  }

  const todaySessions = await getScheduledSessions({ range: "today" });
  assert.ok(todaySessions.rows.every((row) => row.date === todaySessions.today));
  assert.ok(board.stats.needsPath > 0);

  const sortBefore = await prisma.module.findMany({ select: { id: true, sortOrder: true } });
  const foundation = await prisma.module.findMany({
    where: { language: "en", section: "FOUNDATION", archived: false },
    orderBy: { sortOrder: "asc" },
  });
  const moved = foundation[1];
  try {
    await moveCatalogModule(moved.id, "up");
    assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: moved.id } })).sortOrder, foundation[0].sortOrder);
    await moveCatalogModule(moved.id, "down");
    assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: moved.id } })).sortOrder, moved.sortOrder);

    const fresh = await addCatalogModule({
      section: "SERVICE",
      nameEn: "Delete Check Module",
      nameEs: "Modulo para borrar",
      timeLabel: "5 min",
      videoCount: "",
      credit: "",
      link: "",
      videoTitles: "",
      note: "",
    });
    const enTrainees = await prisma.trainee.count({ where: { language: "en" } });
    assert.equal(await prisma.traineeModule.count({ where: { moduleId: fresh.enId } }), enTrainees);
    assert.equal(await removeCatalogModule(fresh.enId), "deleted");
    assert.equal(await prisma.module.count({ where: { id: { in: [fresh.enId, fresh.esId] } } }), 0);

    const kept = await addCatalogModule({
      section: "PRODUCTION",
      nameEn: "Archive Check Module",
      nameEs: "Modulo para archivar",
      timeLabel: "5 min",
      videoCount: "",
      credit: "",
      link: "",
      videoTitles: "",
      note: "",
    });
    const history = await prisma.traineeModule.findFirstOrThrow({ where: { moduleId: kept.enId } });
    await prisma.traineeModule.update({
      where: { id: history.id },
      data: { completed: true, completedDate: "2026-11-01" },
    });
    assert.equal(await removeCatalogModule(kept.enId), "archived");
    assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: kept.enId } })).archived, true);
    assert.ok(await prisma.traineeModule.findUnique({ where: { id: history.id } }));
    const hidden = await getTrainee(history.traineeId);
    assert.equal(hidden?.modules.some((module) => module.name === "Archive Check Module"), false);

    const locked = await addCatalogModule({
      section: "ORIENTATION",
      nameEn: "Lock Check",
      nameEs: "Chequeo manual",
      timeLabel: "5 min",
      videoCount: "1",
      credit: "",
      link: "https://campus.example/a",
      videoTitles: "Intro",
      note: "",
    });
    await updateModuleTemplate(locked.esId, {
      name: "Chequeo a mano",
      timeLabel: "5 min",
      videoCount: "1",
      credit: "",
      link: "https://campus.example/es",
      videoTitles: "Inicio",
      note: "",
    });
    await updateModuleTemplate(locked.enId, {
      name: "Lock Check Updated",
      timeLabel: "12 min",
      videoCount: "2",
      credit: "Auto",
      link: "https://campus.example/b",
      videoTitles: "Intro revised",
      note: "Keep Spanish",
    });
    const lockedEs = await prisma.module.findUniqueOrThrow({ where: { id: locked.esId } });
    assert.equal(lockedEs.name, "Chequeo a mano");
    assert.equal(lockedEs.videoTitles, "Inicio");
    assert.equal(lockedEs.manualTranslation, true);
    assert.equal(lockedEs.timeLabel, "12 min");
    assert.equal(lockedEs.videoCount, 2);
    assert.equal(lockedEs.credit, "Auto");
    assert.equal(lockedEs.link, "https://campus.example/es");
    assert.equal(lockedEs.section, "ORIENTATION");

    const shared = await addCatalogModule({
      section: "ORIENTATION",
      nameEn: "Link Copy",
      nameEs: "Enlace copia",
      timeLabel: "5 min",
      videoCount: "",
      credit: "",
      link: "https://campus.example/shared",
      videoTitles: "",
      note: "",
    });
    await updateModuleTemplate(shared.enId, {
      name: "Link Copy",
      timeLabel: "5 min",
      videoCount: "",
      credit: "",
      link: "https://campus.example/shared-new",
      videoTitles: "",
      note: "",
    });
    const sharedEs = await prisma.module.findUniqueOrThrow({ where: { id: shared.esId } });
    assert.equal(sharedEs.link, "https://campus.example/shared-new");
    assert.equal(sharedEs.name, "Enlace copia");

    const driveKeep = await addCatalogModule({
      section: "ORIENTATION",
      nameEn: "Drive Keep",
      nameEs: "Video en espanol",
      timeLabel: "5 min",
      videoCount: "1",
      credit: "",
      link: "https://drive.google.com/file/d/sharedVid/view",
      videoTitles: "",
      note: "",
    });
    await updateModuleTemplate(driveKeep.enId, {
      name: "Drive Keep",
      timeLabel: "5 min",
      videoCount: "1",
      credit: "",
      link: "https://drive.google.com/file/d/changedVid/view",
      videoTitles: "",
      note: "",
    });
    const driveEs = await prisma.module.findUniqueOrThrow({ where: { id: driveKeep.esId } });
    assert.equal(driveEs.link, "https://drive.google.com/file/d/sharedVid/view");
    await prisma.module.update({
      where: { id: driveKeep.enId },
      data: { link: "https://drive.google.com/file/d/sameVid/view?usp=sharing", linkVerified: false, needsReview: true },
    });
    await prisma.module.update({
      where: { id: driveKeep.esId },
      data: { link: "https://drive.google.com/file/u/0/d/sameVid/view", linkVerified: false, needsReview: true },
    });
    await markModuleLinkOk(driveKeep.enId);
    assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: driveKeep.enId } })).linkVerified, true);
    assert.equal((await prisma.module.findUniqueOrThrow({ where: { id: driveKeep.esId } })).linkVerified, false);

    const sectionMove = await addCatalogModule({
      section: "FOUNDATION",
      nameEn: "Section Move",
      nameEs: "Mover seccion",
      timeLabel: "5 min",
      videoCount: "",
      credit: "",
      link: "",
      videoTitles: "",
      note: "",
    });
    const sectionStore = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
    const serviceTraineeId = await createTrainee({
      name: "Section Service Check",
      storeId: sectionStore.id,
      startDate: "2026-11-01",
      language: "en",
      position: "",
      path: "SERVICE",
    });
    const productionTraineeId = await createTrainee({
      name: "Section Production Check",
      storeId: sectionStore.id,
      startDate: "2026-11-01",
      language: "en",
      position: "",
      path: "PRODUCTION",
    });
    const serviceRow = await prisma.traineeModule.findFirstOrThrow({
      where: { traineeId: serviceTraineeId, moduleId: sectionMove.enId },
    });
    await prisma.traineeModule.update({
      where: { id: serviceRow.id },
      data: { completed: true, completedDate: "2026-11-02" },
    });
    const productionBefore = await getTrainee(productionTraineeId);
    assert.equal(productionBefore?.modules.some((module) => module.name === "Section Move"), true);
    await moveCatalogModuleToSection(sectionMove.enId, "SERVICE");
    const movedEn = await prisma.module.findUniqueOrThrow({ where: { id: sectionMove.enId } });
    const movedEs = await prisma.module.findUniqueOrThrow({ where: { id: sectionMove.esId } });
    const serviceOrders = await prisma.module.findMany({ where: { language: "en", section: "SERVICE" }, select: { sortOrder: true } });
    assert.equal(movedEn.section, "SERVICE");
    assert.equal(movedEs.section, "SERVICE");
    assert.equal(movedEs.sectionLabel, "Servicio");
    assert.equal(movedEn.sortOrder, movedEs.sortOrder);
    assert.equal(movedEn.sortOrder, Math.max(...serviceOrders.map((row) => row.sortOrder)));
    const keptRow = await prisma.traineeModule.findUniqueOrThrow({ where: { id: serviceRow.id } });
    assert.equal(keptRow.completed, true);
    assert.equal(keptRow.completedDate, "2026-11-02");
    const serviceAfter = await getTrainee(serviceTraineeId);
    const productionAfter = await getTrainee(productionTraineeId);
    const serviceModule = serviceAfter?.modules.find((module) => module.name === "Section Move");
    assert.equal(serviceModule?.section, "SERVICE");
    assert.equal(serviceModule?.completed, true);
    assert.equal(productionAfter?.modules.some((module) => module.name === "Section Move"), false);
    assert.equal(productionAfter?.progress.total, (productionBefore?.progress.total ?? 0) - 1);
  } finally {
    await prisma.trainee.deleteMany({
      where: { name: { in: ["Section Service Check", "Section Production Check"] } },
    });
    await prisma.traineeModule.deleteMany({
      where: {
        module: {
          name: {
            in: [
              "Delete Check Module",
              "Modulo para borrar",
              "Archive Check Module",
              "Modulo para archivar",
              "Lock Check",
              "Lock Check Updated",
              "Chequeo manual",
              "Chequeo a mano",
              "Link Copy",
              "Enlace copia",
              "Section Move",
              "Mover seccion",
              "Drive Keep",
              "Video en espanol",
            ],
          },
        },
      },
    });
    await prisma.module.deleteMany({
      where: {
        name: {
          in: [
            "Delete Check Module",
            "Modulo para borrar",
            "Archive Check Module",
            "Modulo para archivar",
            "Lock Check",
            "Lock Check Updated",
            "Chequeo manual",
            "Chequeo a mano",
            "Link Copy",
            "Enlace copia",
            "Section Move",
            "Mover seccion",
            "Drive Keep",
            "Video en espanol",
          ],
        },
      },
    });
    for (const row of sortBefore) {
      await prisma.module.update({ where: { id: row.id }, data: { sortOrder: row.sortOrder + 100000 } });
    }
    for (const row of sortBefore) {
      await prisma.module.update({ where: { id: row.id }, data: { sortOrder: row.sortOrder } });
    }
  }

  assert.equal(mondayOf("2026-11-20"), "2026-11-16");
  assert.equal(dueWeekLabel("2026-11-30"), "Week of Mon 11/30");
  assert.equal(boardWeekLabel("2026-12-14"), "Week of Mon 12/14 – Sun 12/20");
  assert.equal(boardWeekLabel("2026-12-16"), "Week of Mon 12/14 – Sun 12/20");
  assert.equal(nextWeek("2026-11-30"), "2026-12-07");
  assert.deepEqual(
    weekChoices("2026-11-30", 1, 4).map((choice) => choice.value),
    ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"],
  );
  assert.equal(weekLabel("2026-11-23"), "Week of 11/23-11/29");
  assert.equal(weekLabel("2026-11-30"), "Week of 11/30-12/06");
  assert.equal(parseWeekLabel("Week of 11/30-12/06"), "2026-11-30");
  assert.equal(convertHours("2+2").hours, "4");
  assert.equal(convertHours("2.0").hours, "2");
  assert.equal(convertHours("0.5").hours, "0.5");
  assert.equal(convertHours("11").converted, false);
  assert.equal(convertHours("Meet Rosa").converted, false);
  assert.equal(preferredWeek("2026-11-16", ["2026-11-30", "2026-11-23"]), "2026-11-23");
  assert.equal(preferredWeek("2026-11-23", ["2026-11-23", "2026-11-30"]), "2026-11-23");
  assert.equal(preferredWeek("2026-12-07", ["2026-11-23", "2026-11-30"]), "2026-11-30");
  assert.equal(preferredWeek("2026-11-16", []), "2026-11-16");
  assert.deepEqual(sortTaskLabels(["Verification by Supervisor", "inventory", "Cash Audit", "ITS Training"]), [
    "Cash Audit",
    "inventory",
    "ITS Training",
    "Verification by Supervisor",
  ]);
  assert.equal(developmentDurationLabel("2"), "2 Hours");
  assert.equal(developmentDurationLabel("1"), "1 Hour");
  assert.equal(developmentDurationLabel("0.5"), "30 Minutes");
  assert.equal(developmentDurationLabel("1.5"), "1 Hour 30 Minutes");
  assert.equal(developmentDurationLabel(""), "");
  assert.equal(developmentHours("2+2"), 4);
  assert.equal(developmentHours("3"), 3);
  assert.equal(formatHourTotal(4), "4");
  assert.equal(roleDefaults("USER").view_development, false);
  assert.equal(roleDefaults("MANAGER").view_development, true);
  for (const role of ["USER", "MANAGER", "SUPERVISOR"] as const) {
    assert.equal(roleDefaults(role).view_crew_trainer_training, false);
    assert.equal(roleDefaults(role).view_manager_training, false);
  }
  assert.equal(roleDefaults("ADMIN").view_crew_trainer_training, true);
  assert.equal(roleDefaults("ADMIN").view_manager_training, true);
  assert.equal(allows({ role: "owner" }, "view_crew_trainer_training"), true);
  assert.equal(allows({ role: "owner" }, "view_manager_training"), true);
  assert.equal(allows({ role: "store", storeId: "s", storeNumber: "05207" }, "view_crew_trainer_training"), false);
  assert.equal(allows({ role: "store", storeId: "s", storeNumber: "05207" }, "view_manager_training"), false);
  assert.equal(
    allows(
      { role: "manager", userId: "m", name: "M", storeId: "s", storeNumber: "05207", permissions: { ...roleDefaults("MANAGER"), view_manager_training: true } },
      "view_manager_training",
    ),
    true,
  );
  assert.ok(PERMISSIONS.some((item) => item.key === "view_crew_trainer_training" && item.adminGrant === false));
  assert.ok(PERMISSIONS.some((item) => item.key === "view_manager_training" && item.adminGrant === false));
  const trainingUser = {
    role: "user" as const,
    userId: "training-user",
    name: "Training User",
    storeId: "s",
    storeNumber: "05207",
    permissions: roleDefaults("USER"),
  };
  await assert.rejects(() => requirePermission("view_crew_trainer_training", trainingUser));
  await assert.rejects(() => requirePermission("view_manager_training", trainingUser));
  await requirePermission("view_crew_trainer_training", { role: "admin", permissions: roleDefaults("ADMIN") });
  await requirePermission("view_manager_training", {
    role: "supervisor",
    userId: "training-supervisor",
    name: "Training Supervisor",
    storeIds: ["s"],
    storeNumbers: ["05207"],
    permissions: { ...roleDefaults("SUPERVISOR"), view_manager_training: true },
  });
  const crewKinds = [...new Set(loadModuleSeeds().map((seed) => seed.kind))].sort();
  assert.deepEqual(crewKinds, ["app", "campus", "floor"]);
  const scheduleUser = {
    role: "user" as const,
    userId: "schedule-user",
    name: "Schedule User",
    storeId: "store",
    storeNumber: "05207",
    permissions: roleDefaults("USER"),
  };
  const scheduleManager = {
    role: "manager" as const,
    userId: "schedule-manager",
    name: "Schedule Manager",
    storeId: "store",
    storeNumber: "05207",
    permissions: roleDefaults("MANAGER"),
  };
  assert.deepEqual(
    scheduleTypeOptions(scheduleUser).map((option) => option.value),
    ["all", "crew"],
  );
  assert.deepEqual(
    scheduleTypeOptions(scheduleManager).map((option) => option.value),
    ["all", "crew", "development"],
  );
  assert.deepEqual(
    scheduleTypeOptions({ role: "admin", permissions: roleDefaults("ADMIN") }).map((option) => option.label),
    ["All", "Crew Training", "Crew Trainer Training", "Manager Training", "Manager Development"],
  );
  assert.deepEqual(
    reportTypeOptions(scheduleUser).map((option) => option.value),
    ["crew"],
  );
  assert.deepEqual(
    reportTypeOptions({ role: "admin", permissions: roleDefaults("ADMIN") }).map((option) => option.value),
    ["crew", "crew-trainer", "manager-training", "development"],
  );
  assert.equal(scheduleTypeOptions(scheduleUser).some((option) => option.value === "development"), false);
  assert.equal(scheduleTypeOptions(scheduleUser).some((option) => option.value === "campus"), false);
  const scheduleSections = scheduleTypeSections([
    { kind: "development", itemType: "Development", name: "Hours" },
    { kind: "floor", itemType: "Crew Training", name: "Fries" },
    { kind: "floor", name: "Lobby" },
    { kind: "app", itemType: "Manager Training", name: "Shift" },
    { kind: "floor", itemType: "Crew Trainer Training", name: "Coach" },
  ]);
  assert.deepEqual(
    scheduleSections.map((section) => section.label),
    ["Crew Training", "Crew Trainer Training", "Manager Training", "Manager Development"],
  );
  assert.deepEqual(
    scheduleSections[0].sessions.map((row) => row.name),
    ["Fries", "Lobby"],
  );
  assert.deepEqual(scheduleTypeSections([{ kind: "development", itemType: "Development" }]).map((section) => section.id), ["development"]);
  assert.deepEqual(scheduleTypeSections([]), []);
  assert.equal(scheduleShowsTrainer(undefined), false);
  assert.equal(scheduleShowsTrainer("crew"), false);
  assert.equal(scheduleShowsTrainer("development"), false);
  assert.equal(
    schedulePeopleCount([
      { traineeId: "ada" },
      { traineeId: "ada" },
      { traineeId: "bea" },
      { traineeId: "open:blank" },
      { traineeId: "  " },
    ]),
    2,
  );
  assert.equal(schedulePeopleLabel("crew", 1), "1 Trainee");
  assert.equal(schedulePeopleLabel("crew-trainer", 4), "4 Trainees");
  assert.equal(schedulePeopleLabel("manager-training", 1), "1 Manager");
  assert.equal(schedulePeopleLabel("development", 13), "13 Managers");
  assert.equal(developmentScheduleHref({ date: "2026-12-02", storeNumber: "05207", name: "Ada Lane" }, false), undefined);
  assert.equal(
    developmentScheduleHref({ date: "2026-12-02", storeNumber: "05207", name: "Ada Lane" }, true),
    "/development?date=2026-12-02&store=05207&q=Ada%20Lane",
  );
  assert.equal(roleDefaults("MANAGER").edit_development, false);
  assert.equal(roleDefaults("ADMIN").edit_development, true);
  const developmentStore = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
  const developmentPerson = await prisma.staff.create({
    data: { storeId: developmentStore.id, name: "Development Check", position: "Shift Mgr", qualified: true, isTrainer: true },
  });
  try {
    const first = await importDevelopmentRows([
      { storeNumber: "05207", name: "Development Check", hours: "2+2", comments: "Inventory", weekStart: "2026-11-23" },
    ]);
    assert.equal(first.entries, 1);
    assert.equal(first.unmatched.length, 0);
    const again = await importDevelopmentRows([
      { storeNumber: "05207", name: "Development Check", hours: "2+2", comments: "Inventory", weekStart: "2026-11-23" },
    ]);
    assert.equal(again.entries, 1);
    assert.equal(await prisma.developmentEntry.count({ where: { staffId: developmentPerson.id } }), 1);
    await importDevelopmentRows([
      { storeNumber: "05207", name: "Development Check", hours: "1", comments: "Scheduling", weekStart: "2026-11-23" },
    ]);
    assert.equal(await prisma.developmentEntry.count({ where: { staffId: developmentPerson.id } }), 2);
    const due = nextWeek(mondayOf(todayIso()));
    await addDevelopmentWork({
      staffId: developmentPerson.id,
      weekStart: due,
      hours: "1",
      trainingNeeded: "",
      comments: "First Activity",
      weeks: 1,
    });
    await addDevelopmentWork({
      staffId: developmentPerson.id,
      weekStart: due,
      hours: "2",
      trainingNeeded: "",
      comments: "Second Activity",
      weeks: 1,
    });
    const shown = await getDevelopment({ week: due, store: "05207" });
    const activities = shown.sections
      .flatMap((section) => section.people)
      .filter((person) => person.id === developmentPerson.id && person.entryId);
    assert.equal(activities.length, 2);
    assert.deepEqual(activities.map((row) => row.comments).sort(), ["First Activity", "Second Activity"]);
    await addDevelopmentWork({
      staffId: developmentPerson.id,
      weekStart: due,
      hours: "1",
      trainingNeeded: "",
      comments: "Repeat Activity",
      weeks: 2,
    });
    assert.equal(await prisma.developmentEntry.count({ where: { staffId: developmentPerson.id, week: { weekStart: due } } }), 3);
    assert.equal(
      await prisma.developmentEntry.count({ where: { staffId: developmentPerson.id, week: { weekStart: nextWeek(due) } } }),
      1,
    );
    const firstActivity = await prisma.developmentEntry.findFirstOrThrow({
      where: { staffId: developmentPerson.id, comments: "First Activity" },
      include: { week: true },
    });
    assert.equal(firstActivity.date, due);
    assert.equal(firstActivity.week.date, due);
    const wednesday = addDays(due, 2);
    await addDevelopmentWork({
      staffId: developmentPerson.id,
      date: wednesday,
      hours: "1",
      trainingNeeded: "",
      comments: "Wednesday Activity",
      weeks: 1,
    });
    const wednesdayActivity = await prisma.developmentEntry.findFirstOrThrow({
      where: { staffId: developmentPerson.id, comments: "Wednesday Activity" },
      include: { week: true },
    });
    assert.equal(wednesdayActivity.date, wednesday);
    assert.equal(wednesdayActivity.week.weekStart, due);
    assert.equal(wednesdayActivity.week.date, due);
    const onWednesday = await getDevelopment({ date: wednesday, store: "05207" });
    assert.equal(onWednesday.weekStart, due);
    assert.equal(onWednesday.label, dueWeekLabel(due));
    assert.equal(onWednesday.previous, addDays(due, -7));
    assert.equal(onWednesday.next, addDays(due, 7));
    assert.equal(developmentDayHeading(wednesday).startsWith("Wednesday"), true);
    assert.equal(
      onWednesday.sections.some((section) => section.people.some((person) => person.comments === "Wednesday Activity")),
      true,
    );
    assert.equal(
      onWednesday.sections.some((section) => section.people.some((person) => person.comments === "First Activity")),
      true,
    );
    const sameWeek = await getDevelopment({ date: due, store: "05207" });
    assert.equal(
      sameWeek.sections.some((section) => section.people.some((person) => person.comments === "Wednesday Activity")),
      true,
    );
    const onMonday = await getDevelopment({ date: due, store: "05207", span: "day" });
    assert.equal(
      onMonday.sections.some((section) => section.people.some((person) => person.comments === "Wednesday Activity")),
      false,
    );
    assert.equal(
      onMonday.sections.some((section) => section.people.some((person) => person.comments === "First Activity")),
      true,
    );
    await copyDevelopmentWeek(nextWeek(due), ["05207"]);
    const copiedWednesday = await prisma.developmentEntry.findFirst({
      where: { staffId: developmentPerson.id, comments: "Wednesday Activity", date: addDays(wednesday, 7) },
    });
    assert.ok(copiedWednesday);
    assert.equal(
      await prisma.developmentEntry.count({ where: { staffId: developmentPerson.id, comments: "Wednesday Activity", date: wednesday } }),
      1,
    );
    const schedule = await getSchedule({ storeNumber: "05207", query: "Development Check" });
    const visibleCard = schedule.sessions.find(
      (session) => session.kind === "development" && session.date === wednesday && session.moduleName === "Wednesday Activity",
    );
    assert.ok(visibleCard?.href?.startsWith("/development?date="));
    const hiddenSchedule = await getSchedule(
      { storeNumber: "05207", query: "Development Check" },
      {
        role: "user",
        userId: "schedule-hidden",
        name: "Schedule Hidden",
        storeId: developmentStore.id,
        storeNumber: "05207",
        permissions: roleDefaults("USER"),
      },
    );
    assert.equal(hiddenSchedule.sessions.some((session) => session.kind === "development"), false);
    assert.equal(hiddenSchedule.sessions.some((session) => session.href?.includes("/development")), false);
    const revokedSchedule = await getSchedule(
      { storeNumber: "05207", query: "Development Check" },
      {
        role: "manager",
        userId: "schedule-revoked",
        name: "Schedule Revoked",
        storeId: developmentStore.id,
        storeNumber: "05207",
        permissions: { ...roleDefaults("MANAGER"), view_development: false },
      },
    );
    assert.equal(revokedSchedule.sessions.some((session) => session.kind === "development"), false);
    const grantedSchedule = await getSchedule(
      { storeNumber: "05207", query: "Development Check" },
      {
        role: "user",
        userId: "schedule-granted",
        name: "Schedule Granted",
        storeId: developmentStore.id,
        storeNumber: "05207",
        permissions: { ...roleDefaults("USER"), view_development: true },
      },
    );
    const grantedCard = grantedSchedule.sessions.find((session) => session.kind === "development" && session.date === wednesday);
    assert.equal(grantedCard?.moduleName, "Wednesday Activity");
    assert.ok(grantedCard?.href?.startsWith("/development?date="));
    const missed = await importDevelopmentRows([
      { storeNumber: "05207", name: "Nobody Development", hours: "1", comments: "Nope", weekStart: "2026-11-23" },
    ]);
    assert.equal(missed.entries, 0);
    assert.equal(missed.unmatched[0]?.name, "Nobody Development");
    const openWork = await addDevelopmentWork({
      storeId: developmentStore.id,
      date: due,
      hours: "1",
      trainingNeeded: "",
      comments: "No Trainer",
    });
    assert.equal(openWork.date, due);
    const openRow = await prisma.developmentEntry.findFirstOrThrow({ where: { comments: "No Trainer", staffId: null } });
    const openSchedule = await getSchedule({ storeNumber: "05207" }, { role: "admin" });
    const openCard = openSchedule.sessions.find((session) => session.id === openRow.id);
    assert.equal(openCard?.traineeName, "—");
    assert.equal(openCard?.trainerName, "");
    const openReport = await developmentCsv({ store: "05207", allDates: true, typeLabel: "Manager Development" });
    assert.equal(openReport.csv.replace(/^\uFEFF/, "").split(/\r?\n/)[0], "Restaurant,Person,Position,Activity,Hours,Comments,Date");
    assert.equal(openReport.csv.includes("Has Work"), false);
    assert.equal(openReport.csv.includes("No Work"), false);
    assert.ok(openReport.csv.includes("No Trainer"));
    assert.ok(openReport.csv.includes("—"));
    assert.ok(openReport.csv.includes(listDate(due)));
    assert.equal(openReport.csv.includes("Week of"), false);
    assert.ok(openReport.filters.some((line) => line.startsWith("Date: All Dates")));
    const notedWeek = await prisma.developmentWeek.findFirstOrThrow({ where: { storeId: developmentStore.id, weekStart: mondayOf(due) } });
    await prisma.developmentWeek.update({ where: { id: notedWeek.id }, data: { notes: "Store note check" } });
    const noted = await developmentCsv({ store: "05207", from: due, to: due, typeLabel: "Manager Development" });
    assert.ok(noted.csv.includes("Store note check"));
    assert.ok(noted.csv.includes(listDate(notedWeek.date || mondayOf(due))));
    assert.ok(noted.filters.some((line) => line.startsWith(`Date: ${due} to ${due}`)));
    await updateDevelopmentEntry(openRow.id, {
      storeId: developmentStore.id,
      staffId: developmentPerson.id,
      date: due,
      hours: "2",
      trainingNeeded: "",
      comments: "Trainer Added",
    });
    const updated = await prisma.developmentEntry.findUniqueOrThrow({ where: { id: openRow.id } });
    assert.equal(updated.staffId, developmentPerson.id);
    assert.equal(updated.hours, "2");
    assert.equal(updated.comments, "Trainer Added");
    await updateDevelopmentEntry(openRow.id, {
      storeId: developmentStore.id,
      date: due,
      hours: "2",
      trainingNeeded: "",
      comments: "Trainer Cleared",
    });
    assert.equal((await prisma.developmentEntry.findUniqueOrThrow({ where: { id: openRow.id } })).staffId, null);
    const ranged = await developmentCsv({
      store: "05207",
      from: due,
      to: due,
      typeLabel: "Manager Development",
    });
    assert.ok(ranged.csv.includes("Trainer Cleared"));
    assert.ok(ranged.csv.includes(listDate(due)));
    assert.equal(ranged.csv.includes("Week of"), false);
    assert.ok(ranged.filters.some((line) => line.includes(`${due} to ${due}`)));
    await deleteDevelopmentEntry(openRow.id);
    assert.equal(await prisma.developmentEntry.findUnique({ where: { id: openRow.id } }), null);
  } finally {
    await prisma.developmentEntry.deleteMany({ where: { staffId: developmentPerson.id } });
    await prisma.developmentEntry.deleteMany({ where: { staffId: null, week: { storeId: developmentStore.id } } });
    await prisma.developmentWeek.deleteMany({ where: { storeId: developmentStore.id, weekStart: "2026-11-23" } });
    await prisma.staff.delete({ where: { id: developmentPerson.id } });
  }

  const rosterPerson = await addDevelopmentPerson({
    storeId: developmentStore.id,
    name: "Roster Added",
    position: "Gen Mgr",
  });
  try {
    assert.equal(rosterPerson.position, "General Manager");
    assert.equal(rosterPerson.isGm, true);
    assert.equal(rosterPerson.isTrainer, true);
    assert.equal(rosterPerson.qualified, true);
    await assert.rejects(() =>
      addDevelopmentPerson({ storeId: developmentStore.id, name: "  roster   added ", position: "Crew Trainer" }),
    );
    const otherStore = await prisma.store.findFirst({ where: { number: { not: "05207" } } });
    assert.ok(otherStore);
    const moved = await updateDevelopmentPerson(rosterPerson.id, {
      storeId: otherStore.id,
      name: "Roster Added",
      position: "Shift Mgr",
    });
    assert.equal(moved.storeId, otherStore.id);
    assert.equal(moved.isGm, false);
    await deactivateDevelopmentPerson(rosterPerson.id);
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { id: rosterPerson.id } })).active, false);
    const revived = await addDevelopmentPerson({ storeId: otherStore.id, name: "Roster Added", position: "Crew Trainer" });
    assert.equal(revived.id, rosterPerson.id);
    assert.equal(revived.active, true);
    assert.equal(revived.qualified, true);
    assert.equal(revived.isTrainer, true);
    assert.equal(revived.position, "Crew Trainer");
    assert.equal(revived.isGm, false);
    assert.equal("restored" in revived && revived.restored, true);
    await assert.rejects(() => addDevelopmentPerson({ storeId: otherStore.id, name: "Roster Added", position: "Shift Mgr" }), /already at/);
    assert.equal(await prisma.staff.count({ where: { id: rosterPerson.id } }), 1);
    await restoreDevelopmentPerson(rosterPerson.id);
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { id: rosterPerson.id } })).active, true);
  } finally {
    await prisma.staff.delete({ where: { id: rosterPerson.id } });
  }

  const swingSave = await addDevelopmentPerson({
    storeId: developmentStore.id,
    name: "Auto Roster Save",
    position: "Cert. Swing Mgr.",
  });
  try {
    assert.equal(swingSave.position, "Shift Manager");
    assert.equal(swingSave.rosterSource, "manual");
    await assert.rejects(
      () => addDevelopmentPerson({ storeId: developmentStore.id, name: "Auto Roster Crew Save", position: "Crew Person" }),
      /Choose a position/,
    );
  } finally {
    await prisma.staff.deleteMany({ where: { name: { in: ["Auto Roster Save", "Auto Roster Crew Save"] } } });
  }

  const autoStore = await prisma.store.findFirstOrThrow({ where: { number: { not: "05207" } } });
  await prisma.employee.deleteMany({ where: { name: { startsWith: "Auto Roster" } } });
  await prisma.staff.deleteMany({ where: { name: { startsWith: "Auto Roster" } } });
  const autoEmployees = await Promise.all(
    [
      { storeId: developmentStore.id, name: "Auto Roster Swing", position: "Cert. Swing Mgr." },
      { storeId: developmentStore.id, name: "Auto Roster Trainer", position: "Crew Trainer" },
      { storeId: developmentStore.id, name: "Auto Roster Dept", position: "Dept Mgr III W/ Crew Punches" },
      { storeId: developmentStore.id, name: "Auto Roster Crew", position: "Crew Person" },
      { storeId: developmentStore.id, name: "Auto Roster Manual", position: "Cert. Swing Mgr." },
      { storeId: autoStore.id, name: "Auto Roster Gm", position: "GM" },
    ].map((row) => prisma.employee.create({ data: { ...row, source: "manual", active: true } })),
  );
  const manual = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Auto Roster Manual",
      position: "General Manager",
      rosterSource: "manual",
      isTrainer: true,
      qualified: true,
      active: true,
      isGm: true,
    },
  });
  try {
    const first = await syncTrainersFromEmployeeRoster();
    assert.equal(first.added, 4);
    assert.deepEqual(first.byStore, [
      { store: "05207", added: 3 },
      { store: autoStore.number, added: 1 },
    ].sort((a, b) => a.store.localeCompare(b.store)));
    const swing = await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Swing" } });
    assert.equal(swing.position, "Shift Manager");
    assert.equal(swing.rosterSource, "roster");
    assert.equal(swing.active, true);
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Trainer" } })).position, "Crew Trainer");
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Dept" } })).position, "Area Manager");
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Gm" } })).position, "General Manager");
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Gm" } })).isGm, true);
    assert.equal(await prisma.staff.count({ where: { name: "Auto Roster Crew" } }), 0);
    const kept = await prisma.staff.findUniqueOrThrow({ where: { id: manual.id } });
    assert.equal(kept.position, "General Manager");
    assert.equal(kept.rosterSource, "manual");
    assert.equal(kept.active, true);
    const again = await syncTrainersFromEmployeeRoster();
    assert.equal(again.added, 0);
    assert.equal(again.updated, 0);
    assert.equal(again.removed, 0);
    await prisma.employee.update({ where: { id: autoEmployees[0].id }, data: { position: "2nd Asst Mgr" } });
    const retitled = await syncTrainersFromEmployeeRoster();
    assert.equal(retitled.added, 0);
    assert.equal(retitled.updated, 1);
    assert.equal(retitled.removed, 0);
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Swing" } })).position, "Assistant Manager");
    await prisma.employee.update({ where: { id: autoEmployees[1].id }, data: { active: false } });
    const dropped = await syncTrainersFromEmployeeRoster();
    assert.equal(dropped.removed, 1);
    assert.equal((await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Trainer" } })).active, false);
    const rosterPage = await getRosterPage();
    const home = rosterPage.stores.find((store) => store.number === "05207");
    assert.equal(home?.trainers.some((person) => person.name === "Auto Roster Trainer"), false);
    assert.equal(home?.removed.some((person) => person.name === "Auto Roster Trainer" && person.rosterSource === "roster"), true);
    assert.equal(home?.trainers.some((person) => person.name === "Auto Roster Swing" && person.position === "Assistant Manager"), true);
    const dept = await prisma.staff.findFirstOrThrow({ where: { name: "Auto Roster Dept" } });
    assert.equal(dept.rosterSource, "roster");
    assert.equal(dept.active, true);
    await deactivateDevelopmentPerson(dept.id);
    const afterRemove = await syncTrainersFromEmployeeRoster();
    assert.equal(afterRemove.added, 0);
    const reopened = await getRosterPage();
    const homeAgain = reopened.stores.find((store) => store.number === "05207");
    assert.equal(homeAgain?.trainers.some((person) => person.name === "Auto Roster Dept"), false);
    assert.equal(homeAgain?.removed.some((person) => person.id === dept.id), true);
    const stayed = await prisma.staff.findUniqueOrThrow({ where: { id: dept.id } });
    assert.equal(stayed.active, false);
    assert.equal(stayed.rosterSource, "manual");
    assert.equal(await prisma.staff.count({ where: { name: "Auto Roster Dept", active: true } }), 0);
    assert.equal(await prisma.trainee.count({ where: { name: { startsWith: "Auto Roster" } } }), 0);
    const keptAfter = await prisma.staff.findUniqueOrThrow({ where: { id: manual.id } });
    assert.equal(keptAfter.position, "General Manager");
    assert.equal(keptAfter.active, true);
  } finally {
    await prisma.staff.deleteMany({ where: { name: { startsWith: "Auto Roster" } } });
    await prisma.employee.deleteMany({ where: { name: { startsWith: "Auto Roster" } } });
  }

  await prisma.staff.deleteMany({ where: { name: { startsWith: "Position Fix" } } });
  await prisma.employee.deleteMany({ where: { name: { startsWith: "Position Fix" } } });
  const swingEmployee = await prisma.employee.create({
    data: { storeId: developmentStore.id, name: "Position Fix Swing", position: "Cert. Swing Mgr.", source: "manual", active: true },
  });
  const movedEmployee = await prisma.employee.create({
    data: { storeId: developmentStore.id, name: "Position Fix Moved", position: "Shift Manager", source: "manual", active: true },
  });
  const manualEmployee = await prisma.employee.create({
    data: { storeId: developmentStore.id, name: "Position Fix Manual", position: "GM", source: "manual", active: true },
  });
  const csvSwing = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Position Fix Swing",
      position: "Cert. Swing Mgr.",
      rosterSource: "csv",
      employeeId: swingEmployee.id,
      active: true,
      isTrainer: true,
      qualified: true,
    },
  });
  const csvDept = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Position Fix Dept",
      position: "Dept Mgr III W/ Crew Punches",
      rosterSource: "csv",
      active: true,
      isTrainer: true,
      qualified: true,
    },
  });
  const csvMoved = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Position Fix Moved",
      position: "Shift Manager",
      rosterSource: "csv",
      employeeId: movedEmployee.id,
      active: true,
      isTrainer: true,
      qualified: true,
    },
  });
  const manualOk = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Position Fix Manual",
      position: "Crew Trainer",
      rosterSource: "manual",
      employeeId: manualEmployee.id,
      active: true,
      isTrainer: true,
      qualified: true,
    },
  });
  const inactiveRaw = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Position Fix Inactive",
      position: "Dept Mgr III W/ Crew Punches",
      rosterSource: "csv",
      active: false,
      isTrainer: true,
      qualified: true,
    },
  });
  const trainingRowsBefore = await prisma.developmentEntry.count();
  try {
    const fixed = await syncTrainersFromEmployeeRoster();
    assert.equal(fixed.positionsFixed, 2);
    const swingFixed = await prisma.staff.findUniqueOrThrow({ where: { id: csvSwing.id } });
    assert.equal(swingFixed.position, "Shift Manager");
    assert.equal(swingFixed.rosterSource, "csv");
    assert.equal(swingFixed.active, true);
    const deptFixed = await prisma.staff.findUniqueOrThrow({ where: { id: csvDept.id } });
    assert.equal(deptFixed.position, "Area Manager");
    assert.equal(deptFixed.active, true);
    const manualStill = await prisma.staff.findUniqueOrThrow({ where: { id: manualOk.id } });
    assert.equal(manualStill.position, "Crew Trainer");
    assert.equal(manualStill.rosterSource, "manual");
    assert.equal(manualStill.active, true);
    const inactiveStill = await prisma.staff.findUniqueOrThrow({ where: { id: inactiveRaw.id } });
    assert.equal(inactiveStill.active, false);
    assert.equal(inactiveStill.position, "Dept Mgr III W/ Crew Punches");
    const repeat = await syncTrainersFromEmployeeRoster();
    assert.equal(repeat.positionsFixed, 0);
    assert.equal(repeat.added, 0);
    assert.equal(repeat.updated, 0);
    assert.equal(repeat.removed, 0);
    await prisma.employee.update({ where: { id: movedEmployee.id }, data: { position: "2nd Asst Mgr" } });
    const retitled = await syncTrainersFromEmployeeRoster();
    assert.equal(retitled.positionsFixed, 1);
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { id: csvMoved.id } })).position, "Assistant Manager");
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { id: manualOk.id } })).position, "Crew Trainer");
    assert.equal((await prisma.staff.findUniqueOrThrow({ where: { id: inactiveRaw.id } })).active, false);
    const quiet = await syncTrainersFromEmployeeRoster();
    assert.equal(quiet.positionsFixed, 0);
    assert.equal(await prisma.trainee.count({ where: { name: { startsWith: "Position Fix" } } }), 0);
    assert.equal(await prisma.developmentEntry.count(), trainingRowsBefore);
  } finally {
    await prisma.staff.deleteMany({ where: { name: { startsWith: "Position Fix" } } });
    await prisma.employee.deleteMany({ where: { name: { startsWith: "Position Fix" } } });
  }

  await prisma.staff.deleteMany({ where: { name: { startsWith: "Rewrite Check" } } });
  await prisma.employee.deleteMany({ where: { name: { startsWith: "Rewrite Check" } } });
  const rewriteManualEmployee = await prisma.employee.create({
    data: { storeId: developmentStore.id, name: "Rewrite Check Manual", position: "Cert. Swing Mgr.", source: "manual", active: true },
  });
  const rewriteRosterEmployee = await prisma.employee.create({
    data: { storeId: developmentStore.id, name: "Rewrite Check Roster", position: "Cert. Swing Mgr.", source: "manual", active: true },
  });
  const rewriteManual = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Rewrite Check Manual",
      position: "General Manager",
      rosterSource: "manual",
      employeeId: rewriteManualEmployee.id,
      active: true,
      isTrainer: true,
      qualified: true,
      isGm: true,
    },
  });
  const rewriteRoster = await prisma.staff.create({
    data: {
      storeId: developmentStore.id,
      name: "Rewrite Check Roster",
      position: "Shift Manager",
      rosterSource: "roster",
      employeeId: rewriteRosterEmployee.id,
      active: true,
      isTrainer: true,
      qualified: true,
    },
  });
  try {
    await refreshRosterPositions();
    await syncTrainersFromEmployeeRoster();
    const manualKept = await prisma.staff.findUniqueOrThrow({ where: { id: rewriteManual.id } });
    assert.equal(manualKept.position, "General Manager");
    assert.equal(manualKept.rosterSource, "manual");
    assert.equal(manualKept.active, true);
    const rosterKept = await prisma.staff.findUniqueOrThrow({ where: { id: rewriteRoster.id } });
    assert.equal(rosterKept.position, "Shift Manager");
    assert.equal(rosterKept.rosterSource, "roster");
    await refreshRosterPositions();
    const secondTrainers = await syncTrainersFromEmployeeRoster();
    assert.equal(secondTrainers.updated, 0);
    assert.equal(secondTrainers.positionsFixed, 0);
    const rosterAfter = await prisma.staff.findUniqueOrThrow({ where: { id: rewriteRoster.id } });
    assert.equal(rosterAfter.position, "Shift Manager");
    assert.equal(rosterAfter.rosterSource, "roster");
    assert.equal(rosterAfter.isGm, false);
  } finally {
    await prisma.staff.deleteMany({ where: { name: { startsWith: "Rewrite Check" } } });
    await prisma.employee.deleteMany({ where: { name: { startsWith: "Rewrite Check" } } });
  }

  const signOffStore = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
  const signOffEmployee = await prisma.employee.create({
    data: {
      storeId: signOffStore.id,
      name: "Bulk Sign Off Person",
      position: "PRIMARY MAIN. PERSON",
      source: "manual",
      active: true,
    },
  });
  let inactiveEmployeeId: string | undefined;
  try {
    const firstSignOff = await bulkSignOff({
      people: [{ traineeId: null, employeeId: signOffEmployee.id }],
      mode: "path",
      paths: ["SERVICE"],
      moduleIds: [],
      completedDate: "2026-11-30",
    });
    assert.equal(firstSignOff.created, 1);
    assert.ok(firstSignOff.signed > 0);
    assert.equal(firstSignOff.skipped, 0);
    const signedTrainee = await prisma.trainee.findFirstOrThrow({
      where: { employeeId: signOffEmployee.id },
      include: { modules: { include: { module: true } } },
    });
    assert.equal(signedTrainee.path, "SERVICE");
    assert.equal(signedTrainee.language, "en");
    assert.equal(signedTrainee.position, "Crew Person");
    const pathRows = signedTrainee.modules.filter((row) => row.module.section === "FOUNDATION" || row.module.section === "SERVICE");
    assert.ok(pathRows.length > 0);
    assert.ok(pathRows.every((row) => row.completed && row.completedDate === "2026-11-30" && row.trainerId === null && row.trainerLabel === ""));
    assert.ok(signedTrainee.modules.filter((row) => row.module.section === "PRODUCTION").every((row) => !row.completed));
    const kept = pathRows[0];
    await prisma.traineeModule.update({ where: { id: kept.id }, data: { trainerLabel: "Keep Me" } });
    const secondSignOff = await bulkSignOff({
      people: [{ traineeId: signedTrainee.id, employeeId: signOffEmployee.id }],
      mode: "path",
      paths: ["SERVICE"],
      moduleIds: [],
      completedDate: "2026-12-01",
    });
    assert.equal(secondSignOff.created, 0);
    assert.equal(secondSignOff.signed, 0);
    assert.equal(secondSignOff.skipped, firstSignOff.signed);
    const unchanged = await prisma.traineeModule.findUniqueOrThrow({ where: { id: kept.id } });
    assert.equal(unchanged.completed, true);
    assert.equal(unchanged.completedDate, "2026-11-30");
    assert.equal(unchanged.trainerLabel, "Keep Me");
    const both = await bulkSignOff({
      people: [{ traineeId: signedTrainee.id, employeeId: null }],
      mode: "path",
      paths: ["SERVICE", "PRODUCTION"],
      moduleIds: [],
      completedDate: "2026-12-01",
    });
    assert.ok(both.signed > 0);
    const afterBoth = await prisma.trainee.findUniqueOrThrow({
      where: { id: signedTrainee.id },
      include: { modules: { include: { module: true } } },
    });
    assert.equal(afterBoth.secondPath, "PRODUCTION");
    const productionRows = afterBoth.modules.filter((row) => row.module.section === "PRODUCTION" && row.module.language === "en");
    assert.ok(productionRows.length > 0);
    assert.ok(productionRows.every((row) => row.completed && row.completedDate === "2026-12-01"));
    assert.ok(
      afterBoth.modules
        .filter((row) => row.module.section === "SERVICE" && row.module.language === "en")
        .every((row) => row.completed),
    );
    const serviceOnly = await createTrainee({
      name: "Service Only Sign Off",
      storeId: signOffStore.id,
      startDate: "2026-11-01",
      language: "en",
      path: "SERVICE",
    });
    const oneProduction = await prisma.module.findFirstOrThrow({
      where: { language: "en", section: "PRODUCTION", archived: false },
    });
    const oneService = await prisma.module.findFirstOrThrow({
      where: { language: "en", section: "SERVICE", archived: false },
    });
    await bulkSignOff({
      people: [{ traineeId: serviceOnly, employeeId: null }],
      mode: "modules",
      paths: [],
      moduleIds: [oneService.id, oneProduction.id],
      completedDate: "2026-12-01",
    });
    const pickedRows = await prisma.traineeModule.findMany({
      where: { traineeId: serviceOnly, moduleId: { in: [oneService.id, oneProduction.id] } },
    });
    assert.equal(pickedRows.length, 2);
    assert.ok(pickedRows.every((row) => row.completed));
    assert.equal((await prisma.trainee.findUniqueOrThrow({ where: { id: serviceOnly } })).secondPath, "PRODUCTION");
    const inactiveEmployee = await prisma.employee.create({
      data: { storeId: signOffStore.id, name: "Inactive Completer", position: "Crew", source: "manual", active: false },
    });
    inactiveEmployeeId = inactiveEmployee.id;
    const inactiveTrainee = await createTrainee({
      name: "Inactive Completer",
      storeId: signOffStore.id,
      startDate: "2026-11-01",
      language: "en",
      path: "SERVICE",
    });
    await prisma.trainee.update({ where: { id: inactiveTrainee }, data: { employeeId: inactiveEmployee.id, status: "COMPLETED" } });
    await prisma.traineeModule.updateMany({
      where: { traineeId: inactiveTrainee },
      data: { completed: true, completedDate: "2026-11-02", scheduledDate: "2026-11-02" },
    });
    const saved = await prisma.trainee.findUniqueOrThrow({
      where: { id: inactiveTrainee },
      include: { modules: true, enrollments: true },
    });
    const progressKey = (row: { moduleId: string; completed: boolean; completedDate: string | null }) =>
      `${row.moduleId}:${row.completed}:${row.completedDate ?? ""}`;
    const beforeProgress = saved.modules.map(progressKey).sort();
    await prisma.staff.create({
      data: {
        storeId: signOffStore.id,
        name: "Inactive Completer",
        position: "Crew",
        employeeId: inactiveEmployee.id,
        active: true,
        qualified: true,
        isTrainer: true,
      },
    });
    const listed = async (name: string) => {
      const [everyone, active, completed, searched, detail, signOff, schedule, development, roster, reports] = await Promise.all([
        getDashboard({ status: "all", showInactive: true }),
        getDashboard({ status: "ACTIVE", showInactive: true, query: name }),
        getDashboard({ status: "COMPLETED", showInactive: true }),
        getDashboard({ status: "all", query: name, showInactive: true }),
        getTrainee(inactiveTrainee),
        getSignOffRoster("all"),
        getSchedule({ query: name, showInactive: true }),
        getDevelopment({ showInactive: true }),
        getRosterPage(),
        getReports({ storeNumbers: [], entireOrg: true, showInactive: true }),
      ]);
      return (
        everyone.rows.some((row) => row.name === name) ||
        active.rows.some((row) => row.name === name) ||
        completed.rows.some((row) => row.name === name) ||
        searched.rows.some((row) => row.name === name) ||
        detail !== null ||
        signOff.people.some((person) => person.name === name) ||
        schedule.sessions.some((row) => row.traineeName === name) ||
        schedule.done.some((row) => row.traineeName === name) ||
        schedule.trainers.some((person) => person.name === name) ||
        development.sections.some((store) => store.people.some((person) => person.name === name)) ||
        development.roster.some((person) => person.name === name) ||
        roster.stores.some((store) => [...store.trainers, ...store.removed].some((person) => person.name === name)) ||
        reports.moduleRows.some((row) => [...row.completedNames, ...row.openNames].some((label) => label.includes(name)))
      );
    };
    assert.equal(await listed("Inactive Completer"), false);
    await setEmployeeActive(inactiveEmployee.id, true);
    const returned = await getTrainee(inactiveTrainee);
    assert.ok(returned);
    assert.equal(returned.id, inactiveTrainee);
    assert.equal(returned.path, saved.path);
    assert.equal(returned.secondPath, saved.secondPath);
    assert.equal(returned.status, "COMPLETED");
    const after = await prisma.trainee.findUniqueOrThrow({
      where: { id: inactiveTrainee },
      include: { modules: true, enrollments: true },
    });
    assert.deepEqual(after.modules.map(progressKey).sort(), beforeProgress);
    assert.deepEqual(
      after.enrollments.map((row) => `${row.path}:${row.completedOn ?? ""}`).sort(),
      saved.enrollments.map((row) => `${row.path}:${row.completedOn ?? ""}`).sort(),
    );
    const restoredBoard = await getDashboard({ status: "all", showInactive: true });
    assert.equal(restoredBoard.rows.some((row) => row.id === inactiveTrainee), true);
    const restoredReports = await getReports({ storeNumbers: [], entireOrg: true, showInactive: true });
    assert.ok(restoredReports.moduleRows.some((row) => row.completedNames.some((label) => label.includes("Inactive Completer"))));
    const restoredDevelopment = await getDevelopment({ showInactive: true });
    assert.ok(restoredDevelopment.roster.some((person) => person.name === "Inactive Completer"));
  } finally {
    await prisma.staff.deleteMany({ where: { name: "Inactive Completer" } });
    await prisma.trainee.deleteMany({
      where: { name: { in: ["Bulk Sign Off Person", "Service Only Sign Off", "Inactive Completer"] } },
    });
    await prisma.employee.deleteMany({
      where: { id: { in: [signOffEmployee.id, inactiveEmployeeId].filter((id): id is string => Boolean(id)) } },
    });
  }

  const positionStore = await prisma.store.findUniqueOrThrow({ where: { number: "05207" } });
  const rosterEmployee = await prisma.employee.create({
    data: {
      storeId: positionStore.id,
      name: "Roster Position Person",
      position: "BACKUP MAINTENANCE PERSON",
      source: "manual",
      active: true,
    },
  });
  try {
    const matchedId = await createTrainee({
      name: "Roster Position Person",
      storeId: positionStore.id,
      startDate: "2026-11-01",
      language: "en",
      path: "SERVICE",
    });
    const matched = await prisma.trainee.findUniqueOrThrow({ where: { id: matchedId } });
    assert.equal(matched.position, "Crew Person");
    assert.equal(matched.employeeId, rosterEmployee.id);
    const unmatchedId = await createTrainee({
      name: "No Roster Match Person",
      storeId: positionStore.id,
      language: "en",
      path: "PRODUCTION",
    });
    const todayStart = await prisma.trainee.findUniqueOrThrow({ where: { id: unmatchedId } });
    assert.equal(todayStart.startDate, todayIso());
    const unmatched = await prisma.trainee.findUniqueOrThrow({ where: { id: unmatchedId } });
    assert.equal(unmatched.position, "");
    assert.equal(unmatched.employeeId, null);
  } finally {
    await prisma.trainee.deleteMany({ where: { name: { in: ["Roster Position Person", "No Roster Match Person"] } } });
    await prisma.employee.delete({ where: { id: rosterEmployee.id } });
  }

  const syncStore = await prisma.store.findFirstOrThrow({ orderBy: { number: "asc" } });
  const firstSync = await syncEmployeeSnapshot([
    { store: syncStore.number, employeeId: "self-check-1", name: "Sync Person", position: "Crew" },
  ]);
  assert.equal(firstSync.added, 1);
  const secondSync = await syncEmployeeSnapshot([
    { store: syncStore.number, employeeId: "self-check-2", name: "Other Sync", position: "Crew" },
  ]);
  assert.equal(secondSync.added, 1);
  assert.equal(secondSync.deactivated, 1);
  const thirdSync = await syncEmployeeSnapshot([
    { store: syncStore.number, employeeId: "self-check-1", name: "Sync Person", position: "Crew" },
    { store: syncStore.number, employeeId: "self-check-2", name: "Other Sync", position: "Crew" },
  ]);
  assert.equal(thirdSync.reactivated, 1);
  const linkTrainee = await prisma.trainee.create({
    data: { storeId: syncStore.id, name: "Sync Person", startDate: "2026-11-01", language: "en", status: "ACTIVE" },
  });
  const linked = await linkEmployees();
  assert.equal(linked.traineesLinked >= 1, true);
  const linkedRow = await prisma.trainee.findUniqueOrThrow({ where: { id: linkTrainee.id } });
  assert.ok(linkedRow.employeeId);
  await prisma.employee.create({
    data: { storeId: syncStore.id, name: "Sync Person", position: "Crew", source: "manual" },
  });
  const ambiguous = await linkEmployees();
  assert.equal(ambiguous.traineesAmbiguous >= 1, true);
  await prisma.trainee.delete({ where: { id: linkTrainee.id } });
  await prisma.employee.deleteMany({ where: { storeId: syncStore.id, name: { in: ["Sync Person", "Other Sync"] } } });

  assert.equal(rosterNamesLikelySame("Ahmad Paterson", "Ahmad Patterson"), true);
  assert.equal(rosterNamesLikelySame("Ahmad Patterson", "Ahmad Abdullah Patterson"), true);
  assert.equal(rosterNamesLikelySame("Yamileth Benitez", "Yamileth Palma"), false);
  assert.equal(isPlaceholderName("undefined undefined"), true);
  assert.equal(isPlaceholderName("Ann"), false);
  const fuzzyStore = syncStore;
  const misspelled = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Ahmad Patterson", position: "Crew", source: "manual", active: true },
  });
  const middle = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Nora Hale", position: "Crew", source: "manual", active: true },
  });
  const similarA = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Jon Smith", position: "Crew", source: "manual", active: true },
  });
  const similarB = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Jan Smith", position: "Crew", source: "manual", active: true },
  });
  const keptCase = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Sync Case Person", position: "Crew", source: "qsrsoft", active: true, externalId: "self-check-case" },
  });
  const handTyped = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Hand Entered Hire", position: "Crew", source: "manual", active: true },
  });
  const listedPerson = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Listed Person", position: "Crew", source: "manual", active: true },
  });
  const palma = await prisma.employee.create({
    data: { storeId: fuzzyStore.id, name: "Yamileth Palma", position: "Crew", source: "manual", active: true },
  });
  try {
    const spell = await syncEmployeeSnapshot([
      { store: fuzzyStore.number, name: "Ahmad Paterson", position: "Crew Person" },
      { store: fuzzyStore.number, name: "Nora Jane Hale", position: "Crew" },
      { store: fuzzyStore.number, name: "Jon Smyth", position: "Crew" },
      { store: fuzzyStore.number, name: "Sync Case Person", position: "Crew" },
      { store: fuzzyStore.number, name: "Listed Person", position: "Crew" },
      { store: fuzzyStore.number, name: "Hand Entered Hire", position: "Crew" },
      { store: fuzzyStore.number, name: "Yamileth Palma", position: "Crew" },
      { store: fuzzyStore.number, name: "Yamileth Benitez", position: "Crew" },
    ]);
    assert.equal(spell.rejected, false);
    const fixedSpell = await prisma.employee.findUniqueOrThrow({ where: { id: misspelled.id } });
    assert.equal(fixedSpell.name, "Ahmad Paterson");
    assert.equal(fixedSpell.active, true);
    const fixedMiddle = await prisma.employee.findUniqueOrThrow({ where: { id: middle.id } });
    assert.equal(fixedMiddle.name, "Nora Jane Hale");
    assert.equal(fixedMiddle.id, middle.id);
    const stillJon = await prisma.employee.findUniqueOrThrow({ where: { id: similarA.id } });
    const stillJan = await prisma.employee.findUniqueOrThrow({ where: { id: similarB.id } });
    assert.equal(stillJon.name, "Jon Smith");
    assert.equal(stillJan.name, "Jan Smith");
    const createdSmyth = await prisma.employee.findFirst({ where: { storeId: fuzzyStore.id, name: "Jon Smyth" } });
    assert.ok(createdSmyth);
    assert.ok(spell.possibleDuplicates.some((row) => row.name === "Jon Smyth" && row.candidates.includes("Jon Smith") && row.candidates.includes("Jan Smith")));
    const caseRow = await prisma.employee.findUniqueOrThrow({ where: { id: keptCase.id } });
    const caseSync = await syncEmployeeSnapshot([
      { store: fuzzyStore.number, employeeId: "self-check-case", name: "sync case person", position: "Crew" },
      { store: fuzzyStore.number, name: "Ahmad Paterson", position: "Crew Person" },
      { store: fuzzyStore.number, name: "Nora Jane Hale", position: "Crew" },
      { store: fuzzyStore.number, name: "Jon Smith", position: "Crew" },
      { store: fuzzyStore.number, name: "Jan Smith", position: "Crew" },
      { store: fuzzyStore.number, name: "Listed Person", position: "Crew" },
      { store: fuzzyStore.number, name: "Hand Entered Hire", position: "Crew" },
      { store: fuzzyStore.number, name: "Yamileth Palma", position: "Crew" },
      { store: fuzzyStore.number, name: "Yamileth Benitez", position: "Crew" },
      { store: fuzzyStore.number, name: "Jon Smyth", position: "Crew" },
    ]);
    assert.equal(caseSync.rejected, false);
    const caseAfter = await prisma.employee.findUniqueOrThrow({ where: { id: caseRow.id } });
    assert.equal(caseAfter.name, "Sync Case Person");
    const placeholder = await syncEmployeeSnapshot([
      ...Array.from({ length: 60 }, () => ({ store: fuzzyStore.number, name: "Listed Person", position: "Crew" })),
      { store: fuzzyStore.number, name: "undefined undefined", position: "Crew" },
    ]);
    assert.equal(placeholder.rejected, false);
    assert.equal(placeholder.skipped.length, 1);
    assert.equal("name" in placeholder.skipped[0], false);
    assert.equal(placeholder.skipped[0].store, fuzzyStore.number);
    assert.equal(placeholder.deactivated, 0);
    const handAfter = await prisma.employee.findUniqueOrThrow({ where: { id: handTyped.id } });
    assert.equal(handAfter.active, true);
    assert.equal(handAfter.name, "Hand Entered Hire");
    const benitez = await prisma.employee.findFirstOrThrow({ where: { storeId: fuzzyStore.id, name: "Yamileth Benitez" } });
    const palmaAfter = await prisma.employee.findUniqueOrThrow({ where: { id: palma.id } });
    assert.notEqual(benitez.id, palmaAfter.id);
    assert.equal(palmaAfter.name, "Yamileth Palma");
    const correction = await prisma.rosterCorrection.findFirst({
      where: { storeNumber: fuzzyStore.number, fromName: "Ahmad Patterson", toName: "Ahmad Paterson" },
    });
    assert.ok(correction);
    const blocked = await syncEmployeeSnapshot([
      { store: fuzzyStore.number, name: "undefined undefined", position: "Crew" },
      { store: fuzzyStore.number, name: "none", position: "Crew" },
      { store: fuzzyStore.number, name: "Real Person", position: "Crew" },
    ]);
    assert.equal(blocked.rejected, true);
    assert.equal(await prisma.employee.count({ where: { storeId: fuzzyStore.id, name: "Real Person" } }), 0);
  } finally {
    await prisma.rosterCorrection.deleteMany({
      where: {
        storeNumber: fuzzyStore.number,
        OR: [
          { fromName: { in: ["Ahmad Patterson", "Nora Hale", "Jon Smyth", "Yamileth Benitez"] } },
          { toName: { in: ["Ahmad Paterson", "Nora Jane Hale", "Jon Smyth"] } },
        ],
      },
    });
    await prisma.employee.deleteMany({
      where: {
        storeId: fuzzyStore.id,
        name: {
          in: [
            "Ahmad Patterson",
            "Ahmad Paterson",
            "Nora Hale",
            "Nora Jane Hale",
            "Jon Smith",
            "Jan Smith",
            "Jon Smyth",
            "Sync Case Person",
            "Hand Entered Hire",
            "Listed Person",
            "Yamileth Palma",
            "Yamileth Benitez",
          ],
        },
      },
    });
  }

  const paths = await prisma.trainee.groupBy({ by: ["path"], _count: { _all: true } });
  console.log("Local path counts:", paths.map((row) => `${row.path ?? "unset"}=${row._count._all}`).join(", "));
  console.log("Self-check passed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
