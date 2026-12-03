import {t} from './i18n.js';
import {capturePage, selectRegion} from './capture-page.js';
import {extractMarkdown} from './markdown.js';

let lastCapture = Date.now();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function inject(tabId, func, args = []) {
  const [entry] = await chrome.scripting.executeScript({target: {tabId}, func, args});
  return entry?.result;
}

function checkActive(job) {
  if (job.cancelled) throw new Error(t('cancelled'));
}

async function screenshot(job) {
  await sleep(Math.max(0, 550 - (Date.now() - lastCapture)));
  checkActive(job);
  const [active] = await chrome.tabs.query({active: true, windowId: job.windowId});
  if (active?.id !== job.tabId) throw new Error(t('tabChanged'));
  lastCapture = Date.now();
  return chrome.tabs.captureVisibleTab(job.windowId, {format: 'png'});
}

function checkSize(frame) {
  if (frame.total > 30000 || Math.ceil(frame.total / frame.contentHeight) > 60) {
    throw new Error(t('pageLimit'));
  }
  const width = Math.ceil(frame.width * frame.dpr);
  const height = Math.ceil(Math.max(frame.total, frame.height) * frame.dpr);
  if (height > 65535 || width * height > 100_000_000) {
    throw new Error(t('pixelLimit'));
  }
}

async function fullCapture(job, frames) {
  const initial = await inject(job.tabId, capturePage, ['begin', 0, job.token]);
  if (!initial || initial.error) throw new Error(initial?.error || t('noDimensions'));
  let position = 0;
  try {
    checkSize(initial);
    for (let count = 1; count <= 60; count++) {
      checkActive(job);
      const frame = await inject(job.tabId, capturePage, ['scroll', position, job.token]);
      if (!frame || frame.error) throw new Error(frame?.error || t('pageChanged'));
      checkSize(frame);
      const expectedY = Math.min(position, Math.max(0, frame.total - frame.contentHeight));
      if (frame.width !== initial.width || frame.height !== initial.height ||
          frame.contentHeight !== initial.contentHeight ||
          frame.dpr !== initial.dpr || frame.x !== initial.x || Math.abs(frame.y - expectedY) > 1 ||
          (position && frame.y + frame.contentHeight <= position)) {
        throw new Error(t('scrollChanged'));
      }
      const url = await screenshot(job);
      checkActive(job);
      frames.push({...frame, url});
      position = frame.y + frame.contentHeight;
      if (position >= frame.total - 1) return;
      await chrome.action.setBadgeText({tabId: job.tabId, text: String(count)});
    }
    throw new Error(t('screenLimit'));
  } finally {
    await inject(job.tabId, capturePage, ['finish', 0, job.token]).catch(() => {});
  }
}

export async function collect(job) {
  if (job.mode === 'markdown' || job.mode === 'selection') {
    const selectedOnly = job.mode === 'selection';
    const result = await inject(job.tabId, extractMarkdown, [selectedOnly]);
    if (!result?.text) throw new Error(selectedOnly ? t('noSelection') : t('noContent'));
    return {type: 'markdown', ...result};
  }
  const frames = [];
  let region;
  if (job.mode === 'full') {
    await fullCapture(job, frames);
  } else {
    if (job.mode === 'region') {
      region = await inject(job.tabId, selectRegion);
      if (!region) return {type: 'cancelled'};
    }
    frames.push({url: await screenshot(job)});
  }
  const {title} = await chrome.tabs.get(job.tabId);
  return {type: 'image', region, title, frames};
}
