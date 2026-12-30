// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { installDom, renderToString } from '../src/lib/server.js';
import { Jetz, clientOnly, html, ifElse, listOf, loop, onMount, rememberOf, stateOf } from '../src/lib/jetz.js';
import { button, div, input, li, option, p, select, span, table, tbody, td, textarea, tr, ul } from '../src/lib/jetz-ui.js';
import { Router, asLink, route } from '../src/lib/jetz-router.js';

installDom();

const nodesOf = root => {
	const nodes = [];
	const walk = node => node.childNodes.forEach(child => { nodes.push(child); walk(child); });
	walk(root);
	return nodes;
};
const withoutComments = root => root.innerHTML.replace(/<!--.*?-->/g, '');

/** Server renders `app(model)`, the browser parses it, then hydrates a new model. */
function serve(app, model = () => ({}), options = {}) {
	const out = renderToString(() => app(model()), { hydratable: true, ...options });
	const target = document.createElement('div');
	document.body.append(target);
	target.innerHTML = out.html;
	return target;
}
function hydrate(app, model = () => ({})) {
	const target = serve(app, model);
	const server = nodesOf(target).filter(node => node.nodeType !== 8);
	const state = model();
	const onMismatch = vi.fn();
	Jetz.hydrate(() => app(state), target, { onMismatch });
	return { target, server, state, onMismatch };
}
const adopted = ({ target, server, onMismatch }) => {
	expect(onMismatch).not.toHaveBeenCalled();
	const now = new Set(nodesOf(target));
	expect(server.filter(node => !now.has(node)).map(node => node.textContent)).toEqual([]);
};

beforeEach(() => { document.body.innerHTML = ''; });

