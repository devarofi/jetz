// @vitest-environment jsdom
import { test, expect } from 'vitest';
import { Jetz, listOf, loop } from '../packages/jetz/src/jetz.js';
import { ul, li } from '../packages/jetz/src/jetz-ui.js';

test('keyed reconciliation matches model under random edits', () => {
  let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  let id = 0; const make = () => ({ id: ++id });
  for (const [head, foot, multi] of [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,1,1]]) {
    const host = document.createElement('div');
    const rows = listOf();
    const view = r => multi ? [li('a' + r.id), li('b' + r.id)] : li('a' + r.id);
    Jetz.mount(ul(head ? li('H') : null, loop(rows, r => r.id, view), foot ? li('F') : null), host);
    let model = [];
    for (let step = 0; step < 600; step++) {
      const next = model.slice(); const op = rnd(8), at = () => rnd(next.length || 1);
      if (op === 0) next.splice(at(), 0, make(), make());
      else if (op === 1) next.splice(at(), 1 + rnd(3));
      else if (op === 2 && next.length > 1) { const a = at(), b = at(); [next[a], next[b]] = [next[b], next[a]]; }
      else if (op === 3) next.sort(() => rnd(3) - 1);
      else if (op === 4 && next.length) { const i = at(); next[i] = { id: next[i].id }; }
      else if (op === 5 && next.length) next.push(next.shift());
      else if (op === 6) { if (rnd(5) === 0) next.length = 0; }
      else next.push(make());
      model = next;
      const before = new Set(host.querySelectorAll('li'));
      rows.set(model.slice());
      const text = [...host.querySelectorAll('li')].map(n => n.textContent).filter(t => t !== 'H' && t !== 'F');
      const want = model.flatMap(r => multi ? ['a' + r.id, 'b' + r.id] : ['a' + r.id]);
      expect(text, `case ${head}${foot}${multi} step ${step} op ${op}`).toEqual(want);
    }
    Jetz.unmount(host);
  }
});
