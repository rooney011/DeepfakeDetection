// The "Download PDF" file of a report, made in the browser: nothing is uploaded and nothing is loaded from the
// network, so it works in airplane mode. It holds exactly the rows the report screens show (fileReportRows), in the
// same order, then the full fingerprint and the "first assessment" line. A hand-written PDF with the three standard
// fonts every PDF reader has (Helvetica, Helvetica-Bold, Courier), so no font file and no dependency.
//
// Those fonts can only draw Latin letters (WinAnsi). Telugu and Hindi need their own font, so a report shown in
// Telugu or Hindi gives an English PDF (the page says so). A letter the fonts cannot draw stops the PDF instead of
// printing a box (PdfLetterError).
import type { FileReportContent } from "./fileReportRows";

/** The last line of the PDF, as the phone report page words it. */
export const PDF_CLOSING_LINE = "A first assessment, not legal proof. The fingerprint shows whether the file changed.";

/** A letter the standard PDF fonts cannot draw. */
export class PdfLetterError extends Error {}

/** "report-9f2c41d8.pdf", from the first 8 letters of the fingerprint. */
export function reportPdfName(content: Pick<FileReportContent, "sha256" | "id">): string {
  const hex = /^[0-9a-f]{64}$/i.test(content.sha256) ? content.sha256.slice(0, 8).toLowerCase() : null;
  const fallback = (content.id ?? "report").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 8) || "report";
  return `report-${hex ?? fallback}.pdf`;
}

// WinAnsi letters outside Latin-1 (PDF 1.7, Annex D). Latin-1 itself (32-126, 160-255) keeps its own code.
const WIN_ANSI_EXTRA: Readonly<Record<string, number>> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a,
  "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97,
  "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};

// Signs with a plain Latin spelling: written that way rather than refused.
const SPELLED: Readonly<Record<string, string>> = { "≥": ">=", "≤": "<=", "→": "->", "−": "-", "\u00a0": " ", "\u202f": " " };

/** The text as WinAnsi bytes (one char per byte). Throws PdfLetterError on a letter the fonts cannot draw. */
function winAnsi(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const spelled = SPELLED[ch];
    if (spelled !== undefined) {
      out += spelled;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) out += ch;
    else if (WIN_ANSI_EXTRA[ch] !== undefined) out += String.fromCharCode(WIN_ANSI_EXTRA[ch]);
    else if (ch === "\t" || ch === "\n" || ch === "\r") out += " ";
    else throw new PdfLetterError(`The PDF cannot show the letter "${ch}".`);
  }
  return out;
}

type Font = "F1" | "F2" | "F3"; // Helvetica, Helvetica-Bold, Courier

// Advance widths per 1000 units for ASCII 32 to 126 (Adobe's Helvetica and Helvetica-Bold metrics).
// prettier-ignore
const HELVETICA = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
// prettier-ignore
const HELVETICA_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

/** Width in points of WinAnsi text. Letters outside ASCII count as the widest, so a line is never too long. */
function width(text: string, font: Font, size: number): number {
  if (font === "F3") return text.length * 0.6 * size;
  const table = font === "F2" ? HELVETICA_BOLD : HELVETICA;
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    units += code >= 32 && code <= 126 ? (table[code - 32] as number) : 1000;
  }
  return (units * size) / 1000;
}

