import {t} from './i18n.js';
const encoder = new TextEncoder();
const A4 = {width: 595.28, height: 841.89, margin: 24};

export async function screenshotPdf(canvas) {
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const append = value => {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    length += bytes.byteLength;
  };
  const object = (id, content) => {
    offsets[id] = length;
    append(id + ' 0 obj\n');
    for (const part of content) append(part);
    append('\nendobj\n');
  };

  const pageWidth = A4.width - 2 * A4.margin;
  const scale = pageWidth / canvas.width;
  const maxRows = Math.floor((A4.height - 2 * A4.margin) / scale);
  if (maxRows < 1) throw new Error(t('pdfWidth'));
  const sample = document.createElement('canvas');
  sample.width = Math.min(180, canvas.width);
  const slice = document.createElement('canvas');
  slice.width = canvas.width;
  const pages = [];

  append('%PDF-1.4\n');
  let top = 0;
  while (top < canvas.height) {
    const remaining = canvas.height - top;
    let rows = Math.min(maxRows, remaining);
    // Look just above a page boundary for a quiet horizontal line.
    if (remaining > maxRows && maxRows >= 80) {
      const band = Math.min(120, Math.floor(maxRows * 0.08));
      sample.height = band;
      const context = sample.getContext('2d', {willReadFrequently: true});
      context.drawImage(canvas, 0, top + rows - band, canvas.width, band,
        0, 0, sample.width, band);
      const {data} = context.getImageData(0, 0, sample.width, band);
      const stride = sample.width * 4;
      let lowest = Infinity;
      for (let y = band - 1; y >= 1; y--) {
        let variation = 0;
        for (let x = 4; x < stride; x += 4) {
          const pixel = y * stride + x;
          for (let channel = 0; channel < 3; channel++) {
            variation += Math.abs(data[pixel + channel] - data[pixel + channel - 4]);
            variation += Math.abs(data[pixel + channel] - data[pixel + channel - stride]);
          }
        }
        const score = variation + (band - y) * 9;
        if (score < lowest) {
          lowest = score;
          rows = maxRows - band + y;
        }
      }
    }

    slice.height = rows;
    const context = slice.getContext('2d', {alpha: false});
    context.fillStyle = 'white';
    context.fillRect(0, 0, slice.width, rows);
    context.drawImage(canvas, 0, top, canvas.width, rows, 0, 0, canvas.width, rows);
    const jpeg = await new Promise(resolve => slice.toBlob(resolve, 'image/jpeg', 0.94));
    if (!jpeg) throw new Error(t('pdfPageFailed'));
    const page = 3 + pages.length * 3;
    const image = page + 1;
    const stream = page + 2;
    const shownHeight = rows * scale;
    const commands = 'q\n' + pageWidth + ' 0 0 ' + shownHeight.toFixed(4) + ' ' +
      A4.margin + ' ' + (A4.height - A4.margin - shownHeight).toFixed(4) + ' cm\n/Im0 Do\nQ\n';
    pages.push(page + ' 0 R');
    object(page, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + A4.width + ' ' +
      A4.height + '] /Resources << /XObject << /Im0 ' + image +
      ' 0 R >> >> /Contents ' + stream + ' 0 R >>']);
    object(image, ['<< /Type /XObject /Subtype /Image /Width ' + canvas.width +
      ' /Height ' + rows + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpeg.size + ' >>\nstream\n', new Uint8Array(await jpeg.arrayBuffer()), '\nendstream']);
    object(stream, ['<< /Length ' + commands.length + ' >>\nstream\n' + commands + 'endstream']);
    top += rows;
  }

  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  object(2, ['<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.join(' ') + '] >>']);
  const xref = length;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(chunks, {type: 'application/pdf'});
}
