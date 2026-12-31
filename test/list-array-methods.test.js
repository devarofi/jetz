// The native array mutators have to go through the list, or the page and
// `size` keep showing the old items.
import { describe, it, expect, beforeEach } from 'vitest';
import { Jetz, computed, listOf, loop, sequenceOf } from '../src/lib/jetz.js';
import { div, li, p, ul } from '../src/lib/jetz-ui.js';

let host;
beforeEach(() => {
	document.body.innerHTML = '<div id="host"></div>';
	host = document.getElementById('host');
});

const shown = () => [...host.querySelectorAll('li')].map(node => node.textContent).join(',');

const renderings = {
	'loop()': list => loop(list, item => li(item.label ?? item)),
	'keyed loop()': list => loop(list, item => String(item.id ?? item), item => li(item.label ?? item))
};

describe.each(Object.entries(renderings))('native mutators with %s', (_name, render) => {
	function setup(...items) {
		const list = listOf(...items);
		Jetz.mount(div(ul(li('first'), render(list), li('last'))), host);
		const state = computed(() => `${list.size}:${list.value.join(',')}`);
		const check = expected => {
			const inner = expected.join(',');
			expect(shown()).toBe(['first', ...expected, 'last'].join(','));
			expect(list.values.join(',')).toBe(inner);
			expect(Array.from(list).join(',')).toBe(inner);
			expect(state.value).toBe(`${expected.length}:${inner}`);
		};
		return { list, check };
	}

	it('pop() and shift() return the item and drop its row', () => {
		const { list, check } = setup('a', 'b', 'c');
		expect(list.pop()).toBe('c');
		check(['a', 'b']);
		expect(list.shift()).toBe('a');
		check(['b']);
		list.pop();
		expect(list.pop()).toBeUndefined();
		expect(list.shift()).toBeUndefined();
		check([]);
	});

	it('unshift() prepends and returns the new size', () => {
		const { list, check } = setup('c');
		expect(list.unshift('a', 'b')).toBe(3);
		check(['a', 'b', 'c']);
		expect(list.unshift()).toBe(3);
	});

	it('splice() follows the array contract', () => {
		const { list, check } = setup('a', 'b', 'c', 'd');
		expect(list.splice(1, 2, 'x')).toEqual(['b', 'c']);
		check(['a', 'x', 'd']);
		expect(list.splice(-1)).toEqual(['d']);
		check(['a', 'x']);
		expect(list.splice(1, 0, 'y')).toEqual([]);
		check(['a', 'y', 'x']);
		expect(list.splice()).toEqual([]);
		expect(list.splice(0)).toEqual(['a', 'y', 'x']);
		check([]);
	});

	it('reverse() reorders in place and returns the list', () => {
		const { list, check } = setup('a', 'b', 'c');
		expect(list.reverse()).toBe(list);
		check(['c', 'b', 'a']);
		list.push('z');
		check(['c', 'b', 'a', 'z']);
	});
});

describe('native mutators on special lists', () => {
	it('keeps equal values of a sequence separate', () => {
		const list = sequenceOf('a');
		Jetz.mount(div(ul(loop(list, item => li(item)))), host);
		list.unshift('a');
		list.splice(2, 0, 'a');
		expect(shown()).toBe('a,a,a');
		list.pop();
		list.shift();
		expect(shown()).toBe('a');
		expect(list.size).toBe(1);
	});

	it('saves a remembered list', () => {
		const list = listOf('a', 'b').asRemember('mutators');
		const saved = () => localStorage.getItem('app-remember-state') ?? '';
		list.unshift('u');
		list.splice(1, 0, 's');
		expect(saved()).toContain('[\\"u\\",\\"s\\",\\"a\\",\\"b\\"]');
		list.reverse();
		list.pop();
		list.shift();
		expect(saved()).toContain('[\\"a\\",\\"s\\"]');
	});
});

describe('fill(), copyWithin() and writes into a sequence', () => {
	const render = list => {
		Jetz.mount(div(ul(loop(list, item => li(item)))), host);
		return computed(() => `${list.size}:${list.value.join(',')}`);
	};

	it('fill() and copyWithin() update the page and return the list', () => {
		const list = listOf('a', 'b', 'c', 'd');
		const state = render(list);
		expect(list.copyWithin(0, 2)).toBe(list);
		expect(shown()).toBe('c,d,c,d');
		expect(list.fill('z', 1, 3)).toBe(list);
		expect(shown()).toBe('c,z,z,d');
		expect(state.value).toBe('4:c,z,z,d');
		expect(Array.from(list).join(',')).toBe('c,z,z,d');
	});

	it('set(), insertAt(), replaceAt() and fill() keep equal values separate', () => {
		const list = sequenceOf('a');
		render(list);
		const wrapped = () => list.values.every(value => typeof value === 'object');
		list.set(['b', 'b']);
		expect(wrapped()).toBe(true);
		list.insertAt(1, 'b');
		list.replaceAt(0, 'b');
		expect(wrapped()).toBe(true);
		list.fill('b');
		expect(wrapped()).toBe(true);
		expect(new Set(list.values).size).toBe(3);
		expect(shown()).toBe('b,b,b');
	});
});
