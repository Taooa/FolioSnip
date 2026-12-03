import {t} from './i18n.js';
const extensions = new Map(Object.entries({
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp', 'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico', 'image/tiff': 'tif', 'image/apng': 'png'
}));

async function readImage(url, remaining) {
  if (remaining <= 0) throw new Error(t('totalImagesLimit'));
  const max = Math.min(remaining, 16 * 1024 * 1024);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {signal: controller.signal, credentials: 'omit', cache: 'no-store'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    const extension = extensions.get(type);
    if (!extension) throw new Error(t('unsupportedImage'));
    const tooLarge = () => new Error(max === remaining ? t('totalImagesLimit') : t('singleImageLimit'));
    if (Number(response.headers.get('content-length')) > max) throw tooLarge();
    const chunks = [];
    let size = 0;
    const reader = response.body.getReader();
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) throw tooLarge();
      chunks.push(value);
    }
    if (!size) throw new Error(t('emptyImage'));
    return {blob: new Blob(chunks, {type}), extension};
  } catch (error) {
    if (error.name === 'AbortError') throw new Error(t('imageTimeout'));
    if (error instanceof TypeError) throw new Error(t('imageNetwork'));
    throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function offlineArchive({text, images}, onProgress) {
  await import('../vendor/jszip.min.js');
  const zip = new globalThis.JSZip();
  const paths = new Map();
  const failures = new Map();
  const targets = [...new Set(images.map(image => image.url))];
  let remaining = 64 * 1024 * 1024;
  for (const [index, url] of targets.entries()) {
    onProgress(t('packing', index + 1, targets.length));
    try {
      const {blob, extension} = await readImage(url, remaining);
      const path = 'images/' + String(index + 1).padStart(3, '0') + '.' + extension;
      zip.file(path, blob);
      paths.set(url, path);
      remaining -= blob.size;
    } catch (error) {
      failures.set(error.message, (failures.get(error.message) || 0) + 1);
    }
  }
  const parts = [];
  let offset = 0;
  for (const {start, url} of images) {
    parts.push(text.slice(offset, start), paths.get(url) || url);
    offset = start + url.length;
  }
  parts.push(text.slice(offset));
  zip.file(t('articleFilename'), parts.join(''));
  onProgress(t('zipping'));
  const blob = await zip.generateAsync({type: 'blob', compression: 'STORE'});
  const missed = targets.length - paths.size;
  let message = t('archiveReady', paths.size);
  if (missed) {
    const reasons = [...failures].map(([reason, n]) => t('reasonCount', reason, n)).join(t('listSeparator'));
    message += t('archiveMissed', missed, reasons);
  }
  return {blob, message};
}
