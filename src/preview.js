import {t, localizePage} from './i18n.js';
import {collect} from './collect.js';
import {screenshotPdf} from './pdf.js';
import {offlineArchive} from './offline.js';
import {createEditor} from './annotation-editor.js';

localizePage();

const canvas = document.querySelector('#capture');
const status = document.querySelector('#status');
const png = document.querySelector('#png');
const pdf = document.querySelector('#pdf');
const md = document.querySelector('#markdown');
const archive = document.querySelector('#archive');
const copy = document.querySelector('#copy');

async function bitmap(url) {
  const response = await fetch(url);
  return createImageBitmap(await response.blob());
}

function resize(width, height) {
  if (height > 65535 || width * height > 100_000_000) {
    throw new Error(t('stitchLimit'));
  }
  canvas.width = width;
  canvas.height = height;
}

async function render({frames, region}) {
  const first = await bitmap(frames[0].url);
  const context = canvas.getContext('2d');
  try {
    if (region) {
      const sx = first.width / region.viewportWidth;
      const sy = first.height / region.viewportHeight;
      const left = Math.floor(region.x * sx);
      const top = Math.floor(region.y * sy);
      const width = Math.ceil((region.x + region.width) * sx) - left;
      const height = Math.ceil((region.y + region.height) * sy) - top;
      resize(width, height);
      context.drawImage(first, left, top, width, height, 0, 0, width, height);
      return;
    }
    if (!frames[0].height) {
      resize(first.width, first.height);
      context.drawImage(first, 0, 0);
      return;
    }
    const scale = first.height / frames[0].height;
    const last = frames.at(-1);
    resize(first.width, Math.round((last.y + last.contentHeight) * scale));
    for (let index = 0; index < frames.length; index++) {
      const image = index === 0 ? first : await bitmap(frames[index].url);
      try {
        if (image.width !== first.width || image.height !== first.height) {
          throw new Error(t('zoomChanged'));
        }
        const y = Math.round(frames[index].y * scale);
        const next = frames[index + 1];
        const height = next ? Math.round(next.y * scale) - y : canvas.height - y;
        context.drawImage(image, 0, 0, image.width, height, 0, y, image.width, height);
      } finally {
        if (index !== 0) image.close();
      }
    }
  } finally {
    first.close();
  }
}

function setDisabled(disabled) {
  for (const button of [png, pdf, md, archive, copy, document.querySelector('#edit')]) button.disabled = disabled;
}

function pngBlob(image) {
  return new Promise((resolve, reject) => image.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error(t('pngFailed')));
  }, 'image/png'));
}

function download(filename, blob) {
  if (!blob) throw new Error(t('imageFailed'));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function receiveJob(token) {
  const channel = new BroadcastChannel(token);
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(t('popupClosed'))), 10000);
      channel.onmessage = ({data}) => {
        channel.postMessage('received');
        resolve({...data, token});
      };
      channel.postMessage('ready');
    });
  } finally {
    clearTimeout(timer);
    channel.close();
  }
}

async function collectWithLock(job) {
  return navigator.locks.request('webpage-saver-capture', {ifAvailable: true}, async lock => {
    if (!lock) throw new Error(t('taskBusy'));
    const control = new BroadcastChannel('webpage-saver-control');
    const clearBadge = () => chrome.action.setBadgeText({tabId: job.tabId, text: ''}).catch(() => {});
    addEventListener('pagehide', clearBadge, {once: true});
    control.onmessage = ({data}) => {
      if (job.mode !== 'full') return;
      if (data === 'cancel') job.cancelled = true;
      if (data === 'status') control.postMessage('full');
    };
    try {
      await chrome.action.setBadgeText({tabId: job.tabId, text: '…'});
      return await collect(job);
    } finally {
      control.close();
      removeEventListener('pagehide', clearBadge);
      await clearBadge();
    }
  });
}

async function showPreview() {
  const token = location.hash.slice(1);
  if (!token) throw new Error(t('previewEnded'));
  history.replaceState(null, '', 'preview.html');
  let result;
  try {
    result = await collectWithLock(await receiveJob(token));
  } catch (error) {
    const restricted = /cannot access|extensions gallery|activeTab permission/i.test(error.message);
    result = {type: 'error', message: restricted ? t('restricted') : error.message};
  }
  if (result.type === 'cancelled') { window.close(); return; }
  const tab = await chrome.tabs.getCurrent();
  await chrome.tabs.update(tab.id, {active: true});
  if (result.type === 'error') throw new Error(result.message);
  const title = result.title || t('webpage');
  const name = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 110) || t('webpage');
  document.querySelector('#title').textContent = title;
  document.title = title + ' · ' + t('preview');

  let withOutput;
  if (result.type === 'markdown') {
    const source = document.querySelector('#source');
    source.textContent = result.text;
    source.hidden = false;
    status.textContent = t('markdownPreview');
    png.hidden = pdf.hidden = true;
    md.hidden = false;
    archive.hidden = false;
    copy.textContent = t('copyMarkdown');
    md.onclick = () => {
      try {
        download(name + '.md', new Blob([source.textContent], {type: 'text/markdown;charset=utf-8'}));
      } catch (error) { status.textContent = error.message; }
    };
    archive.onclick = async () => {
      setDisabled(true);
      try {
        const {blob, message} = await offlineArchive(result, progress => { status.textContent = progress; });
        download(name + '.zip', blob);
        status.textContent = message;
      } catch (error) {
        status.textContent = t('archiveFailed', error.message);
      } finally {
        setDisabled(false);
      }
    };
  } else {
    status.textContent = t('stitching');
    await render(result);
    const fullPage = result.frames[0].contentHeight !== undefined;
    result.frames.length = 0;
    canvas.hidden = false;
    document.querySelector('#stage').hidden = false;
    const dimensions = canvas.width + ' × ' + canvas.height + ' px' +
      (fullPage ? ' · ' + t('fullWidth') : '');
    withOutput = createEditor(canvas, dimensions);
    status.textContent = dimensions;
    setDisabled(false);
    function exportWith(extension, encode) {
      return async () => {
        setDisabled(true);
        status.textContent = t('generating', extension.toUpperCase());
        try {
          download(name + '.' + extension, await encode());
          status.textContent = dimensions;
        } catch (error) {
          status.textContent = error.message;
        } finally {
          setDisabled(false);
        }
      };
    }
    png.onclick = exportWith('png', () => withOutput(pngBlob));
    pdf.onclick = exportWith('pdf', () => withOutput(screenshotPdf));
  }
  copy.onclick = async () => {
    setDisabled(true);
    try {
      if (result.type === 'markdown') {
        await navigator.clipboard.writeText(result.text);
      } else {
        await navigator.clipboard.write([new ClipboardItem({'image/png': withOutput(pngBlob)})]);
      }
      status.textContent = result.type === 'markdown' ? t('copiedMarkdown') : t('copiedImage');
    } catch (error) {
      status.textContent = error.name === 'NotAllowedError' ? t('clipboardDenied') : t('copyFailed', error.message);
    } finally {
      setDisabled(false);
    }
  };
  document.querySelector('.actions').hidden = false;
}

showPreview().catch(error => { status.textContent = error.message; });
