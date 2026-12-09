import { canvasPdf } from './canvasPdf';

const pageWidth = 842;
const pageHeight = 595;
const margin = 28;
const tableWidth = pageWidth - 2 * margin;
const rowsPerPage = 14;

type TableReport = {
  schoolName: string;
  title: string;
  scope: string;
  rowLabel: string;
  columns: ReadonlyArray<readonly [label: string, width: number]>;
  rows: ReadonlyArray<{ values: string[]; detail: string }>;
};

function* tablePages({ schoolName, title, scope, rowLabel, columns, rows }: TableReport) {
  const pageCount = Math.ceil(rows.length / rowsPerPage);
  for (let page = 0; page < pageCount; page++) {
    const canvas = document.createElement('canvas');
    canvas.width = 2 * pageWidth;
    canvas.height = 2 * pageHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to render the PDF.');
    ctx.scale(2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidth, pageHeight);
    ctx.fillStyle = '#153e43';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText(schoolName, margin, 42, tableWidth);
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(title, margin, 63);
    ctx.font = '11px Arial, sans-serif';
    ctx.fillText(scope, margin, 81, tableWidth);
    ctx.fillRect(margin, 100, tableWidth, 25);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px Arial, sans-serif';
    let x = margin;
    for (const [label, width] of columns) {
      ctx.fillText(label, x + 7, 116, width - 14);
      x += width;
    }

    rows.slice(page * rowsPerPage, (page + 1) * rowsPerPage).forEach((row, index) => {
      const y = 125 + index * 30;
      ctx.fillStyle = index % 2 ? '#ffffff' : '#f1f6f6';
      ctx.fillRect(margin, y, tableWidth, 30);
      ctx.fillStyle = '#172b36';
      ctx.font = '10px Arial, sans-serif';
      x = margin;
      row.values.forEach((value, column) => {
        const width = columns[column][1];
        ctx.fillText(value, x + 7, y + (column === 0 ? 12 : 18), width - 14);
        x += width;
      });
      ctx.fillStyle = '#425964';
      ctx.font = '9px Arial, sans-serif';
      ctx.fillText(row.detail, margin + 7, y + 24, columns[0][1] - 14);
    });
    ctx.fillStyle = '#425964';
    ctx.font = '10px Arial, sans-serif';
    ctx.fillText(`${rows.length} ${rowLabel} · Page ${page + 1} of ${pageCount}`, margin, 570);
    yield canvas;
  }
}

export async function downloadTablePdf(report: TableReport, filename: string) {
  const pdf = await canvasPdf(tablePages(report), pageWidth, pageHeight);
  const url = URL.createObjectURL(pdf);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