describe('Jetz.hydrate', () => {
	it('keeps the server nodes and attaches events and state to them', () => {
		const run = hydrate(
			s => div({ class: 'a' }, p('Count: ', s.count, ' items'), button({ onclick() { s.count.value++; } }, 'Add')),
			() => ({ count: stateOf(1) })
		);
		adopted(run);
		run.target.querySelector('button').click();
		expect(run.target.querySelector('p').textContent).toBe('Count: 2 items');
		expect(run.target.querySelector('p').childNodes).toHaveLength(3);
		expect(run.target.innerHTML).not.toContain('<!--');
	});

	it('handles empty text that fills in later', () => {
		const run = hydrate(s => p('a', s.text, 'b'), () => ({ text: stateOf('') }));
		adopted(run);
		run.state.text.value = '-';
		expect(run.target.textContent).toBe('a-b');
	});

	it('runs onMount once, after the whole tree is in place', () => {
		const seen = [];
		const Child = () => {
			onMount(() => seen.push(document.querySelectorAll('li').length));
			return li('x');
		};
		hydrate(() => ul(Child, li('y')));
		// the server render must not have run it
		expect(seen).toEqual([2]);
	});

	it('restores hidden branches so they can be shown later', () => {
		const run = hydrate(
			s => div(
				p({ if: () => s.on.value }, 'if'),
				p({ elseif: () => s.other.value }, 'elseif'),
				p({ else: null }, 'else'),
				span('end')
			),
			() => ({ on: stateOf(false), other: stateOf(false) })
		);
		adopted(run);
		expect(run.target.textContent).toBe('elseend');
		run.state.on.value = true;
		expect(run.target.textContent).toBe('ifend');
		run.state.on.value = false;
		run.state.other.value = true;
		expect(run.target.textContent).toBe('elseifend');
	});

	it('adopts the active ifElse() branch and swaps it', () => {
		const run = hydrate(
			s => div('a', ifElse(() => s.on.value, () => p('yes'), () => 'no'), 'b'),
			() => ({ on: stateOf(true) })
		);
		adopted(run);
		run.state.on.value = false;
		expect(run.target.textContent).toBe('anob');
		run.state.on.value = true;
		expect(run.target.textContent).toBe('ayesb');
	});

	it('adopts list rows and keeps reconciling them by key', () => {
		const run = hydrate(
			s => ul(li('head'), loop(s.items, item => item.id, item => li(item.name)), li('tail')),
			() => ({ items: listOf({ id: 1, name: 'one' }, { id: 2, name: 'two' }) })
		);
		adopted(run);
		const [, one, two] = run.target.querySelectorAll('li');
		run.state.items.set([run.state.items.at(1), run.state.items.at(0), { id: 3, name: 'three' }]);
		expect(run.target.textContent).toBe('headtwoonethreetail');
		expect(run.target.querySelectorAll('li')[1]).toBe(two);
		expect(run.target.querySelectorAll('li')[2]).toBe(one);
	});

	it('adopts html() blocks', () => {
		adopted(hydrate(() => div('a', html('<b>bold</b> and <i>it</i>'), 'z')));
	});

	it('takes the client value for text and classes, without a mismatch', () => {
		let theme = 'light';
		const app = () => div({ class: theme }, stateOf(theme));
		const target = serve(app);
		theme = 'dark';
		const onMismatch = vi.fn();
		Jetz.hydrate(app, target, { onMismatch });
		expect(target.innerHTML).toBe('<div class="dark">dark</div>');
		expect(onMismatch).not.toHaveBeenCalled();
	});

	it('keeps what the user typed, ticked and picked before hydration', () => {
		const model = () => ({ name: stateOf(''), ok: stateOf(false), note: stateOf('n'), pick: stateOf('a') });
		const app = s => div(
			input({ type: 'text', bind: s.name }),
			input({ type: 'checkbox', bind: s.ok }),
			textarea({ bind: s.note }),
			select({ bind: s.pick }, option({ value: 'a' }, 'A'), option({ value: 'b' }, 'B'))
		);
		const target = serve(app, model);
		const [text, box] = target.querySelectorAll('input');
		text.value = 'typed';
		box.checked = true;
		target.querySelector('textarea').value = 'longer';
		target.querySelector('select').value = 'b';
		const state = model();
		Jetz.hydrate(() => app(state), target);
		expect([state.name.value, state.ok.value, state.note.value, state.pick.value]).toEqual(['typed', true, 'longer', 'b']);
		expect([text.value, box.checked, target.querySelector('select').value]).toEqual(['typed', true, 'b']);
	});

	it('swaps a clientOnly() fallback after adopting it', () => {
		const run = hydrate(() => div(clientOnly(() => p('chart'), () => span('loading'))));
		expect(run.onMismatch).not.toHaveBeenCalled();
		expect(withoutComments(run.target)).toBe('<div><p>chart</p></div>');
	});

	it('works with a router and its link anchors', () => {
		window.history.replaceState(null, '', '/help');
		const createRouter = () => new Router(route('help', () => p('help', button(asLink('x'), 'go'))));
		const app = () => div(Jetz.$route.browser());
		const out = renderToString(app, { url: '/help', router: createRouter, hydratable: true });
		const target = document.body.appendChild(document.createElement('div'));
		target.innerHTML = out.html;
		const paragraph = target.querySelector('p');
		const router = createRouter();
		window.history.replaceState(null, '', '/help');
		Jetz.use(router);
		const onMismatch = vi.fn();
		Jetz.hydrate(app, target, { onMismatch });
		expect(onMismatch).not.toHaveBeenCalled();
		expect(target.querySelector('p')).toBe(paragraph);
		router.destroy();
	});

	it('mounts into an empty target', () => {
		const target = document.body.appendChild(document.createElement('div'));
		Jetz.hydrate(() => p('new'), target);
		expect(target.innerHTML).toBe('<p>new</p>');
	});
});

describe('hydration mismatch', () => {
	const mismatch = (server, client) => {
		const target = serve(() => server());
		const onMismatch = vi.fn();
		Jetz.hydrate(client, target, { onMismatch });
		const fresh = document.createElement('div');
		Jetz.mount(client, fresh);
		expect(withoutComments(target)).toBe(withoutComments(fresh));
		expect(onMismatch).toHaveBeenCalledTimes(1);
		return onMismatch.mock.calls[0][0];
	};

	it('rebuilds from a different element on', () => {
		const info = mismatch(() => div(p('a'), p('b')), () => div(p('a'), span('b'), p('c')));
		expect(info).toEqual({ expected: '<span>', found: '<p>', path: 'div' });
	});
	it('removes what the client does not render', () => {
		expect(mismatch(() => div(p('a'), p('b')), () => div(p('a'))).found).toBe('<p>');
	});
	it('adds what the server did not send', () => {
		expect(mismatch(() => div(), () => div(p('a'), 'text')).found).toBe('nothing');
	});
	it('keeps the rebuilt part reactive', () => {
		const count = stateOf(1);
		const target = serve(() => div(p('x')));
		Jetz.hydrate(() => div(span(count), ifElse(() => true, () => 'y')), target);
		count.value = 2;
		expect(withoutComments(target)).toBe('<div><span>2</span>y</div>');
	});
	it('covers a table the parser rewrote', () => {
		mismatch(() => table(tr(td('a'))), () => table(tr(td('a'))));
	});
	it('accepts a table written with its tbody', () => {
		adopted(hydrate(() => table(tbody(tr(td('a'))))));
	});
});

