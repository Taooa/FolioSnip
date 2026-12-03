export const isFilled = tool => tool === 'fillRect' || tool === 'fillEllipse' || tool === 'fillTriangle';
const isTriangle = tool => tool === 'triangle' || tool === 'fillTriangle';
const isEllipse = tool => tool === 'ellipse' || tool === 'fillEllipse';
export const isFrame = item => item && (item.tool === 'rect' || isFilled(item.tool) || isEllipse(item.tool) || isTriangle(item.tool));

export function bounds(a, b) {
  return {left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
    right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y)};
}

export function corners(item) {
  const {left, top, right, bottom} = bounds(item.a, item.b);
  return [{x: left, y: top}, {x: right, y: top}, {x: right, y: bottom}, {x: left, y: bottom}];
}

export const fontSize = item => item.width;
export const font = item => '600 ' + fontSize(item) + 'px system-ui, sans-serif';
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function nearSegment(p, a, b, tolerance) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const fraction = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(1, Math.max(0, fraction));
  return distance(p, {x: a.x + t * dx, y: a.y + t * dy}) <= tolerance;
}

export function hit(item, p, tolerance, ctx) {
  if (item.tool === 'arrow') return nearSegment(p, item.a, item.b, tolerance + item.width);
  if (item.points) return item.points.some((pt, i, pts) =>
    nearSegment(p, pts[Math.max(0, i - 1)], pt, tolerance + item.width / 2));
  let b = item.b;
  if (item.tool === 'text' || item.tool === 'sticker') {
    const lines = item.text.split('\n');
    ctx.font = font(item);
    const width = lines.reduce((n, line) => Math.max(n, ctx.measureText(line).width), 0);
    b = {x: item.a.x + width, y: item.a.y + lines.length * fontSize(item) * 1.25};
  }
  const box = bounds(item.a, b);
  if (isTriangle(item.tool)) {
    const mid = (box.left + box.right) / 2;
    const a = {x: mid, y: box.top}, l = {x: box.left, y: box.bottom}, r = {x: box.right, y: box.bottom};
    const pad = tolerance + (isFilled(item.tool) ? 0 : item.width / 2);
    return nearSegment(p,a,l,pad) || nearSegment(p,l,r,pad) || nearSegment(p,r,a,pad) ||
      (p.y >= box.top && p.y <= box.bottom && Math.abs(p.x-mid)*(box.bottom-box.top) <= (p.y-box.top)*(box.right-mid));
  }
  if (isEllipse(item.tool)) {
    const rx = (box.right - box.left) / 2, ry = (box.bottom - box.top) / 2;
    const pad = tolerance + (isFilled(item.tool) ? 0 : item.width / 2);
    return Math.hypot((p.x - box.left - rx) / (rx + pad), (p.y - box.top - ry) / (ry + pad)) <= 1;
  }
  return p.x >= box.left - tolerance && p.x <= box.right + tolerance &&
    p.y >= box.top - tolerance && p.y <= box.bottom + tolerance;
}

export function translated(item, dx, dy) {
  const shift = p => ({x: p.x + dx, y: p.y + dy});
  return {...item, a: shift(item.a), b: shift(item.b),
    points: item.points?.map(shift)};
}

export function makePainter(base) {
  // Sample the immutable screenshot once; all strokes share the same pixel grid.
  let pixels;
  const patterns = new WeakMap();
  function mosaic(ctx, item) {
    if (!pixels) {
      pixels = document.createElement('canvas');
      const block = Math.max(8, Math.round(12 * item.unit));
      pixels.width = Math.max(1, Math.ceil(base.width / block));
      pixels.height = Math.max(1, Math.ceil(base.height / block));
      const sample = pixels.getContext('2d');
      sample.imageSmoothingQuality = 'high';
      sample.drawImage(base, 0, 0, pixels.width, pixels.height);
    }
    if (!patterns.has(ctx)) {
      const pattern = ctx.createPattern(pixels, 'no-repeat');
      pattern.setTransform(new DOMMatrix().scale(base.width / pixels.width, base.height / pixels.height));
      patterns.set(ctx, pattern);
    }
    ctx.fillStyle = ctx.strokeStyle = patterns.get(ctx);
    ctx.imageSmoothingEnabled = false;
    if (!item.points) {
      ctx.fillRect(item.a.x, item.a.y, item.b.x-item.a.x, item.b.y-item.a.y);
    } else if (item.points.length === 1) {
      ctx.arc(item.a.x,item.a.y,item.width/2,0,2*Math.PI); ctx.fill();
    } else {
      ctx.moveTo(item.a.x,item.a.y);
      for (const p of item.points) ctx.lineTo(p.x,p.y);
      ctx.stroke();
    }
  }

  return function paint(ctx, item) {
    const {tool, a, b, width} = item;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = item.color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (tool === 'mosaic' || tool === 'mosaicBrush') {
      mosaic(ctx, item);
    } else if (tool === 'text' || tool === 'sticker') {
      ctx.font = font(item);
      ctx.textBaseline = 'top';
      item.text.split('\n').forEach((line, i) => ctx.fillText(line, a.x, a.y + i * fontSize(item) * 1.25));
    } else if (isTriangle(tool)) {
      const {left, top, right, bottom} = bounds(a,b);
      ctx.moveTo((left+right)/2,top); ctx.lineTo(right,bottom); ctx.lineTo(left,bottom); ctx.closePath();
      if (isFilled(tool)) ctx.fill(); else ctx.stroke();
    } else if (tool === 'rect' || tool === 'fillRect') {
      ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
      if (isFilled(tool)) ctx.fill(); else ctx.stroke();
    } else if (isEllipse(tool)) {
      ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2,
        Math.abs(b.y - a.y) / 2, 0, 0, 2 * Math.PI);
      if (isFilled(tool)) ctx.fill(); else ctx.stroke();
    } else if (tool === 'arrow') {
      const length = distance(a, b);
      if (length > 0) {
        const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
        const size = Math.min(length, width * 4 + 4 * item.unit);
        const x = b.x - ux * size, y = b.y - uy * size;
        ctx.moveTo(a.x, a.y); ctx.lineTo(x + ux * width / 2, y + uy * width / 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(b.x, b.y);
        ctx.lineTo(x - uy * size * 0.48, y + ux * size * 0.48);
        ctx.lineTo(x + uy * size * 0.48, y - ux * size * 0.48);
        ctx.closePath(); ctx.fill();
      }
    } else if (tool === 'pen') {
      ctx.moveTo(a.x, a.y);
      for (const p of item.points) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (item.points.length === 1) {
        ctx.beginPath(); ctx.arc(a.x, a.y, width / 2, 0, 2 * Math.PI); ctx.fill();
      }
    }
    ctx.restore();
  };
}
