export function t(key, ...values) {
  return chrome.i18n.getMessage(key, values.map(String));
}

export function localizePage() {
  document.documentElement.lang = t('lang');
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const attr of ['title', 'aria-label', 'placeholder']) {
    const key = 'data-i18n-' + attr;
    for (const el of document.querySelectorAll('[' + key + ']')) {
      el.setAttribute(attr, t(el.getAttribute(key)));
    }
  }
}
