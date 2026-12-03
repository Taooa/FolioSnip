import {t} from './i18n.js';
const scales = {
  line:  {label:t('lineWidth'), values:[1, 2, 4, 7, 12]},
  brush: {label:t('brushSize'), values:[12, 24, 36, 56, 80]},
  font:  {label:t('fontSize'), values:[14, 18, 24, 32, 48]}
};

export function sizePicker(picker, change) {
  const summary = picker.querySelector('summary'), menu = picker.querySelector('.tool-choices');
  const chosen = {line:4, brush:36, font:24};
  let kind;
  function show(next, size) {
    picker.hidden = !next;
    if (!next) { picker.open = false; kind = null; return; }
    const {label, values} = scales[next];
    if (kind !== next) {
      kind = next;
      menu.replaceChildren(...values.map(value => {
        const btn = document.createElement('button');
        btn.textContent = value + ' px';
        btn.dataset.value = value;
        if (kind === 'line') {
          const line = document.createElement('i');
          line.className = 'width-sample'; line.style.height = value + 'px'; btn.prepend(line);
        }
        btn.onclick = () => {
          picker.open = false;
          change(next, value); summary.focus({preventScroll:true});
        };
        return btn;
      }));
    }
    const value = size ?? chosen[next];
    summary.textContent = String(value);
    summary.title = label;
    summary.ariaLabel = t('labelValue', label, value + ' px');
    for (const button of menu.children) button.setAttribute('aria-pressed', String(+button.dataset.value === value));
  }
  return {show, value: key => chosen[key], setDefault: (key, value) => { chosen[key] = value; }};
}

export function stickerPicker(picker, choose) {
  const presets = ['( •̀ᴗ•́ )و', '٩(ˊᗜˋ*)و', '(｡◕‿◕｡)', '(・_・?)', '(⊙_⊙)', '(╯°□°)╯', '(T_T)', '¯\\_(ツ)_/¯'];
  const list = picker.querySelector('#face-list'), form = picker.querySelector('form');
  function place(face) {
    picker.open = false;
    choose(face); picker.querySelector('summary').focus({preventScroll:true});
  }
  for (const face of presets) {
    const button = document.createElement('button'); button.textContent = face;
    button.onclick = () => place(face); list.append(button);
  }
  form.onsubmit = event => {
    event.preventDefault();
    const face = form.elements[0].value.trim();
    if (face) place(face);
  };
}

// Native hotspot follows the pointer without repainting a long annotated screenshot on hover.
export function brushCursor(diameter) {
  const box = Math.ceil(diameter) + 4, c = box/2, r = diameter/2;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+box+'" height="'+box+'"><g fill="none">'+
    '<circle cx="'+c+'" cy="'+c+'" r="'+r+'" stroke="black" stroke-width="3"/>'+
    '<circle cx="'+c+'" cy="'+c+'" r="'+r+'" stroke="white"/></g></svg>';
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") '+Math.floor(c)+' '+Math.floor(c)+', crosshair';
}
