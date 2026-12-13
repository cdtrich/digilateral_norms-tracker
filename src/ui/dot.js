// One dot = one link. Used by the dot grid.
import { h, orientationWord } from './dom.js';
import { shortTopic, shortJob, shortInstitution, statusText } from '../logic/view.js';

/** Full accessible label for a link’s dot; `note` is the state line (also the tooltip’s last line). */
export function dotLabel(link, note) {
  const e = link.entity ?? {};
  const n = link.norm ?? {};
  const parts = [
    `${e.name ?? link.entity_id} (${e.type ?? 'unknown type'})`,
    `Norm ${link.norm_id}, ${orientationWord(n.orientation)}: ${n.title ?? ''}`,
    link.operationalization,
    `Topic: ${shortTopic(link.topic_primary)}${link.topic_secondary ? `, also ${shortTopic(link.topic_secondary)}` : ''}`,
    `Job: ${shortJob(link.job_primary)}${link.job_secondary ? `, also ${shortJob(link.job_secondary)}` : ''}`,
  ];
  if (link.institution_primary)
    parts.push(`Institution: ${shortInstitution(link.institution_primary)}${link.institution_secondary ? `, also ${shortInstitution(link.institution_secondary)}` : ''}`);
  if (note) parts.push(note);
  return parts.join('. ') + '.';
}

const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());

/** Interactive dot (a button). */
export function dotButton(link, { onSelect } = {}) {
  const b = h('button', { type: 'button', class: 'dot', 'data-link': link.link_id, 'data-entity': link.entity_id, tabindex: -1 });
  b._link = link;
  if (onSelect) b.addEventListener('click', () => onSelect(link.entity_id, b));
  return b;
}

/**
 * Update a dot. `display` is its match state; `ring` is 'selected' (the clicked dot: black ring as on hover)
 * or null; `note` is the state line for the label and tooltip ('' when there is nothing to say).
 */
export function updateDot(el, { display, ring, note }) {
  if (el.dataset.status !== display) el.dataset.status = display;
  el.dataset.note = note;
  el.classList.toggle('is-selected', ring === 'selected');
  const label = dotLabel(el._link, note);
  if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
}

/**
 * Display options for a link’s dot. `selectedLink` is the link_id of the clicked dot (UI-only, not in the URL).
 * The match status (“Matches”, “Secondary match”, “No match”), plus “· selected” on the clicked dot.
 * Nothing active: no note (“Selected” alone on a clicked dot).
 */
export function dotView(link, view, selectedLink, copy) {
  const sameItem = link.entity_id === view.selectedEntity;
  const clicked = sameItem && link.link_id === selectedLink;
  const t = copy.dot;
  const st = statusText(view.statusById.get(link.link_id));
  let note = [st && cap(st), clicked ? t.selectedSuffix : ''].filter(Boolean).join(' · ');
  if (!st && clicked) note = t.selected;
  return {
    display: view.statusById.get(link.link_id),
    // The item is a criterion, so its dots already show as matches; only the clicked dot gets a ring.
    ring: clicked ? 'selected' : null,
    note,
  };
}

/**
 * Roving tabindex + arrow keys inside a container of dots (BUILD_SPEC 10).
 * Left/Right ±1, Up/Down ±rowLength, Home/End. `selector` picks the items (dots, or cards).
 */
export function enableRoving(container, rowLength = 6, selector = 'button.dot') {
  container.addEventListener('keydown', (ev) => {
    const dots = [...container.querySelectorAll(selector)];
    const i = dots.indexOf(document.activeElement);
    if (i === -1) return;
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: rowLength, ArrowUp: -rowLength }[ev.key];
    let j = null;
    if (delta !== undefined) j = Math.min(dots.length - 1, Math.max(0, i + delta));
    if (ev.key === 'Home') j = 0;
    if (ev.key === 'End') j = dots.length - 1;
    if (j === null) return;
    ev.preventDefault();
    dots[i].tabIndex = -1;
    dots[j].tabIndex = 0;
    dots[j].focus();
  });
  const items = [...container.querySelectorAll(selector)];
  for (const it of items) it.tabIndex = -1;
  if (items[0]) items[0].tabIndex = 0;
}
