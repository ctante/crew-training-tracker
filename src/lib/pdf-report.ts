export type PdfSection = {
  heading: string;
  rows: string[][];
};

export type PdfRowGroup = {
  restaurant: string;
  position: string;
  person: string;
  note?: boolean;
};

export type PdfReport = {
  title: string;
  restaurants: string;
  filters: string[];
  headers: string[];
  rows: string[][];
  sections?: PdfSection[];
};

type TaggedRow = { row: string[]; index: number; restaurant: string; person: string; module: string; note: boolean };

export function reportPdfSections(headers: string[], rows: string[][], options?: { splitPeople?: boolean }): PdfSection[] | undefined {
  if (rows.length < 2) return undefined;
  const moduleCol = headers.indexOf("Module");
  const tagged = tagRows(headers, rows);
  const body = tagged.filter((item) => !item.note);
  const restaurants = new Set(tagged.map((item) => item.restaurant).filter(Boolean));
  const people = new Set(body.map((item) => item.person || "—"));
  const modules = new Set(body.filter(() => moduleCol >= 0).map((item) => item.module || "—"));
  const multiRestaurant = restaurants.size > 1;
  const splitByPerson = Boolean(options?.splitPeople) && people.size > 1;
  if (!multiRestaurant && !splitByPerson && modules.size <= 1) return undefined;
  const buckets = multiRestaurant ? cluster(tagged, (item) => item.restaurant || "—") : [tagged];
  const sections = buckets.flatMap((bucket) => sectionizeRestaurant(bucket, multiRestaurant, moduleCol >= 0, splitByPerson));
  const filled = sections.filter((section) => section.rows.length > 0);
  return filled.length > 1 ? filled : undefined;
}

const PORTRAIT = { width: 612, height: 792 };
const LANDSCAPE = { width: 792, height: 612 };

export function generatedOnLabel(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(now);
}

export function renderReportPdf(report: PdfReport, now = new Date()): Uint8Array {
  const margin = 40;
  const footerY = 28;
  let fontSize = 9;
  const page = neededWidth(report, fontSize) > PORTRAIT.width - margin * 2 || report.headers.length >= 7 ? LANDSCAPE : PORTRAIT;
  if (neededWidth(report, fontSize) > page.width - margin * 2) fontSize = 8;
  const contentWidth = page.width - margin * 2;
  const titleSize = 18;
  const metaSize = 9;
  const lineGap = 2;
  const cellPadX = 4;
  const cellPadY = 4;
  const widthRows = report.rows.length ? report.rows : report.sections?.flatMap((section) => section.rows) ?? [];
  const widths = columnWidths(report.headers, widthRows, contentWidth, fontSize);
  const headerLines = report.headers.map((header, index) => wrapText(header, widths[index] - cellPadX * 2, fontSize, true));
  const headerHeight = Math.max(...headerLines.map((lines) => lines.length), 1) * (fontSize + lineGap) + cellPadY * 2;

  const pages: string[] = [];
  const split = (report.sections ?? []).filter((section) => section.rows.length > 0);
  const sections = split.length > 1 ? split : [{ heading: "", rows: report.rows }];
  for (const section of sections) {
    const lines = section.rows.length
      ? section.rows.map((row) => report.headers.map((_, index) => wrapText(row[index] ?? "", widths[index] - cellPadX * 2, fontSize, false)))
      : [report.headers.map(() => ["None"])];
    const heights = lines.map((row) => Math.max(...row.map((cell) => cell.length), 1) * (fontSize + lineGap) + cellPadY * 2);
    let cursor = 0;
    let pageInSection = 0;
    while (cursor < lines.length) {
      const commands: string[] = [];
      let y = page.height - margin;
      const repeat = Boolean(section.heading) || pageInSection === 0;
      if (repeat) {
        commands.push(text(margin, y - titleSize, report.title, titleSize, true, [0.25, 0.16, 0.13]));
        y -= titleSize + 8;
        commands.push(text(margin, y - metaSize, `Restaurants: ${report.restaurants}`, metaSize, false, [0.2, 0.14, 0.12]));
        y -= metaSize + 4;
        commands.push(text(margin, y - metaSize, `Generated: ${generatedOnLabel(now)} ET`, metaSize, false, [0.2, 0.14, 0.12]));
        y -= metaSize + 4;
        for (const filter of report.filters) {
          commands.push(text(margin, y - metaSize, filter, metaSize, false, [0.33, 0.27, 0.24]));
          y -= metaSize + 3;
        }
        if (section.heading) {
          y -= 4;
          commands.push(text(margin, y - 13, section.heading, 13, true, [0.25, 0.16, 0.13]));
          y -= 18;
        }
        y -= 8;
      } else {
        commands.push(text(margin, y - 11, report.title, 11, true, [0.25, 0.16, 0.13]));
        y -= 20;
      }
      commands.push(...drawRow(margin, y, widths, headerLines, headerHeight, fontSize, true, cellPadX, cellPadY, lineGap));
      y -= headerHeight;
      let placed = 0;
      while (cursor < lines.length && y - heights[cursor] >= footerY + 16) {
        commands.push(...drawRow(margin, y, widths, lines[cursor], heights[cursor], fontSize, false, cellPadX, cellPadY, lineGap, cursor % 2 === 1));
        y -= heights[cursor];
        cursor += 1;
        placed += 1;
      }
      if (placed === 0 && cursor < lines.length) {
        commands.push(...drawRow(margin, y, widths, lines[cursor], heights[cursor], fontSize, false, cellPadX, cellPadY, lineGap, cursor % 2 === 1));
        cursor += 1;
      }
      pages.push(commands.join("\n"));
      pageInSection += 1;
    }
  }

  return buildPdf(pages, page.width, page.height, margin, footerY);
}

