import { test, expect } from 'vitest';
import { batch, computed, stateOf } from '../packages/jetz/src/jetz.js';

test('computed notifies only when a primitive result changes', () => {
  const n = stateOf(1);
  const odd = computed(() => n.value % 2 === 1);
  const seen = [];
  odd.subscribe(v => seen.push(v));
  n.value = 3;
  batch(() => { n.value = 5; });
  expect(seen).toEqual([]);
  n.value = 4;
  batch(() => { n.value = 7; });
  expect(seen).toEqual([false, true]);
});

test('computed still notifies for an object mutated in place', () => {
  const n = stateOf(1);
  const box = { n: 0 };
  const view = computed(() => { box.n = n.value; return box; });
  let calls = 0;
  view.subscribe(() => calls++);
  n.value = 2;
  expect(calls).toBe(1);
});
