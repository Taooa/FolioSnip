import {t} from './i18n.js';
// A split control keeps each group's last tool on its primary button. Choices live only in this preview.
const groups = {
  outline: [['rect', t('rect')], ['ellipse', t('ellipse')], ['triangle', t('triangle')]],
  solid: [['fillRect', t('rect')], ['fillEllipse', t('ellipse')], ['fillTriangle', t('triangle')]],
  lines: [['arrow', t('arrow')], ['pen', t('pen')]],
  mosaics: [['mosaicBrush', t('brush')], ['mosaic', t('box')]]
};

function toolIcon(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'tool-symbol');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '../icons/annotation-tools.svg#' + id);
  svg.append(use);
  return svg;
}

export function setupToolGroups(tools) {
  for (const button of tools.querySelectorAll('[data-icon]')) {
    button.replaceChildren(toolIcon(button.dataset.icon));
  }
  function close(focus = false) {
    const open = tools.querySelector('details[open]');
    if (!open) return false;
    open.open = false;
    if (focus) open.querySelector('summary').focus({preventScroll: true});
    return true;
  }
  for (const split of tools.querySelectorAll('.tool-split')) {
    const label = split.getAttribute('aria-label');
    const main = document.createElement('button');
    const details = document.createElement('details');
    details.name = 'annotation-tools';
    const toggle = document.createElement('summary');
    toggle.title = toggle.ariaLabel = t('switchGroup', label);
    const menu = document.createElement('div');
    menu.className = 'tool-choices';
    const choices = groups[split.dataset.group];
    function remember(choice) {
      main.dataset.tool = choice[0];
      main.replaceChildren(toolIcon(choice[0]));
      main.title = main.ariaLabel = t('labelValue', label, choice[1]);
      for (const button of menu.children) button.setAttribute('aria-pressed', String(button.dataset.choice === choice[0]));
    }
    for (const choice of choices) {
      const option = document.createElement('button');
      option.dataset.choice = choice[0];
      option.append(toolIcon(choice[0]), choice[1]);
      option.onclick = () => {
        remember(choice); details.open = false;
        main.click(); main.focus({preventScroll: true});
      };
      menu.append(option);
    }
    remember(choices[0]);
    details.append(toggle, menu); split.append(main, details);
  }
  function dismissOutside(event) {
    const open = tools.querySelector('details[open]');
    if (open && !open.contains(event.target)) close();
  }
  document.addEventListener('pointerdown', dismissOutside);
  document.addEventListener('focusin', dismissOutside);
  return close;
}
