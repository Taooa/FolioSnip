export function capturePage(action, position, token) {
  const root = document.scrollingElement;
  if (!root) return {error: chrome.i18n.getMessage('noScrollRoot')};
  // innerHeight describes the captured bitmap; clientHeight excludes a horizontal scrollbar.
  const measure = () => ({x: scrollX, y: scrollY, width: innerWidth,
    height: innerHeight, contentHeight: root.clientHeight, total: root.scrollHeight, dpr: devicePixelRatio});
  const key = '__webpageSaverCapture';
  const restore = (element, property, value, priority) => {
    if (value) element.style.setProperty(property, value, priority);
    else element.style.removeProperty(property);
  };

  if (action === 'begin') {
    globalThis[key]?.finish();
    const styles = [];
    const override = (element, property, value) => {
      styles.push([element, property, element.style.getPropertyValue(property),
        element.style.getPropertyPriority(property)]);
      element.style.setProperty(property, value, 'important');
    };
    const state = {initial: measure(), styles, override, fixed: [], token};
    for (const element of document.querySelectorAll('body *')) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const visibleWidth = Math.min(innerWidth, rect.right) - Math.max(0, rect.left);
      const visibleHeight = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top);
      if (element !== root && visibleWidth >= innerWidth * 0.45 && visibleHeight >= innerHeight * 0.45 &&
          /^(auto|scroll|overlay)$/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1) {
        return {error: chrome.i18n.getMessage('nestedScroll')};
      }
      if (rect.width && rect.height && (style.position === 'fixed' || style.position === 'sticky')) {
        state.fixed.push(element);
      }
    }
    state.finish = () => {
      clearTimeout(state.timer);
      scrollTo({left: state.initial.x, top: state.initial.y, behavior: 'instant'});
      for (const item of state.styles.reverse()) restore(...item);
      delete globalThis[key];
    };
    globalThis[key] = state;
    override(root, 'scroll-behavior', 'auto');
    override(root, 'scroll-snap-type', 'none');
    state.timer = setTimeout(state.finish, 15000);
    return state.initial;
  }

  const state = globalThis[key];
  if (!state || token !== state.token) return {error: chrome.i18n.getMessage('scrollInterrupted')};
  clearTimeout(state.timer);
  if (action === 'finish') {
    state.finish();
    return;
  }

  state.timer = setTimeout(state.finish, 15000);
  if (position > 0 && !state.hidden) {
    for (const element of state.fixed) {
      if (getComputedStyle(element).position === 'fixed') {
        state.override(element, 'visibility', 'hidden');
      } else {
        state.override(element, 'position', 'static');
      }
    }
    state.hidden = true;
  }
  scrollTo({left: state.initial.x, top: position, behavior: 'instant'});
  return (async () => {
    await new Promise(resolve => setTimeout(resolve, 180));
    const pending = [...document.images].filter(image => {
      const rect = image.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight && image.currentSrc && !image.complete;
    });
    if (pending.length) await Promise.race([
      Promise.allSettled(pending.map(image => image.decode())),
      new Promise(resolve => setTimeout(resolve, 1400))
    ]);
    return measure();
  })();
}

export function selectRegion() {
  return new Promise(resolve => {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
    const shadow = host.attachShadow({mode: 'closed'});
    shadow.innerHTML = '<style>:host{cursor:crosshair}main{position:absolute;inset:0;background:#0005;touch-action:none}aside{position:absolute;top:18px;left:50%;transform:translateX(-50%);padding:10px 18px;border-radius:8px;background:#17233a;color:white;font:14px system-ui;pointer-events:none}div{position:absolute;border:2px solid #69aaff;background:#69aaff30;box-sizing:border-box;pointer-events:none}</style><main><aside></aside><div hidden></div></main>';
    shadow.querySelector('aside').textContent = chrome.i18n.getMessage('regionHint');
    const surface = shadow.querySelector('main');
    const box = shadow.querySelector('div');
    let start;
    const cleanup = result => {
      clearTimeout(timer);
      removeEventListener('keydown', cancel, true);
      removeEventListener('blur', abort);
      removeEventListener('resize', abort);
      host.remove();
      if (!result) { resolve(null); return; }
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(result)));
    };
    const abort = () => cleanup(null);
    const cancel = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        abort();
      }
    };
    const getRect = event => {
      const x = Math.max(0, Math.min(innerWidth, event.clientX));
      const y = Math.max(0, Math.min(innerHeight, event.clientY));
      return {x: Math.min(start.x, x), y: Math.min(start.y, y),
        width: Math.abs(x - start.x), height: Math.abs(y - start.y),
        viewportWidth: innerWidth, viewportHeight: innerHeight};
    };
    surface.onpointerdown = event => {
      if (event.button !== 0) return;
      start = {x: event.clientX, y: event.clientY};
      surface.setPointerCapture(event.pointerId);
    };
    surface.onpointermove = event => {
      if (!start) return;
      const {x, y, width, height} = getRect(event);
      box.hidden = false;
      Object.assign(box.style, {left: x + 'px', top: y + 'px',
        width: width + 'px', height: height + 'px'});
    };
    surface.onpointerup = event => {
      if (!start) return;
      const rect = getRect(event);
      if (rect.width >= 3 && rect.height >= 3) cleanup(rect);
      else {
        start = null;
        box.hidden = true;
      }
    };
    surface.onpointercancel = abort;
    surface.addEventListener('wheel', event => event.preventDefault(), {passive: false});
    addEventListener('keydown', cancel, true);
    addEventListener('blur', abort, {once: true});
    addEventListener('resize', abort, {once: true});
    const timer = setTimeout(abort, 25000);
    document.documentElement.append(host);
  });
}
