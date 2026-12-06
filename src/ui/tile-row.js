// Tile row across the top of the main column (INSTRUCTIONS v2): the topics, the job categories or the
// institutions, depending on the starting point. A tile sets the same criterion as its dropdown; pressing it
// again clears it. No counts on the tiles (owner, 2026-12-06). Topic tiles show the full topic name; job and
// institution tiles their short label, with the full name as a tooltip.
import { JOB_NOT_SPECIFIED } from '../config.js';
import { h, fmt } from './dom.js';
import {
  orderedTopics, orderedJobs, institutionTiles, shortJob, shortInstitution, institutionName,
} from '../logic/view.js';

export function createTileRow(ctx) {
  const { model, copy, store, facts } = ctx;
  const t = copy.tiles;
  const paths = {
    topic: { values: orderedTopics(model), short: (v) => v, full: (v) => v },
    job: { values: orderedJobs(model), short: shortJob, full: (v) => v },
    institution: { values: institutionTiles(model), short: shortInstitution, full: institutionName },
  };

  const rows = {};
  for (const [by, p] of Object.entries(paths)) {
    const tiles = new Map();
    const headingId = `tiles-${by}-h`;
    const notes = [];
    if (by === 'job' && p.values.includes(JOB_NOT_SPECIFIED)) notes.push(`${JOB_NOT_SPECIFIED}: ${fmt(copy.jobPicker.notSpecifiedNote, facts)}`);
    if (by === 'institution') notes.push(model.hasInstitutions ? t.institution.note : t.institution.noData);
    const list = h('ul', { class: 'tile-row__tiles' }, p.values.map((v) => {
      const b = h('button', {
        type: 'button',
        class: `tile${v === JOB_NOT_SPECIFIED ? ' tile--muted' : ''}`,
        'aria-pressed': 'false',
        title: p.full(v) !== p.short(v) ? p.full(v) : null,
        onClick: () => store.set({ [by]: store.get()[by] === v ? '' : v }),
      }, h('span', { class: 'tile__name' }, p.short(v)));
      tiles.set(v, b);
      return h('li', {}, b);
    }));
    rows[by] = {
      tiles,
      el: h('section', { class: `tile-row tile-row--${by}`, 'aria-labelledby': headingId, hidden: true },
        h('h2', { class: 'tile-row__heading', id: headingId }, t[by].heading),
        p.values.length ? h('p', { class: 'small' }, t[by].explain) : null,
        p.values.length ? list : null,
        notes.map((n) => h('p', { class: 'small muted tile-row__note' }, n))),
    };
  }

  const el = h('div', { class: 'tile-rows' }, Object.values(rows).map((r) => r.el));
  return {
    el,
    update(state, view) {
      for (const [by, r] of Object.entries(rows)) {
        r.el.hidden = view.opening || state.by !== by;
        for (const [v, b] of r.tiles) b.setAttribute('aria-pressed', String(state[by] === v));
      }
    },
  };
}
