import {t} from './i18n.js';
import {bounds, corners, font, fontSize, hit, isFilled, isFrame, makePainter, translated} from './annotation-drawing.js';

import {setupToolGroups} from './annotation-tool-groups.js';
import {brushCursor, sizePicker, stickerPicker} from './annotation-options.js';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const hints = {
  select: t('hintSelect'),
  rect: t('hintRect'), ellipse: t('hintEllipse'),
  fillRect: t('hintFillRect'),
  fillEllipse: t('hintFillEllipse'),
  arrow: t('hintArrow'), pen: t('hintPen'),
  text: t('hintText'),
  triangle: t('hintTriangle'),
  fillTriangle: t('hintFillTriangle'),
  mosaic: t('hintBox'),
  mosaicBrush: t('hintBrush'),
  sticker: t('hintSticker')
};

export function createEditor(base, summary) {
  const $ = id => document.getElementById(id);
  const stage = $('stage'), overlay = $('overlay'), tools = $('tools'), input = $('annotation-text');
  const ctx = overlay.getContext('2d');
  const paint = makePainter(base);
  const actions = document.querySelector('.actions');
  const closeMenu = setupToolGroups(tools);
  const buttons = [...tools.querySelectorAll('[data-tool]')];
  const undo = $('undo'), status = $('status'), ink = $('ink');
  let drawingColor = ink.value;
  let editing = false, tool = 'select', selected = -1;
  let saved = [], items = [], history = [];
  let drag = null, typing = null, scheduled = 0;
  const scale = () => base.width / base.getBoundingClientRect().width;
  let face = '', cursor = 'crosshair';
  const faceButton = $('faces').querySelector('summary');
  const sizeKind = type => type === 'mosaicBrush' ? 'brush' : type === 'text' || type === 'sticker' ? 'font'
    : type === 'select' || type === 'mosaic' || isFilled(type) ? null : 'line';
  const selection = () => tool === 'select' ? items[selected] : null;
  function restyle(item, key, value, record = true) {
    if (item[key] === value) return;
    if (record) history.push(items);
    items = items.slice();
    items[selected] = {...item, [key]: value};
  }
  const sizes = sizePicker($('weight'), (kind, value) => {
    const item = selection();
    if (item) restyle(item, 'width', value * item.unit);
    else sizes.setDefault(kind, value);
    updateTools(); refresh();
  });
  // Chromium sends input for live picker updates and change when the picker closes.
  // Keep live edits in the model, sharing one undo snapshot until the pick ends.
  let lastColorItem = null;
  function applyColor() {
    if (!editing || ink.disabled) return;
    const value = ink.value;
    const item = selection();
    if (item) {
      if (value === item.color) return;
      restyle(item, 'color', value, item !== lastColorItem);
      lastColorItem = items[selected];
      const before = history.at(-1);
      if (before[selected].color === value) {
        items = history.pop(); // Returning to the opening color is a no-op.
        lastColorItem = null;
      }
    } else {
      drawingColor = value;
      if (typing) typing.color = value;
    }
    updateTools(); refresh();
  }
  ink.oninput = applyColor;
  ink.onchange = () => {
    applyColor();
    lastColorItem = null;
  };
  ink.onpointerdown = ink.onblur = () => { lastColorItem = null; };
  stickerPicker($('faces'), value => { face = value; activate('sticker'); });

  function updateTools() {
    undo.disabled = !history.length && !(typing && input.value);
    const item = selection(), type = item?.tool ?? tool;
    ink.disabled = type === 'mosaic' || type === 'mosaicBrush' || type === 'select';
    const color = item?.color ?? drawingColor;
    if (ink.value !== color) ink.value = color;
    // Size presets are whole CSS pixels; scaling to screenshot pixels and back can add roundoff.
    sizes.show(sizeKind(type), item ? Math.round(item.width / item.unit) : undefined);
    cursor = tool === 'mosaicBrush' ? brushCursor(sizes.value('brush')) :
      tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair';
    overlay.style.cursor = cursor;
    faceButton.classList.toggle('active', tool === 'sticker');
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
  }

  function positionInput() {
    if (!typing) return;
    const unit = scale();
    const x = typing.a.x / unit, y = typing.a.y / unit;
    input.style.left = x + 'px'; input.style.top = y + 'px';
    input.style.width = Math.max(30, Math.min(360, stage.clientWidth - x)) + 'px';
    input.style.font = '600 ' + fontSize(typing) / unit + 'px system-ui, sans-serif';
    input.style.lineHeight = '1.25';
    input.style.color = typing.color;
    input.rows = clamp(input.value.split('\n').length + 1, 2, 8);
  }

  function redraw() {
    scheduled = 0;
    if (!editing && !items.length) {
      overlay.hidden = true;
      overlay.width = overlay.height = 1;
      return;
    }
    const rect = base.getBoundingClientRect();
    if (!rect.width) return;
    const top = clamp(Math.floor(-rect.top), 0, rect.height);
    const bottom = clamp(Math.ceil(innerHeight - rect.top), 0, rect.height);
    if (bottom <= top) { overlay.hidden = true; return; }
    const height = bottom - top;
    const dpr = devicePixelRatio;
    const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(height * dpr));
    if (overlay.width !== w) overlay.width = w;
    if (overlay.height !== h) overlay.height = h;
    overlay.hidden = false;
    Object.assign(overlay.style, {top: top + 'px', width: rect.width + 'px', height: height + 'px'});
    ctx.resetTransform(); ctx.clearRect(0, 0, w, h);
    const unit = base.width / rect.width;
    ctx.setTransform(w / base.width, 0, 0, h / height / unit, 0, -top * h / height);
    for (const item of items) paint(ctx, item);
    if (editing && isFrame(items[selected])) {
      const item = items[selected], b = bounds(item.a, item.b);
      ctx.save();
      ctx.strokeStyle = '#1864ab'; ctx.fillStyle = 'white'; ctx.lineWidth = 1.5 * unit;
      ctx.setLineDash([4 * unit, 3 * unit]);
      ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
      ctx.setLineDash([]);
      for (const p of corners(item)) {
        ctx.fillRect(p.x - 4 * unit, p.y - 4 * unit, 8 * unit, 8 * unit);
        ctx.strokeRect(p.x - 4 * unit, p.y - 4 * unit, 8 * unit, 8 * unit);
      }
      ctx.restore();
    }
    positionInput();
  }

  function refresh() {
    if (!scheduled) scheduled = requestAnimationFrame(redraw);
  }
  function setTool(next) {
    tool = next; status.textContent = hints[next]; updateTools(); refresh();
  }
  addEventListener('scroll', refresh, {passive: true});
  new ResizeObserver(refresh).observe(base);
  addEventListener('resize', refresh);

  function finishText(keep) {
    if (!typing) return;
    if (keep && input.value.trim()) {
      history.push(items);
      selected = items.length;
      items = [...items, {...typing, text: input.value}];
    }
    typing = null; input.hidden = true; input.value = '';
    setTool('select');
  }

  function abandonDrag() {
    if (!drag) return;
    const {before, id} = drag;
    drag = null; items = before;
    if (overlay.hasPointerCapture(id)) overlay.releasePointerCapture(id);
    selected = -1; updateTools(); refresh();
  }

  function exit(keep) {
    lastColorItem = null;
    closeMenu(); abandonDrag(); finishText(keep);
    if (keep) saved = items;
    items = saved; history = []; selected = -1; editing = false;
    stage.classList.remove('editing');
    tools.hidden = true; actions.hidden = false;
    status.textContent = summary;
    $('edit').focus({preventScroll: true});
    refresh();
  }
  $('edit').hidden = false;
  $('edit').onclick = () => {
    editing = true; items = saved; selected = -1; history = [];
    stage.classList.add('editing');
    actions.hidden = true; tools.hidden = false; setTool('select');
    buttons.find(button => button.dataset.tool === 'select').focus({preventScroll: true});
  };
  $('apply').onclick = () => exit(true);
  $('discard').onclick = () => exit(false);
  // These clicks finish the text themselves. Blurring on press would hide the
  // size picker and move the target before the browser dispatches its click.
  for (const button of [$('apply'), $('discard'), undo]) {
    button.onmousedown = e => { if (typing && e.button === 0) e.preventDefault(); };
  }
  undo.onclick = () => {
    lastColorItem = null;
    abandonDrag(); finishText(true);
    if (history.length) {
      const before = history.pop();
      if (items.length !== before.length) selected = -1;
      items = before;
    }
    updateTools(); refresh();
  };
  function activate(next) {
    abandonDrag(); finishText(true); selected = -1;
    setTool(next);
  }
  for (const button of buttons) button.onclick = () => activate(button.dataset.tool);
  input.onblur = () => finishText(true);
  input.oninput = () => { positionInput(); updateTools(); };

  function point(e) {
    const r = base.getBoundingClientRect();
    return {x: clamp((e.clientX - r.left) * base.width / r.width, 0, base.width),
      y: clamp((e.clientY - r.top) * base.height / r.height, 0, base.height)};
  }
  function newItem(p) {
    const unit = scale();
    return {tool, a: p, b: p, unit, width: (sizes.value(sizeKind(tool)) ?? 1) * unit, color: drawingColor};
  }
  function handleIndex(p) {
    if (!isFrame(items[selected])) return -1;
    return corners(items[selected]).findIndex(v => Math.hypot(v.x - p.x, v.y - p.y) < 8 * scale());
  }

  overlay.onpointerdown = e => {
    if (!editing || drag || e.button !== 0 || !e.isPrimary) return;
    if (typing) { finishText(true); return; }
    const p = point(e), handle = handleIndex(p), before = items;
    let action;
    if (handle >= 0) {
      action = 'resize';
    } else if (tool === 'select') {
      selected = items.findLastIndex(item => hit(item, p, 4 * scale(), ctx));
      if (selected < 0) { updateTools(); refresh(); return; }
      action = 'move';
    } else if (tool === 'sticker') {
      history.push(items); selected = items.length;
      items = [...items, {...newItem(p), text:face}]; setTool('select'); return;
    } else if (tool === 'text') {
      e.preventDefault();
      typing = newItem(p); input.hidden = false; input.value = '';
      positionInput(); input.focus({preventScroll: true}); return;
    } else {
      selected = items.length; action = 'draw';
      const item = newItem(p);
      if (tool === 'pen' || tool === 'mosaicBrush') item.points = [p];
      items = [...items, item];
    }
    drag = {id: e.pointerId, action, handle, start: p, before, original: items[selected]};
    overlay.setPointerCapture(e.pointerId);
    e.preventDefault(); refresh();
  };

  function updateDrag(e) {
    const p = point(e), {action, original, start, handle} = drag;
    let next;
    if (action === 'move') {
      next = translated(original, p.x - start.x, p.y - start.y);
    } else if (action === 'resize') {
      const anchor = corners(original)[(handle + 2) % 4];
      next = {...original, a: anchor, b: p};
    } else if (original.points) {
      const last = original.points.at(-1);
      if (last.x !== p.x || last.y !== p.y) original.points.push(p);
      next = original;
    } else {
      next = {...original, b: p};
    }
    items = items.slice(); items[selected] = next; refresh();
  }

  overlay.onpointermove = e => {
    if (drag) {
      if (e.pointerId === drag.id) {
        if (drag.action === 'draw' && drag.original.points) {
          for (const sample of e.getCoalescedEvents()) updateDrag(sample);
        }
        updateDrag(e);
      }
      return;
    }
    const p = point(e), handle = handleIndex(p);
    if (handle >= 0) overlay.style.cursor = handle % 2 ? 'nesw-resize' : 'nwse-resize';
    else if (tool === 'select' && items.some(item => hit(item, p, 4 * scale(), ctx))) overlay.style.cursor = 'move';
    else overlay.style.cursor = cursor;
  };
  overlay.onpointerup = e => {
    if (!drag || drag.id !== e.pointerId) return;
    updateDrag(e);
    const {before, action, start} = drag, item = items[selected], p = point(e);
    const tiny = Math.hypot(p.x - start.x, p.y - start.y) < scale();
    const flat = (isFrame(item) || item.tool === 'mosaic') &&
      (Math.abs(item.a.x - item.b.x) < scale() || Math.abs(item.a.y - item.b.y) < scale());
    if ((tiny && !(action === 'draw' && item.points)) || flat) {
      items = before;
      if (action === 'draw') selected = -1;
    } else {
      history.push(before);
      if (action === 'draw') { drag = null; setTool('select'); return; }
    }
    drag = null; updateTools(); refresh();
  };
  overlay.onlostpointercapture = overlay.onpointercancel = e => {
    if (drag?.id === e.pointerId) abandonDrag();
  };
  document.addEventListener('keydown', e => {
    if (!editing || e.isComposing) return;
    if (e.key !== 'Escape' && e.target.closest?.('#custom-face')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (closeMenu(true)) return;
      if (typing) finishText(false);
      else if (drag) { abandonDrag(); setTool('select'); }
      else if (tool !== 'select') setTool('select');
      else exit(false);
    } else if (typing && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); finishText(true);
    } else if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault(); undo.click();
    }
  });

  // The overlay contains selection handles and only the visible viewport. Export at source resolution.
  return async function withOutput(operation) {
    if (!saved.length) return operation(base);
    const output = document.createElement('canvas');
    output.width = base.width; output.height = base.height;
    try {
      const context = output.getContext('2d');
      context.drawImage(base, 0, 0);
      for (const item of saved) paint(context, item);
      return await operation(output);
    } finally {
      output.width = output.height = 1;
    }
  };
}
