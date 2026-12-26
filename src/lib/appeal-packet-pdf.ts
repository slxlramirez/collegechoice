import "server-only";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { LetterText, Snapshot } from "./appeal-letter";

// One school's packet as a single PDF: the letter, a one-page financial snapshot, then each
// enclosure in the order the letter lists them. Uploaded PDFs are merged page for page, images get
// a page each, and text files are typeset. A file that can't be merged (a password-protected PDF,
// a WebP image) gets a page saying so, so nothing goes missing without the family knowing.

const W = 612; // US Letter, points
const H = 792;
const M = 72; // one-inch margins
const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.4, 0.4, 0.44);

export type PacketFile = { filename: string; contentType: string; data: Buffer | Uint8Array; label: string; only?: number[] }; // only: zero-based pages to send, all when left out

/** Lays text down a page and starts a new one when it runs out. */
class Writer {
  page: PDFPage;
  y = H - M;
  private ok: Set<number>;
  constructor(
    private doc: PDFDocument,
    private font: PDFFont,
    private bold: PDFFont,
  ) {
    this.page = doc.addPage([W, H]);
    this.ok = new Set(font.getCharacterSet());
  }
  /** The standard fonts cover Latin text only: swap what they can't draw rather than fail the packet. */
  clean(text: string): string {
    const swapped = text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, " ").replace(/\t/g, "    ");
    return [...swapped].map((ch) => (this.ok.has(ch.codePointAt(0)!) ? ch : "?")).join("");
  }
  private room(h: number) {
    if (this.y - h < M) {
      this.page = this.doc.addPage([W, H]);
      this.y = H - M;
    }
  }
  gap(h: number) {
    this.y -= h;
  }
  /** One wrapped block of text. */
  text(raw: string, o: { size?: number; bold?: boolean; color?: typeof INK; x?: number; width?: number; lead?: number; font?: PDFFont } = {}) {
    const size = o.size ?? 11;
    const font = o.font ?? (o.bold ? this.bold : this.font);
    const x = o.x ?? M;
    const width = o.width ?? W - M - x;
    const lead = o.lead ?? size * 1.4;
    for (const hard of raw.split(/\r?\n/).map((l) => this.clean(l))) {
      let line = "";
      const flush = () => {
        this.room(lead);
        this.page.drawText(line, { x, y: this.y - size, size, font, color: o.color ?? INK });
        this.y -= lead;
        line = "";
      };
      for (let word of hard.split(" ")) {
        // a word wider than the line (a long number, a URL) is broken rather than run off the page
        while (font.widthOfTextAtSize(word, size) > width) {
          let n = word.length - 1;
          while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
          if (line) flush();
          line = word.slice(0, n);
          flush();
          word = word.slice(n);
        }
        const next = line ? `${line} ${word}` : word;
        if (line && font.widthOfTextAtSize(next, size) > width) flush();
        line = line ? `${line} ${word}` : word;
      }
      flush();
    }
  }
  /** A row of cells at fixed x positions, as tall as its tallest cell. */
  row(cells: { text: string; x: number; width: number; bold?: boolean; right?: boolean }[], size = 10.5) {
    const top = this.y;
    let low = top;
    for (const c of cells) {
      this.y = top;
      const font = c.bold ? this.bold : this.font;
      const t = this.clean(c.text);
      if (c.right) {
        this.room(size * 1.4);
        this.page.drawText(t, { x: c.x + c.width - font.widthOfTextAtSize(t, size), y: this.y - size, size, font, color: INK });
        this.y -= size * 1.4;
      } else this.text(c.text, { size, bold: c.bold, x: c.x, width: c.width });
      low = Math.min(low, this.y);
    }
    this.y = low - 3;
  }
  rule() {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.5, color: MUTED });
    this.y -= 8;
  }
}

