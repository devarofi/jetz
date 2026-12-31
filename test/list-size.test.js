import { describe, it, expect } from 'vitest';
import { batch, computed, effect, listOf, sequenceOf } from '../src/lib/jetz.js';

describe('list.size is a tracked read', () => {
	it('keeps a computed current through every kind of length change', () => {
		const list = listOf('a');
		const count = computed(() => list.size);
		list.push('b', 'c');
		expect(count.value).toBe(3);
		list.remove('c');
		expect(count.value).toBe(2);
		list.removeAt(0);
		expect(count.value).toBe(1);
		list.set(['x', 'y', 'z', 'w']);
		expect(count.value).toBe(4);
		list.clear();
		expect(count.value).toBe(0);
	});

	it('re-runs an effect, once for a whole batch', () => {
		const list = listOf();
		const seen = [];
		const stop = effect(() => { seen.push(list.size); });
		list.push(1);
		batch(() => { list.push(2); list.push(3); });
		stop();
		list.push(4);
		expect(seen).toEqual([0, 1, 3]);
	});

	it('works for sequences and computed-from-computed', () => {
		const tags = sequenceOf('a');
		const label = computed(() => `${tags.size} tag(s)`);
		tags.push('a');
		expect(label.value).toBe('2 tag(s)');
	});
});
