export async function canvasPdf(
  pages: Iterable<HTMLCanvasElement>,
  width: number,
  height: number,
): Promise<Blob> {
  const encoder = new TextEncoder(),
    chunks: Uint8Array[] = [],
    offsets: number[] = [0];
  let offset = 0;
  const push = (value: string | Uint8Array) => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    offset += bytes.length;
  };
  const object = (id: number, body: string) => {
    offsets[id] = offset;
    push(`${id} 0 obj\n${body}\nendobj\n`);
  };
  push('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const pageRefs: string[] = [];
  for (const canvas of pages) {
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Unable to create PDF.'))),
        'image/jpeg',
        0.99,
      ),
    );
    const image = new Uint8Array(await jpeg.arrayBuffer());
    const pageId = 3 + pageRefs.length * 3;
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    pageRefs.push(`${pageId} 0 R`);
    object(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Img ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    offsets[imageId] = offset;
    push(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`,
    );
    push(image);
    push('\nendstream\nendobj\n');
    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Img Do\nQ`;
    object(contentId, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  }
  object(2, `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageRefs.length} >>`);
  const xref = offset;
  push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const bytes = new Uint8Array(offset);
  let position = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, position);
    position += chunk.length;
  }
  return new Blob([bytes], { type: 'application/pdf' });
}