function neededWidth(report: PdfReport, fontSize: number) {
  return columnMinimums(report.headers, report.rows, fontSize).reduce((sum, width) => sum + width, 0);
}

function columnMinimums(headers: string[], rows: string[][], fontSize: number) {
  return headers.map((header, index) => {
    const headerWidth = textWidth(header, fontSize, true) + 12;
    let min = Math.min(headerWidth, 150);
    const values = [header, ...rows.slice(0, 80).map((row) => row[index] ?? "")];
    for (const value of values) {
      for (const word of value.split(/\s+/).filter(Boolean)) {
        min = Math.max(min, textWidth(word, fontSize, false) + 10);
      }
      if (value.length > 0 && value.length <= 28) min = Math.max(min, textWidth(value, fontSize, false) + 12);
    }
    return min;
  });
}

function columnWidths(headers: string[], rows: string[][], total: number, fontSize: number) {
  const mins = columnMinimums(headers, rows, fontSize);
  const sum = mins.reduce((totalWidth, width) => totalWidth + width, 0) || 1;
  if (sum >= total) return mins.map((width) => (width / sum) * total);
  const extra = total - sum;
  return mins.map((width) => width + extra * (width / sum));
}

function wrapText(value: string, width: number, fontSize: number, bold: boolean) {
  const textValue = value.replace(/\s+/g, " ").trim();
  if (!textValue) return [""];
  const words = textValue.split(" ");
  const lines: string[] = [];
  let current = "";
  const limit = Math.max(12, width);
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (!current || textWidth(next, fontSize, bold) <= limit) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function textWidth(value: string, fontSize: number, bold: boolean) {
  let width = 0;
  for (const char of value) width += charWidth(char, fontSize, bold);
  return width;
}

function charWidth(char: string, fontSize: number, bold: boolean) {
  const scale = bold ? 1.06 : 1;
  if (char === " ") return fontSize * 0.28 * scale;
  if ("ijlI'".includes(char)) return fontSize * 0.24 * scale;
  if ("mwMW@%".includes(char)) return fontSize * 0.82 * scale;
  return fontSize * 0.52 * scale;
}

function drawRow(
  x: number,
  top: number,
  widths: number[],
  lines: string[][],
  height: number,
  fontSize: number,
  header: boolean,
  padX: number,
  padY: number,
  lineGap: number,
  zebra = false,
) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const bottom = top - height;
  const commands: string[] = [];
  if (header) commands.push("0.247 0.169 0.133 rg");
  else if (zebra) commands.push("0.976 0.953 0.914 rg");
  else commands.push("1 1 1 rg");
  commands.push(`${x} ${bottom} ${total} ${height} re f`);
  commands.push("0.82 0.75 0.66 RG");
  commands.push("0.6 w");
  commands.push(`${x} ${bottom} ${total} ${height} re S`);
  let cursor = x;
  for (const width of widths) {
    commands.push(`${cursor} ${bottom} ${width} ${height} re S`);
    cursor += width;
  }
  const color = header ? "1 1 1 rg" : "0.16 0.11 0.09 rg";
  commands.push(color);
  let columnX = x;
  lines.forEach((column, index) => {
    column.forEach((line, lineIndex) => {
      const baseline = top - padY - fontSize - lineIndex * (fontSize + lineGap);
      commands.push(text(columnX + padX, baseline, line, fontSize, header, header ? [1, 1, 1] : [0.16, 0.11, 0.09]));
    });
    columnX += widths[index];
  });
  return commands;
}

function text(x: number, y: number, value: string, size: number, bold: boolean, color: [number, number, number]) {
  return `${color.join(" ")} rg\nBT\n/${bold ? "F2" : "F1"} ${size} Tf\n1 0 0 1 ${round(x)} ${round(y)} Tm\n(${pdfLiteral(value)}) Tj\nET`;
}

function pdfLiteral(value: string) {
  let out = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === "\\") out += "\\\\";
    else if (char === "(") out += "\\(";
    else if (char === ")") out += "\\)";
    else if (code >= 32 && code <= 126) out += char;
    else if (code >= 160 && code <= 255) out += `\\${code.toString(8).padStart(3, "0")}`;
    else if (char === "’" || char === "‘") out += "'";
    else if (char === "“" || char === "”") out += '"';
    else if (char === "–" || char === "—" || char === "·") out += "-";
    else out += "?";
  }
  return out;
}

