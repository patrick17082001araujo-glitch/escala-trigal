import type { Database } from '../types';
import { eachDate, isSunday } from './dates';
import { dayLines } from './describe';

const WIN: Record<string, number> = {
  'ª': 0xaa, 'º': 0xba, '°': 0xb0, '–': 0x96, '—': 0x97, '’': 0x92, '“': 0x93, '”': 0x94, '·': 0xb7,
  'Á': 0xc1, 'À': 0xc0, 'Â': 0xc2, 'Ã': 0xc3, 'É': 0xc9, 'Ê': 0xca, 'Í': 0xcd, 'Ó': 0xd3, 'Ô': 0xd4, 'Õ': 0xd5, 'Ú': 0xda, 'Ç': 0xc7,
  'á': 0xe1, 'à': 0xe0, 'â': 0xe2, 'ã': 0xe3, 'é': 0xe9, 'ê': 0xea, 'í': 0xed, 'ó': 0xf3, 'ô': 0xf4, 'õ': 0xf5, 'ú': 0xfa, 'ç': 0xe7,
};

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function pdfLiteral(value: string): Uint8Array {
  const out: number[] = [0x28];
  for (const char of value) {
    const code = char.charCodeAt(0) < 128 ? char.charCodeAt(0) : WIN[char] ?? 0x3f;
    if (code === 0x28 || code === 0x29 || code === 0x5c) out.push(0x5c, code);
    else out.push(code);
  }
  out.push(0x29);
  return Uint8Array.from(out);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

class Page {
  chunks: Uint8Array[] = [];
  fill(r: number, g: number, b: number) {
    this.chunks.push(ascii(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg\n`));
  }
  rect(x: number, y: number, w: number, h: number) {
    this.chunks.push(ascii(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f\n`));
  }
  text(font: 1 | 2, size: number, x: number, y: number, value: string) {
    this.chunks.push(ascii(`BT /F${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm `));
    this.chunks.push(pdfLiteral(value));
    this.chunks.push(ascii(' Tj ET\n'));
  }
  bytes(): Uint8Array {
    return concat(this.chunks);
  }
}

function wrap(value: string, max: number): string[] {
  const words = value.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

export function schedulePdf(db: Database, from: string, to: string, title: string): Uint8Array {
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const pages: Page[] = [];
  let page = new Page();
  let y = 550;
  const ensure = (need: number) => {
    if (y - need >= 36) return;
    pages.push(page);
    page = new Page();
    y = 560;
  };
  const write = (font: 1 | 2, size: number, x: number, value: string, step = size + 6) => {
    ensure(step);
    page.text(font, size, x, y, value);
    y -= step;
  };

  page.fill(0.243, 0.141, 0.094);
  page.rect(0, 548, pageWidth, 48);
  page.fill(1, 1, 1);
  page.text(2, 18, 36, 566, 'Trigal Padaria · Sapiranga/RS');
  page.fill(0.173, 0.094, 0.063);
  y = 520;
  write(2, 16, 36, title, 24);
  for (const date of eachDate(from, to)) {
    if (isSunday(date)) continue;
    for (const line of dayLines(db, date)) {
      const font = line === line.toUpperCase() && line.length < 12 ? 2 : line.startsWith('•') ? 1 : 2;
      const size = line.startsWith('•') ? 13 : 15;
      for (const part of wrap(line, line.startsWith('•') ? 90 : 78)) write(font as 1 | 2, size, 36, part, size + 5);
    }
    y -= 8;
  }
  pages.push(page);

  const encoder = ascii;
  const fontRegular = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  const fontBold = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const pageObjectIds: number[] = [];
  const contents: { id: number; stream: Uint8Array }[] = [];
  pages.forEach((item, index) => {
    const contentId = 5 + index * 2;
    const pageId = contentId + 1;
    pageObjectIds.push(pageId);
    contents.push({ id: contentId, stream: item.bytes() });
  });
  const kids = pageObjectIds.map((id) => `${id} 0 R`).join(' ');
  const catalog = '<< /Type /Catalog /Pages 2 0 R >>';
  const pageTree = `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`;
  const body: { id: number; data: Uint8Array }[] = [
    { id: 1, data: encoder(`${catalog}`) },
    { id: 2, data: encoder(pageTree) },
    { id: 3, data: encoder(fontRegular) },
    { id: 4, data: encoder(fontBold) },
  ];
  for (const item of contents) {
    const stream = concat([encoder(`<< /Length ${item.stream.length} >>\nstream\n`), item.stream, encoder('endstream')]);
    body.push({ id: item.id, data: stream });
    const pageId = item.id + 1;
    body.push({
      id: pageId,
      data: encoder(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${item.id} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`),
    });
  }
  body.sort((a, b) => a.id - b.id);

  const chunks: Uint8Array[] = [encoder('%PDF-1.4\n')];
  let size = chunks[0].length;
  const offsets = [0];
  for (const item of body) {
    offsets[item.id] = size;
    const piece = concat([encoder(`${item.id} 0 obj\n`), item.data, encoder('\nendobj\n')]);
    chunks.push(piece);
    size += piece.length;
  }
  const xrefAt = size;
  let xref = `xref\n0 ${body.length + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= body.length; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${body.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  chunks.push(encoder(xref));
  return concat(chunks);
}