function drawLetter(w: Writer, l: LetterText, size: number) {
  const k = size / 11; // gaps shrink with the type
  const t = (text: string, o: { bold?: boolean; size?: number; x?: number } = {}) => w.text(text, { size, lead: size * 1.36, ...o });
  for (const line of l.from) t(line);
  w.gap(13 * k);
  t(l.date);
  w.gap(13 * k);
  for (const line of l.to) t(line);
  w.gap(13 * k);
  for (const line of l.re) t(line, { bold: true });
  w.gap(13 * k);
  t(l.greeting);
  for (const p of l.paragraphs) {
    w.gap(8 * k);
    t(p);
  }
  w.gap(13 * k);
  t(l.signoff);
  w.gap(30 * k); // room to sign
  for (const s of l.signers) t(s);
  if (l.enclosures.length) {
    w.gap(12 * k);
    t(`Enclosed: ${l.enclosures.join("; ")}`, { size: size - 1.5 });
  }
}

/** The letter in the largest type that keeps it to one page, so a signature never sits alone on a second. */
async function letterSize(l: LetterText): Promise<number> {
  for (const size of [11, 10.5, 10, 9.5]) {
    const trial = await PDFDocument.create();
    drawLetter(new Writer(trial, await trial.embedFont(StandardFonts.TimesRoman), await trial.embedFont(StandardFonts.TimesRomanBold)), l, size);
    if (trial.getPageCount() === 1) return size;
  }
  return 10.5; // too long for a page at any readable size: let it run on
}

const usd = (n: number | undefined) => (n == null ? "" : `$${Math.round(n).toLocaleString("en-US")}`);

function drawSnapshot(w: Writer, s: Snapshot, school: string) {
  w.text("Financial snapshot", { size: 16, bold: true });
  w.gap(2);
  w.text([s.student, school].filter(Boolean).join("  ·  "), { size: 10, color: MUTED });
  w.gap(6);
  w.text("The figures the enclosed letter refers to, on one page. Each is documented in what follows.", { size: 10, color: MUTED });
  w.gap(14);
  if (s.income.length) {
    w.text("Adjusted gross income by tax year", { bold: true });
    w.gap(4);
    w.rule();
    for (const y of s.income) {
      w.row([
        { text: String(y.year), x: M, width: 50 },
        { text: usd(y.agi), x: M + 50, width: 80, right: true },
        { text: y.note, x: M + 150, width: W - M - (M + 150) },
      ]);
    }
    w.gap(14);
  }
  if (s.medicalPerYear != null) {
    w.text("Recurring medical costs", { bold: true });
    w.gap(4);
    w.rule();
    w.row([
      { text: "Unreimbursed, per year", x: M, width: 200 },
      { text: usd(s.medicalPerYear), x: M + 200, width: 80, right: true },
    ]);
    w.gap(14);
  }
  if (s.requests.length) {
    w.text("Adjustments requested", { bold: true });
    w.gap(4);
    w.rule();
    for (const r of s.requests) {
      w.row([
        { text: r.label, x: M, width: 210, bold: true },
        // a figure the case is still missing is the letter's to state, not this page's
        { text: /^missing\b/i.test(r.figure.trim()) ? "" : r.figure, x: M + 225, width: W - M - (M + 225) },
      ]);
      w.gap(4);
    }
  }
}

/**
 * A phone photo's turn, and the photo without its hidden notes. Cameras store pictures sideways with
 * a tag saying which way is up, and often where they were taken: the packet needs the first and
 * mustn't pass on the second.
 */
export function cleanJpeg(b: Uint8Array): { bytes: Uint8Array; turn: 1 | 3 | 6 | 8 } {
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let turn: 1 | 3 | 6 | 8 = 1;
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++; // padding
      continue;
    }
    if (marker === 0xda) break; // the picture itself starts here
    const len = (b[i + 2] << 8) | b[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > b.length) break;
    const seg = b.subarray(i, end);
    if (marker === 0xe1) turn = exifTurn(seg) ?? turn;
    // APP0 and APP14 say how to read the colors; every other APP segment and comment is a note about the photo
    const note = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    if (!note) keep.push(seg);
    i = end;
  }
  keep.push(b.subarray(i));
  return { bytes: new Uint8Array(Buffer.concat(keep)), turn };
}

