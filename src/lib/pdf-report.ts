export type PdfReport = {
  title: string;
  restaurants: string;
  filters: string[];
  headers: string[];
  rows: string[][];
};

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
  const page = report.headers.length >= 7 ? LANDSCAPE : PORTRAIT;
  const margin = 40;
  const footerY = 28;
  const contentWidth = page.width - margin * 2;
  const fontSize = report.headers.length >= 8 ? 7.5 : 8.5;
  const titleSize = 18;
  const metaSize = 9;
  const lineGap = 2;
  const cellPadX = 4;
  const cellPadY = 4;
  const widths = columnWidths(report.headers, report.rows, contentWidth, fontSize);
  const headerLines = report.headers.map((header, index) => wrapText(header, widths[index] - cellPadX * 2, fontSize, true));
  const headerHeight = Math.max(...headerLines.map((lines) => lines.length), 1) * (fontSize + lineGap) + cellPadY * 2;
  const bodyRows = report.rows.length
    ? report.rows.map((row) =>
        report.headers.map((_, index) => wrapText(row[index] ?? "", widths[index] - cellPadX * 2, fontSize, false)),
      )
    : [report.headers.map(() => ["None"])];
  const rowHeights = bodyRows.map(
    (row) => Math.max(...row.map((lines) => lines.length), 1) * (fontSize + lineGap) + cellPadY * 2,
  );

  const pages: string[] = [];
  let cursor = 0;
  let pageIndex = 0;
  while (cursor < bodyRows.length || pages.length === 0) {
    const first = pageIndex === 0;
    let y = page.height - margin;
    const commands: string[] = [];
    if (first) {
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
      y -= 8;
    } else {
      commands.push(text(margin, y - 11, report.title, 11, true, [0.25, 0.16, 0.13]));
      y -= 20;
    }
    const tableTop = y;
    commands.push(...drawRow(margin, tableTop, widths, headerLines, headerHeight, fontSize, true, cellPadX, cellPadY, lineGap));
    y -= headerHeight;
    while (cursor < bodyRows.length && y - rowHeights[cursor] >= footerY + 16) {
      commands.push(
        ...drawRow(
          margin,
          y,
          widths,
          bodyRows[cursor],
          rowHeights[cursor],
          fontSize,
          false,
          cellPadX,
          cellPadY,
          lineGap,
          cursor % 2 === 1,
        ),
      );
      y -= rowHeights[cursor];
      cursor += 1;
    }
    pages.push(commands.join("\n"));
    pageIndex += 1;
    if (cursor >= bodyRows.length) break;
  }

  return buildPdf(pages, page.width, page.height, margin, footerY);
}

function columnWidths(headers: string[], rows: string[][], total: number, fontSize: number) {
  const weights = headers.map((header, index) => {
    const samples = [header, ...rows.slice(0, 40).map((row) => row[index] ?? "")];
    const longest = samples.reduce((max, value) => Math.max(max, Math.min(value.length, 48)), 4);
    return longest;
  });
  const sum = weights.reduce((totalWeight, weight) => totalWeight + weight, 0) || 1;
  const raw = weights.map((weight) => (weight / sum) * total);
  const min = Math.min(42, total / headers.length);
  const widths = raw.map((width) => Math.max(min, width));
  const used = widths.reduce((totalWidth, width) => totalWidth + width, 0);
  return widths.map((width) => (width / used) * total);
}

function wrapText(value: string, width: number, fontSize: number, bold: boolean) {
  const textValue = value.replace(/\s+/g, " ").trim();
  if (!textValue) return [""];
  const words = textValue.split(" ");
  const lines: string[] = [];
  let current = "";
  const limit = Math.max(12, width);
  for (const word of words) {
    const pieces = splitLong(word, limit, fontSize, bold);
    for (const piece of pieces) {
      const next = current ? `${current} ${piece}` : piece;
      if (textWidth(next, fontSize, bold) <= limit) current = next;
      else {
        if (current) lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function splitLong(word: string, limit: number, fontSize: number, bold: boolean) {
  if (textWidth(word, fontSize, bold) <= limit) return [word];
  const pieces: string[] = [];
  let current = "";
  for (const char of word) {
    const next = current + char;
    if (current && textWidth(next, fontSize, bold) > limit) {
      pieces.push(current);
      current = char;
    } else current = next;
  }
  if (current) pieces.push(current);
  return pieces;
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

function round(value: number) {
  return Math.round(value * 100) / 100;
}
