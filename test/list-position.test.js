import { describe, it, expect, beforeEach } from 'vitest';
import { Jetz, ifElse, listOf, listen, loop, stateOf } from '../src/lib/jetz.js';
import { div, li, span, ul } from '../src/lib/jetz-ui.js';

const mount = app => {
	const target = document.createElement('div');
	document.body.append(target);
	Jetz.mount(app, target);
	return target;
};
const keyed = items => loop(items, v => v, v => li(v));
const plain = items => loop(items, v => li(v));

beforeEach(() => { document.body.innerHTML = ''; });

describe.each([['keyed', keyed], ['plain', plain]])('%s loop() between siblings', (_name, list) => {
	// every mutation is checked against the same expectation: head, the items, tail
	const changes = {
		'push': items => items.push('d'),
		'insert first': items => items.insertAt(0, 'x'),
		'insert middle': items => items.insertAt(1, 'x'),
		'reorder': items => items.set(['c', 'a', 'b']),
		'reorder and add': items => items.set(['b', 'a', 'z']),
		'replace all': items => items.set(['p', 'q']),
		'clear then refill': items => { items.set([]); items.set(['r']); },
		'remove': items => items.removeAt(1)
	};

	it.each(Object.keys(changes))('keeps its place after %s', change => {
		const items = listOf('a', 'b', 'c');
		const target = mount(() => ul(li('<'), list(items), li('>')));
		changes[change](items);
		expect(target.textContent).toBe(`<${items.values.join('')}>`);
	});

	it('keeps two neighbouring lists apart', () => {
		const left = listOf('a'), right = listOf('b');
		const target = mount(() => ul(list(left), list(right)));
		left.push('c');
		right.insertAt(0, 'd');
		expect(target.textContent).toBe('acdb');
		left.set([]);
		left.set(['e']);
		expect(target.textContent).toBe('edb');
	});
});

describe('loop() returned from an ifElse() branch', () => {
	it('renders rows in place, follows the list and leaves with the branch', () => {
		const items = listOf('a', 'b');
		const on = stateOf(true);
		const target = mount(() => div(span('<'), ifElse(() => on.value, () => keyed(items), () => span('off')), span('>')));
		expect(target.querySelectorAll('li')).toHaveLength(2);
		items.push('c');
		expect(target.textContent).toBe('<abc>');
		on.value = false;
		expect(target.textContent).toBe('<off>');
		items.push('d');
		expect(target.textContent).toBe('<off>');
		on.value = true;
		expect(target.textContent).toBe('<abcd>');
		items.set(['d', 'a']);
		expect(target.textContent).toBe('<da>');
		expect(items.parentElement).toHaveLength(1);
	});

	it('works when the list sits in an array with other content', () => {
		const items = listOf('a');
		const target = mount(() => div(ifElse(() => true, () => ['[', plain(items), ']']), '!'));
		items.push('b');
		expect(target.textContent).toBe('[ab]!');
	});
});

describe('listen() after a loop()', () => {
	it('still receives the last row as the previous node', () => {
		let previous;
		mount(() => ul(plain(listOf('a', 'b')), listen((_parent, node) => { previous = node; })));
		expect(previous.textContent).toBe('b');
	});
});
