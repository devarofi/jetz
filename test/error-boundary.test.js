import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Jetz, errorBoundary, stateOf, listOf, loop, ifElse, computed, onDestroy, onMount, Component, listen } from '../src/lib/jetz.js';
import { div, p, ul, li, button, css, input } from '../src/lib/jetz-ui.js';
import { renderToString } from '../src/lib/server.js';

let reported;
beforeEach(() => {
	document.body.innerHTML = '<div id="app"></div>';
	reported = [];
	Jetz.errorHandler = (error, info) => reported.push({ message: error.message, ...info });
});
afterEach(() => {
	Jetz.unmount('#app');
	Jetz.errorHandler = null;
});
const app = () => document.getElementById('app');
const mount = view => Jetz.mount(view, '#app');
const fallback = () => p('fallback');
const Broken = () => { throw new Error('boom'); };

describe('errorBoundary', () => {
	it('keeps the rest of the page when a component throws', () => {
		mount(div(p('header'), errorBoundary(Broken, error => p(`failed: ${error.message}`)), p('footer')));
		expect(app().textContent).toBe('headerfailed: boomfooter');
		expect(reported).toEqual([{ message: 'boom', source: 'errorBoundary', component: 'Broken' }]);
	});

	it('renders nothing without a fallback', () => {
		mount(div(p('header'), errorBoundary(Broken)));
		expect(app().textContent).toBe('header');
	});

	it('leaves a healthy component unwrapped', () => {
		mount(div(errorBoundary(() => p('fine'), fallback)));
		expect(app().innerHTML).toBe('<div><p>fine</p></div>');
		expect(reported).toEqual([]);
	});

	it.each([
		['a bare function child', () => div('a', div(() => { throw new Error('boom'); }))],
		['a computed child', () => div(computed(() => { throw new Error('boom'); }))],
		['a nested component', () => div(p('partial'), div(Broken))],
		['a loop row', () => ul(loop(listOf(1, 2), n => { if (n === 2) throw new Error('boom'); return li(n); }))],
		['an ifElse branch', () => div(ifElse(() => true, Broken))],
		['a bad bind', () => div(input({ bind: undefined }))],
	])('catches %s, which only runs at render', (_, component) => {
		mount(div(errorBoundary(component, fallback), p('footer')));
		expect(app().textContent).toBe('fallbackfooter');
		expect(reported).toHaveLength(1);
	});

	it('catches a class component and can be the root', () => {
		class Bad extends Component { render() { throw new Error('boom'); } }
		mount(() => errorBoundary(Bad, fallback));
		expect(app().textContent).toBe('fallback');
		expect(reported[0].component).toBe('Bad');
	});

	it('releases what the failed render had wired up', () => {
		const state = stateOf(0);
		const destroyed = vi.fn();
		const listened = vi.fn();
		const Child = () => { onDestroy(destroyed); return p(state); };
		mount(div(errorBoundary(() => div(Child, listen(listened), div({ title: () => `${state.value}` }), Broken), fallback)));
		const runs = listened.mock.calls.length;
		state.value = 1;
		expect(listened.mock.calls.length).toBe(runs);
		expect(destroyed).toHaveBeenCalledOnce();
		expect(app().textContent).toBe('fallback');
	});

	it('works as a loop row, for rows added later', () => {
		const rows = listOf(1);
		const Row = n => () => { if (n === 2) throw new Error('boom'); return li(n); };
		mount(div(ul(loop(rows, n => errorBoundary(Row(n), () => li('bad row'))))));
		rows.push(2);
		rows.push(3);
		expect([...app().querySelectorAll('li')].map(node => node.textContent)).toEqual(['1', 'bad row', '3']);
		rows.removeAt(1);
		expect(app().textContent).toBe('13');
	});

	it('works as an ifElse branch that fails later, and recovers', () => {
		const open = stateOf(false);
		mount(div(ifElse(() => open.value, () => errorBoundary(Broken, fallback), () => p('closed'))));
		open.value = true;
		expect(app().textContent).toBe('fallback');
		open.value = false;
		expect(app().textContent).toBe('closed');
	});

	it('runs the hooks and events of a fallback component', () => {
		const mounted = vi.fn();
		const clicked = vi.fn();
		const Fallback = () => { onMount(mounted); return button('retry', { onclick: clicked }); };
		mount(div(errorBoundary(Broken, Fallback)));
		app().querySelector('button').click();
		expect(mounted).toHaveBeenCalledOnce();
		expect(clicked).toHaveBeenCalledOnce();
	});

	it('lets an outer boundary take a failing fallback', () => {
		mount(div(errorBoundary(() => errorBoundary(Broken, Broken), fallback)));
		expect(app().textContent).toBe('fallback');
	});

	it('renders the fallback on the server and reports through onError', () => {
		const errors = [];
		const { html, status } = renderToString(
			() => div(p('header'), errorBoundary(() => div(div(() => { throw new Error('boom'); })), fallback)),
			{ onError: error => errors.push(error.message) });
		expect(html).toBe('<div><p>header</p><p>fallback</p></div>');
		expect(status).toBe(200);
		expect(errors).toEqual(['boom']);
	});

	it.each([
		['on both sides', true],
		['only in the browser', false],
	])('hydrates when the render fails %s', (_, serverFails) => {
		let fails = serverFails;
		const view = () => div(p('header'),
			errorBoundary(() => div(p('body'), div(() => { if (fails) throw new Error('boom'); return 'ok'; })), fallback),
			button('after'));
		app().innerHTML = renderToString(view, { hydratable: true }).html;
		fails = true;
		Jetz.hydrate(view, '#app');
		expect(app().textContent).toBe('headerfallbackafter');
		expect(app().querySelectorAll('p')).toHaveLength(2);
	});
});

