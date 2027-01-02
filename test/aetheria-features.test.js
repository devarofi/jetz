import { describe, it, expect, afterEach, vi } from 'vitest';
import { Ae, notify, toCsv } from '../src/aetheria-ui/aetheria-ui.js';
import { Jetz, stateOf, listOf } from '../src/lib/jetz.js';
import { div } from '../src/lib/jetz-ui.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 20));
const mount = async view => {
	const host = document.createElement('div');
	document.body.appendChild(host);
	Jetz.mount(() => div(view), host);
	await tick();
	return host;
};
const key = (node, name, extra = {}) => node.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...extra }));
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

describe('Aetheria keyboard and new components', () => {
	afterEach(() => { document.body.innerHTML = ''; });

	it('moves between tabs with arrows and skips disabled ones', async () => {
		const onchange = vi.fn();
		await mount(Ae.Tabs({ onchange, tabs: [{ label: 'A', content: 'a' }, { label: 'B', disabled: true }, { label: 'C', content: 'c' }] }));
		key($('[role="tab"]'), 'ArrowRight'); await tick();
		expect(onchange).toHaveBeenLastCalledWith(2);
		expect($('[role="tabpanel"]').textContent).toContain('c');
		expect(document.activeElement.textContent).toBe('C');
	});

	it('keeps one accordion panel open when multiple is false', async () => {
		await mount(Ae.Accordion({ multiple: false, defaultOpen: [0], items: [{ title: 'A' }, { title: 'B' }] }));
		$$('.aetheria-accordion-trigger')[1].click(); await tick();
		expect($$('.aetheria-accordion-trigger').map(b => b.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
	});

	it('closes a modal with Escape and returns focus', async () => {
		const open = stateOf(false);
		const opener = document.body.appendChild(document.createElement('button'));
		await mount(Ae.Modal({ open, title: 'T', children: 'x' }));
		opener.focus(); open.value = true; await tick();
		expect(document.activeElement.getAttribute('aria-label')).toBe('Close dialog');
		key(document.activeElement, 'Escape'); await tick();
		expect(open.value).toBe(false);
		expect(document.activeElement).toBe(opener);
	});

	it('windows long pagination', async () => {
		await mount(Ae.Pagination({ totalPages: 500, currentPage: 250 }));
		const pages = $$('.aetheria-pagination-pages button').map(b => b.textContent);
		expect(pages).toEqual(['1', '249', '250', '251', '500']);
	});

	it('clamps NumericInput to its bounds', async () => {
		const value = stateOf(9);
		await mount(Ae.NumericInput({ value, min: 0, max: 10, step: 5 }));
		$('[aria-label^="Increase"]').click(); await tick();
		expect(value.value).toBe(10);
		expect($('[aria-label^="Increase"]').disabled).toBe(true);
	});

	it('sets Rating by click and arrows', async () => {
		const value = stateOf(1);
		await mount(Ae.Rating({ value }));
		$$('.aetheria-star')[3].click();
		key($('[role="slider"]'), 'ArrowLeft'); await tick();
		expect(value.value).toBe(3);
		expect($$('.aetheria-star.is-on')).toHaveLength(3);
	});

	it('tracks Stepper progress', async () => {
		const current = stateOf(0);
		await mount(Ae.Stepper({ current, steps: ['A', 'B', 'C'] }));
		$$('.aetheria-step')[2].click(); await tick();
		expect(current.value).toBe(2);
		expect($$('.aetheria-step.is-done')).toHaveLength(2);
	});

	it('removes chips from a listOf-backed set', async () => {
		const onremove = vi.fn();
		await mount(Ae.Chips({ items: listOf('a', 'b'), onremove }));
		$('[aria-label="Remove a"]').click(); await tick();
		expect($$('.aetheria-chip')).toHaveLength(1);
		expect(onremove.mock.calls[0][0]).toBe('a');
	});

	it('lists uploads and rejects large files', async () => {
		const onchange = vi.fn();
		await mount(Ae.FileUpload({ maxSize: 4, onchange }));
		const input = $('input[type="file"]');
		Object.defineProperty(input, 'files', { value: [new File(['ok'], 'a.txt'), new File(['too long'], 'b.txt')] });
		input.dispatchEvent(new Event('change', { bubbles: true })); await tick();
		expect($('[role="alert"]').textContent).toContain('b.txt');
		expect(onchange.mock.calls[0][0].map(f => f.name)).toEqual(['a.txt']);
	});

	it('shows and dismisses a toast', async () => {
		notify('Saved', { variant: 'success', duration: 0 });
		expect($('[role="status"]').textContent).toContain('Saved');
		$('[aria-label="Dismiss notification"]').click();
		expect($('.aetheria-toast')).toBeNull();
	});

	it('selects and expands tree nodes by keyboard', async () => {
		const onselect = vi.fn();
		await mount(Ae.TreeView({ onselect, nodes: [{ label: 'root', children: [{ label: 'leaf' }] }] }));
		key($('.aetheria-tree-label'), 'ArrowRight'); await tick();
		expect($$('.aetheria-tree-label')).toHaveLength(2);
		$$('.aetheria-tree-label')[1].click();
		expect(onselect.mock.calls[0][0].label).toBe('leaf');
	});

	it('labels text fields', async () => {
		await mount(Ae.TextInput({ label: 'Email', name: 'email' }));
		expect($('input').labels[0].textContent).toContain('Email');
	});

	it('escapes CSV and neutralizes formulas', () => {
		expect(toCsv([['a,b', 'q"t', '=SUM(A1)', -5]])).toBe('"a,b","q""t",\'=SUM(A1),-5');
	});
});

describe('Aetheria accessible names and autocomplete', () => {
	afterEach(() => { document.body.innerHTML = ''; });

	it('lets the keyboard reach autocomplete suggestions', async () => {
		const onselect = vi.fn();
		await mount(Ae.Autocomplete({ items: ['Apple', 'Apricot'], onselect }));
		const field = $('input');
		field.value = 'Ap';
		field.dispatchEvent(new Event('input', { bubbles: true })); await tick();
		key(field, 'ArrowDown');
		expect(document.activeElement.textContent).toBe('Apple');
		key(document.activeElement, 'ArrowDown');
		expect(document.activeElement.textContent).toBe('Apricot');
		document.activeElement.click();
		expect(onselect).toHaveBeenCalledWith('Apricot');
	});

	it('names sliders and icon buttons', async () => {
		await mount(div(Ae.Slider({}), Ae.IconButton({ icon: 'star' })));
		expect($('input[type="range"]').getAttribute('aria-label')).toBe('Value');
		expect($('button').getAttribute('aria-label')).toBe('star');
	});
});