describe('hydration fuzz', () => {
	// small deterministic generator, so a failure can be replayed by its seed
	const random = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
	const shape = (next, depth) => {
		const kind = Math.floor(next() * (depth > 2 ? 3 : 7));
		const many = () => Array.from({ length: Math.floor(next() * 4) }, () => shape(next, depth + 1));
		if (kind === 0) return { kind: 'static', text: ['', 'a', 'b '][Math.floor(next() * 3)] };
		if (kind === 1) return { kind: 'state' };
		if (kind === 2) return { kind: 'list' };
		if (kind === 3) return { kind: 'ifElse', yes: many(), no: many() };
		if (kind === 4) return { kind: 'if', child: shape(next, depth + 1) };
		return { kind: 'element', children: many() };
	};
	const build = (node, s) => {
		if (node.kind === 'static') return node.text;
		if (node.kind === 'state') return s.text;
		if (node.kind === 'list') return loop(s.items, item => item, item => span(item, s.text));
		if (node.kind === 'ifElse') {
			return ifElse(() => s.flag.value,
				() => node.yes.map(child => build(child, s)),
				() => node.no.map(child => build(child, s)));
		}
		if (node.kind === 'if') {
			return div(span({ if: () => s.flag.value }, 'i'), span({ else: null }, 'e'), build(node.child, s));
		}
		return div(...node.children.map(child => build(child, s)));
	};
	const steps = [
		s => { s.text.value = ''; },
		s => { s.flag.value = !s.flag.value; },
		s => { s.items.set(['c', 'a', 'd']); },
		s => { s.text.value = 'z'; },
		s => { s.flag.value = !s.flag.value; },
		s => { s.items.set([]); },
		s => { s.items.set(['q']); }
	];

	it('behaves like a fresh mount for 300 random trees', () => {
		for (let seed = 1; seed <= 300; seed++) {
			const next = random(seed);
			const tree = { kind: 'element', children: Array.from({ length: 1 + Math.floor(next() * 4) }, () => shape(next, 0)) };
			const start = { text: next() < 0.3 ? '' : 't', flag: next() < 0.5, items: next() < 0.3 ? [] : ['a', 'b'] };
			const model = () => ({ text: stateOf(start.text), flag: stateOf(start.flag), items: listOf(...start.items) });
			const app = s => build(tree, s);

			const hydrated = hydrate(app, model);
			expect(hydrated.onMismatch, `seed ${seed}`).not.toHaveBeenCalled();
			const mounted = { state: model(), target: document.body.appendChild(document.createElement('div')) };
			Jetz.mount(() => app(mounted.state), mounted.target);

			expect(withoutComments(hydrated.target), `seed ${seed}`).toBe(withoutComments(mounted.target));
			steps.forEach((step, index) => {
				step(hydrated.state);
				step(mounted.state);
				expect(withoutComments(hydrated.target), `seed ${seed} step ${index}`).toBe(withoutComments(mounted.target));
			});
			Jetz.unmount(hydrated.target);
			Jetz.unmount(mounted.target);
			document.body.innerHTML = '';
		}
	});
});

describe('one state twice in an ifElse() branch', () => {
	it('renders and updates both places', () => {
		const text = stateOf('t');
		const target = document.body.appendChild(document.createElement('div'));
		Jetz.mount(() => div(ifElse(() => true, () => [text, text])), target);
		expect(target.textContent).toBe('tt');
		text.value = 'u';
		expect(target.textContent).toBe('uu');
	});
});
