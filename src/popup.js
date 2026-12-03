import {t, localizePage} from './i18n.js';
localizePage();

const buttons = [...document.querySelectorAll('[data-mode]')];
const cancel = document.querySelector('#cancel');
const status = document.querySelector('#status');
const control = new BroadcastChannel('webpage-saver-control');

control.onmessage = ({data}) => {
  if (data === 'full') {
    cancel.hidden = false;
    status.textContent = t('capturing');
  }
};
control.postMessage('status');
async function showSelectionOption() {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  const [entry] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func: () => {
    const selection = document.getSelection();
    return !!selection?.rangeCount && !selection.isCollapsed;
  }});
  document.querySelector('[data-mode="selection"]').hidden = !entry?.result;
}
showSelectionOption().catch(() => {}); // Restricted pages can still use the existing actions.
cancel.onclick = () => { control.postMessage('cancel'); window.close(); };

async function start(mode) {
  const [source] = await chrome.tabs.query({active: true, currentWindow: true});
  const {held} = await navigator.locks.query();
  if (held.some(lock => lock.name === 'webpage-saver-capture')) throw new Error(t('taskBusy'));
  const token = crypto.randomUUID();
  const channel = new BroadcastChannel(token);
  let timer;
  try {
    const ready = new Promise((resolve, reject) => {
      channel.onmessage = ({data}) => {
        if (data === 'ready') channel.postMessage({mode, tabId: source.id, windowId: source.windowId});
        if (data === 'received') resolve();
      };
      timer = setTimeout(() => reject(new Error(t('previewTimeout'))), 12000);
    });
    await Promise.all([ready, chrome.tabs.create({active: false, windowId: source.windowId,
      url: chrome.runtime.getURL('src/preview.html#' + token)})]);
    window.close();
  } finally {
    clearTimeout(timer);
    channel.close();
  }
}

for (const button of buttons) {
  button.onclick = async () => {
    buttons.forEach(item => item.disabled = true);
    try {
      await start(button.dataset.mode);
    } catch (error) {
      status.textContent = error.message;
      buttons.forEach(item => item.disabled = false);
    }
  };
}