function exifTurn(seg: Uint8Array): 1 | 3 | 6 | 8 | null {
  const d = Buffer.from(seg);
  if (d.length < 20 || d.toString("latin1", 4, 8) !== "Exif") return null;
  const t = 10; // where the TIFF header starts
  const le = d.toString("latin1", t, t + 2) === "II";
  const u16 = (o: number) => (o + 2 > d.length ? 0 : le ? d.readUInt16LE(o) : d.readUInt16BE(o));
  const at = t + (le ? d.readUInt32LE(t + 4) : d.readUInt32BE(t + 4));
  for (let k = 0, n = u16(at); k < n; k++) {
    const e = at + 2 + k * 12;
    if (u16(e) === 0x0112) {
      const v = u16(e + 8);
      return v === 3 || v === 6 || v === 8 ? v : 1;
    }
  }
  return null;
}

/** Builds the PDF. `files` go in as given; pass none for the letter on its own, or no letter for the documents alone. */
export async function buildPacketPdf(input: { school: string; title?: string; letter: LetterText | null; snapshot: Snapshot | null; files: PacketFile[] }): Promise<{ bytes: Uint8Array; skipped: string[] }> {
  const doc = await PDFDocument.create();
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  doc.setTitle(input.title ?? `Special circumstances: ${input.school}`);

  if (input.letter) drawLetter(new Writer(doc, serif, serifBold), input.letter, await letterSize(input.letter));
  if (input.snapshot && (input.snapshot.income.length || input.snapshot.requests.length)) drawSnapshot(new Writer(doc, sans, sansBold), input.snapshot, input.school);

  const skipped: string[] = [];
  for (const f of input.files) {
    const bytes = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
    try {
      if (f.contentType === "application/pdf") {
        const src = await PDFDocument.load(bytes);
        for (const p of await doc.copyPages(src, f.only ?? src.getPageIndices())) doc.addPage(p);
      } else if (f.contentType === "image/png" || f.contentType === "image/jpeg") {
        const photo = f.contentType === "image/jpeg" ? cleanJpeg(bytes) : null;
        const img = photo ? await doc.embedJpg(photo.bytes) : await doc.embedPng(bytes);
        const turn = photo?.turn ?? 1;
        const sideways = turn === 6 || turn === 8;
        const page = doc.addPage([W, H]);
        const scale = Math.min(1, (W - 2 * 36) / (sideways ? img.height : img.width), (H - 2 * 36) / (sideways ? img.width : img.height)); // never enlarge a small scan
        const size = { width: img.width * scale, height: img.height * scale };
        const [w, h] = sideways ? [size.height, size.width] : [size.width, size.height]; // as it sits on the page
        const x = (W - w) / 2;
        const y = (H - h) / 2;
        // a turned image pivots on its own bottom-left corner, so start from the corner that lands there
        if (turn === 6) page.drawImage(img, { x, y: y + h, ...size, rotate: degrees(-90) });
        else if (turn === 8) page.drawImage(img, { x: x + w, y, ...size, rotate: degrees(90) });
        else if (turn === 3) page.drawImage(img, { x: x + w, y: y + h, ...size, rotate: degrees(180) });
        else page.drawImage(img, { x, y, ...size });
      } else if (f.contentType === "text/plain") {
        const w = new Writer(doc, sans, sansBold);
        w.text(`${f.label}: ${f.filename}`, { size: 10, color: MUTED });
        w.gap(10);
        w.text(Buffer.from(bytes).toString("utf8"), { size: 9.5, font: mono });
      } else throw new Error("unsupported");
    } catch {
      skipped.push(f.filename);
      const w = new Writer(doc, sans, sansBold);
      w.text(f.label, { size: 14, bold: true });
      w.gap(8);
      w.text(`"${f.filename}" couldn't be added to this file (it may be password-protected or in a format that can't be combined). Send it alongside this packet.`);
    }
  }
  return { bytes: await doc.save(), skipped };
}