describe('replaceClass', () => {
	it.each([
		['a RegExp', /count-\d+/, 'x', 'a x b'],
		['a global RegExp', /count-\d+/g, 'x', 'a x b'],
		['an exact name', 'count-1', 'x', 'a x count-2 b'],
		['a name that is absent', 'count', 'x', 'a count-1 count-2 b'],
		['an empty replacement', /count-\d+/, '', 'a b'],
	])('takes %s, before and after mount', (_, target, next, expected) => {
		const before = div({ class: 'a count-1 count-2 b' });
		before.replaceClass(target, next);
		const after = div({ class: 'a count-1 count-2 b' });
		mount(div(before, after));
		after.replaceClass(target, next);
		expect([before.o.className, after.o.className]).toEqual([expected, expected]);
	});
});

describe('element helpers before mount', () => {
	it('apply once the element is rendered', () => {
		const box = div('Hello', { 'data-user-id': '7', class: 'base' });
		box.addAttr('title', 'Greetings').addClass('active').removeClass('base').disable();
		box.toggleClass('open');
		expect([box.attr('title'), box.attr('class'), box.data('userId')]).toEqual(['Greetings', 'active open', '7']);
		box.off('click', () => {});
		mount(div(box));
		expect(box.o.outerHTML).toBe('<div data-user-id="7" class="active open" title="Greetings" disabled="disabled">Hello</div>');
	});

	it('removeAttr, enable, value', () => {
		const field = input({ title: 't' });
		field.disable().enable().removeAttr('title');
		field.value('typed');
		expect(field.value()).toBe('typed');
		mount(div(field));
		expect([field.o.value, field.o.hasAttribute('title'), field.o.disabled]).toEqual(['typed', false, false]);
	});

	it('text() and empty() replace the content but keep directives', () => {
		const replaced = div('old', p('child'), css`kept`);
		replaced.text('new').append(p('more'));
		const emptied = div('old', p('child'));
		emptied.empty();
		mount(div(replaced, emptied));
		expect(replaced.o.outerHTML).toBe('<div class="kept">new<p>more</p></div>');
		expect(emptied.o.outerHTML).toBe('<div></div>');
	});

	it('wait for reactive classes', () => {
		const name = stateOf('one');
		const box = div({ class: name });
		box.addClass('extra');
		mount(div(box));
		expect(box.o.className).toBe('one extra');
	});
});