/** Breaks WinAnsi text into lines no wider than maxWidth, at spaces, or inside a word longer than a line. */
function wrap(text: string, font: Font, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/ +/).filter(Boolean)) {
    const tryLine = line ? `${line} ${word}` : word;
    if (width(tryLine, font, size) <= maxWidth) {
      line = tryLine;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    let rest = word;
    while (width(rest, font, size) > maxWidth) {
      let cut = rest.length - 1;
      while (cut > 1 && width(rest.slice(0, cut), font, size) > maxWidth) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

const escapePdf = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

// A4 in points, with 56 pt (about 2 cm) margins.
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const LABEL_W = 120;
const VALUE_X = MARGIN + LABEL_W;
const VALUE_W = PAGE_W - MARGIN - VALUE_X;

interface Run {
  font: Font;
  size: number;
  gray: number;
  x: number;
  y: number;
  text: string;
}

/** The PDF file, as bytes. Throws PdfLetterError if any text has a letter the standard fonts cannot draw. */
export function reportPdfBytes(content: FileReportContent): Uint8Array {
  const pages: { runs: Run[]; rules: number[] }[] = [{ runs: [], rules: [] }];
  let y = PAGE_H - MARGIN;
  const page = () => pages[pages.length - 1] as { runs: Run[]; rules: number[] };
  const room = (needed: number) => {
    if (y - needed < MARGIN) {
      pages.push({ runs: [], rules: [] });
      y = PAGE_H - MARGIN;
    }
  };

  // Title, and "Sample" under it when any value is a sample (CLAUDE.md rule 1).
  y -= 20;
  page().runs.push({ font: "F2", size: 20, gray: 0, x: MARGIN, y, text: winAnsi("Authenticity report") });
  y -= 10;
  if (content.sample) {
    y -= 14;
    page().runs.push({ font: "F2", size: 11, gray: 0, x: MARGIN, y, text: winAnsi(content.sample) });
  }
  y -= 12;

  const rows: { label: string; value: string; font: Font; size: number }[] = [
    ...content.rows.map((row) => ({
      label: row.label,
      value: row.value,
      font: (row.label === "Answer" ? "F2" : "F1") as Font,
      size: 11,
    })),
    { label: "Fingerprint (SHA-256)", value: content.sha256, font: "F3", size: 9 },
  ];
  for (const row of rows) {
    const labelLines = wrap(winAnsi(row.label), "F1", 9, LABEL_W - 12);
    const valueLines = wrap(winAnsi(row.value), row.font, row.size, VALUE_W);
    const lineGap = row.size + 4;
    const height = Math.max(labelLines.length * 12, valueLines.length * lineGap) + 14;
    room(height);
    const top = y - 10 - row.size;
    labelLines.forEach((text, i) => page().runs.push({ font: "F1", size: 9, gray: 0.4, x: MARGIN, y: top - i * 12, text }));
    valueLines.forEach((text, i) => page().runs.push({ font: row.font, size: row.size, gray: 0, x: VALUE_X, y: top - i * lineGap, text }));
    y -= height;
    page().rules.push(y);
  }

  const closing = wrap(winAnsi(PDF_CLOSING_LINE), "F1", 10, PAGE_W - 2 * MARGIN);
  room(16 + closing.length * 14);
  y -= 16;
  closing.forEach((text) => {
    y -= 10;
    page().runs.push({ font: "F1", size: 10, gray: 0.3, x: MARGIN, y, text });
    y -= 4;
  });

  // The file: catalog, page tree, three fonts, then each page and its content stream.
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // object numbers start at 1
  const catalog = add("");
  const tree = add("");
  const font = (base: string) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`);
  const f1 = font("Helvetica");
  const f2 = font("Helvetica-Bold");
  const f3 = font("Courier");
  const info = add(`<< /Title (${escapePdf(winAnsi("Authenticity report"))}) /Producer (DeepfakeDetection web) >>`);
  const kids: number[] = [];
  for (const p of pages) {
    let stream = "";
    for (const ruleY of p.rules) stream += `0.85 G 0.5 w ${MARGIN} ${ruleY.toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(2)} ${ruleY.toFixed(2)} l S\n`;
    for (const r of p.runs) {
      stream += `BT /${r.font} ${r.size} Tf ${r.gray} g ${r.x.toFixed(2)} ${r.y.toFixed(2)} Td (${escapePdf(r.text)}) Tj ET\n`;
    }
    const contents = add(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
          `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> >> /Contents ${contents} 0 R >>`,
      ),
    );
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  // Every character above is one byte (WinAnsi or ASCII), so string lengths are byte offsets.
  let file = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(file.length);
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) file += `${String(offset).padStart(10, "0")} 00000 n \n`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(file.length);
  for (let i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i) & 0xff;
  return bytes;
}

/** Saves the report's PDF to this device. Browser only. Throws PdfLetterError as reportPdfBytes does. */
export function downloadReportPdf(content: FileReportContent): void {
  const bytes = reportPdfBytes(content);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = reportPdfName(content);
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the address is let go.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