function buildPdf(pages: string[], width: number, height: number, margin: number, footerY: number) {
  const objects: string[] = [];
  const pageIds: number[] = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  pages.forEach((body, index) => {
    const footer = [
      "0.45 0.38 0.34 RG",
      `0.6 w`,
      `${margin} ${footerY + 12} ${width - margin * 2} 0.6 re S`,
      text(margin, footerY, "Individual Training System", 8, false, [0.33, 0.27, 0.24]),
      text(width - margin - 70, footerY, `Page ${index + 1} of ${pages.length}`, 8, false, [0.33, 0.27, 0.24]),
    ].join("\n");
    const stream = `${body}\n${footer}`;
    objects.push(`<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`);
    const contentId = objects.length;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(objects.length);
  });
  objects[1] = `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, "utf8"));
}

function tagRows(headers: string[], rows: string[][]): TaggedRow[] {
  const restaurantCol = headers.indexOf("Restaurant");
  const personCol = headers.indexOf("Person");
  const moduleCol = headers.indexOf("Module");
  return rows.map((row, index) => {
    if (row[0] === "Store note") return { row, index, restaurant: row[1] || "", person: "", module: "", note: true };
    return {
      row,
      index,
      restaurant: restaurantCol >= 0 ? row[restaurantCol] || "" : "",
      person: personCol >= 0 ? row[personCol] || "" : "",
      module: moduleCol >= 0 ? row[moduleCol] || "" : "",
      note: false,
    };
  });
}

function cluster<T>(items: T[], key: (item: T) => string) {
  const order: string[] = [];
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    if (!groups.has(id)) {
      groups.set(id, []);
      order.push(id);
    }
    groups.get(id)?.push(item);
  }
  return order.map((id) => groups.get(id) ?? []);
}

function moduleLabel(item: TaggedRow) {
  return item.module ? `Module: ${item.module}` : "";
}

function sectionLabel(restaurant: string, person: string, moduleName: string) {
  return [restaurant ? `Restaurant: ${restaurant}` : "", person ? `Person: ${person}` : "", moduleName].filter(Boolean).join(", ");
}

function sectionizeRestaurant(items: TaggedRow[], multiRestaurant: boolean, hasModule: boolean, splitByPerson: boolean): PdfSection[] {
  if (!splitByPerson) return sectionizeStoreAndModule(items, multiRestaurant, hasModule);
  const notes = items.filter((item) => item.note);
  const body = items.filter((item) => !item.note);
  const sections: PdfSection[] = [];
  for (const people of cluster(body, (item) => item.person || "—")) {
    const person = people[0]?.person || "—";
    const restaurant = multiRestaurant ? people[0]?.restaurant || "—" : "";
    if (!hasModule) {
      sections.push({ heading: sectionLabel(restaurant, person, ""), rows: people.map((item) => item.row) });
      continue;
    }
    const moduleNames = new Set(people.map((item) => item.module || "—"));
    if (moduleNames.size <= 1) {
      sections.push({ heading: sectionLabel(restaurant, person, moduleLabel(people[0])), rows: people.map((item) => item.row) });
      continue;
    }
    for (const bucket of cluster(people, (item) => item.module || "—")) {
      sections.push({ heading: sectionLabel(restaurant, person, moduleLabel(bucket[0]) || "Module: —"), rows: bucket.map((item) => item.row) });
    }
  }
  if (notes.length && sections.length) {
    const last = sections[sections.length - 1];
    last.rows = [...last.rows, ...notes.map((item) => item.row)];
  } else if (notes.length && multiRestaurant) {
    sections.push({ heading: `Restaurant: ${items[0]?.restaurant || "—"}`, rows: notes.map((item) => item.row) });
  }
  return sections;
}

function sectionizeStoreAndModule(items: TaggedRow[], multiRestaurant: boolean, hasModule: boolean): PdfSection[] {
  const restaurant = `Restaurant: ${items[0]?.restaurant || "—"}`;
  if (!hasModule) {
    if (!multiRestaurant) return [];
    return [{ heading: restaurant, rows: items.map((item) => item.row) }];
  }
  const notes = items.filter((item) => item.note);
  const body = items.filter((item) => !item.note);
  const moduleNames = new Set(body.map((item) => item.module || "—"));
  if (moduleNames.size <= 1) {
    if (!multiRestaurant) return [];
    const moduleName = body.length === 0 ? "" : moduleLabel(body[0]);
    return [{ heading: [restaurant, moduleName].filter(Boolean).join(", "), rows: items.map((item) => item.row) }];
  }
  const sections = cluster(body, (item) => item.module || "—").map((bucket) => ({
    heading: [multiRestaurant ? restaurant : "", moduleLabel(bucket[0]) || "Module: —"].filter(Boolean).join(", "),
    rows: bucket.map((item) => item.row),
  }));
  if (notes.length && sections.length) sections[0].rows = [...sections[0].rows, ...notes.map((item) => item.row)];
  return sections;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
