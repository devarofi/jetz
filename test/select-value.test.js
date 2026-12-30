import { describe, it, expect, beforeEach } from 'vitest';
import { Jetz, ifElse, listOf, loop, stateOf } from '../src/lib/jetz.js';
import { div, optgroup, option, select } from '../src/lib/jetz-ui.js';

const mount = element => {
	const target = document.createElement('div');
	document.body.append(target);
	Jetz.mount(element, target);
	return target.querySelector('select');
};
const options = () => [option({ value: 'a' }, 'A'), option({ value: 'b' }, 'B'), option({ value: 'c' }, 'C')];

beforeEach(() => { document.body.innerHTML = ''; });

describe('initial value of a <select>', () => {
	it('selects the bound state on mount and keeps following it', () => {
		const pick = stateOf('b');
		const node = mount(() => div(select({ bind: pick }, ...options())));
		expect(node.value).toBe('b');
		pick.value = 'c';
		expect(node.value).toBe('c');
		node.value = 'a';
		node.dispatchEvent(new Event('input'));
		expect(pick.value).toBe('a');
	});

	it('applies a plain value attribute', () => {
		expect(mount(() => div(select({ value: 'c' }, ...options()))).value).toBe('c');
	});

	it('applies when the options come from loop()', () => {
		const items = listOf('a', 'b', 'c');
		const node = mount(() => div(select({ bind: stateOf('b') }, loop(items, v => option({ value: v }, v)))));
		expect(node.value).toBe('b');
	});

	it('applies when the options come from ifElse()', () => {
		const node = mount(() => div(select({ bind: stateOf('b') }, ifElse(() => true, () => options()))));
		expect(node.value).toBe('b');
	});

	it('leaves a select without a value on its first option', () => {
		expect(mount(() => div(select(...options()))).value).toBe('a');
	});
});

// options are watched with a MutationObserver, which reports after the current task
const settle = () => new Promise(resolve => setTimeout(resolve));
const itemOption = v => option({ value: v }, v);

describe('options that change after mount', () => {
	it('selects the bound value once its option arrives', async () => {
		const items = listOf();
		const pick = stateOf('b');
		const node = mount(() => div(select({ bind: pick }, loop(items, itemOption))));
		items.set(['a', 'b', 'c']);
		await settle();
		expect(node.value).toBe('b');
		expect(pick.value).toBe('b');
	});

	it('keeps the user choice when the list is replaced', async () => {
		const items = listOf('a', 'b');
		const pick = stateOf('a');
		const node = mount(() => div(select({ bind: pick }, loop(items, itemOption))));
		node.value = 'b';
		node.dispatchEvent(new Event('input'));
		node.dispatchEvent(new Event('change'));
		items.set(['c', 'a', 'b']);
		await settle();
		expect(node.value).toBe('b');
	});

	it('does not push an unbound select back to its initial value', async () => {
		const items = listOf('a', 'b');
		const node = mount(() => div(select({ value: 'a' }, loop(items, itemOption))));
		node.value = 'b';
		node.dispatchEvent(new Event('change'));
		items.push('c');
		await settle();
		expect(node.value).toBe('b');
	});

	it('follows options inside an optgroup and an ifElse() branch', async () => {
		const items = listOf();
		const ready = stateOf(false);
		const grouped = mount(() => div(select({ bind: stateOf('b') }, optgroup({ label: 'g' }, loop(items, itemOption)))));
		items.set(['a', 'b']);
		await settle();
		expect(grouped.value).toBe('b');

		document.body.innerHTML = '';
		const branched = mount(() => div(select({ bind: stateOf('c') }, ifElse(() => ready.value, () => options(), () => itemOption('a')))));
		ready.value = true;
		await settle();
		expect(branched.value).toBe('c');
	});

	it('stops watching once the select is released', async () => {
		const items = listOf('a');
		const node = mount(() => div(select({ bind: stateOf('b') }, loop(items, itemOption))));
		Jetz.unmount(node.parentNode.parentNode);
		node.append(new Option('a', 'a'), new Option('b', 'b'));
		await settle();
		expect(node.value).toBe('a');
	});
});
