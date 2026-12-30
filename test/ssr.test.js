// @vitest-environment node
// The server has no DOM of its own: these tests run in plain Node so that
// renderToString() has to provide one, the way it does in production.
import { describe, it, expect, vi } from 'vitest';
import { renderToString, serialize } from '../src/lib/server.js';
import {
	Component, Jetz, clientOnly, computed, defer, effect, ifElse, isServer, listOf, loop,
	onCreate, onDestroy, onMount, onUpdate, rememberOf, stateOf
} from '../src/lib/jetz.js';
import { div, input, option, p, select, textarea } from '../src/lib/jetz-ui.js';
import { sessionOf } from '../src/lib/jetz-session.js';

const html = (app, options) => renderToString(app, options).html;

describe('renderToString', () => {
	it('renders elements, attributes and state text', () => {
		const name = stateOf('Jetz');
		expect(html(() => div({ class: 'a', title: name }, 'Hi ', name)))
			.toBe('<div class="a" title="Jetz">Hi Jetz</div>');
	});

	it('passes data to createApp without sharing it between renders', () => {
		const app = data => p(stateOf(data.name));
		expect(html(app, { data: { name: 'one' } })).toBe('<p>one</p>');
		expect(html(app, { data: { name: 'two' } })).toBe('<p>two</p>');
	});

	it('escapes text and attribute values', () => {
		const out = html(() => div({ title: '"><b>' }, stateOf('<script>x</script>')));
		expect(out).not.toContain('<script>');
		expect(out).toContain('&lt;script&gt;');
		expect(out).toContain('title="&quot;');
	});

	it('renders conditionals and lists as final HTML', () => {
		const out = html(() => div(
			div(p({ if: () => false }, 'no'), p({ else: null }, 'else')),
			div(ifElse(() => true, () => p('branch'))),
			div(loop(listOf(1, 2), i => p(i)))
		));
		expect(out).toBe('<div><div><p>else</p></div><div><p>branch</p></div><div><p>1</p><p>2</p></div></div>');
	});

	it('writes bound form values into the markup', () => {
		const out = html(() => div(
			input({ type: 'checkbox', bind: stateOf(true) }),
			input({ type: 'text', bind: stateOf('typed') }),
			textarea({ bind: stateOf('long\ntext') }),
			select({ bind: stateOf('b') }, option({ value: 'a' }, 'A'), option({ value: 'b' }, 'B'))
		));
		expect(out).toContain('<input type="checkbox" checked="">');
		expect(out).toContain('value="typed"');
		expect(out).toContain('<textarea>long\ntext</textarea>');
		expect(out).toContain('<option value="b" selected="">B</option>');
		expect(out).not.toContain('<select value');
	});

	it('leaves password values out of the response', () => {
		expect(html(() => input({ type: 'password', bind: stateOf('secret') }))).not.toContain('secret');
	});

	it('accepts a Component class', () => {
		class App extends Component {
			render() { return p('class'); }
		}
		expect(html(App)).toBe('<p>class</p>');
	});

	it('returns styles added during the render, once per render', () => {
		const app = () => { Jetz.style('p{color:red}'); return p('x'); };
		expect(renderToString(app).head).toBe('<style>p{color:red}</style>');
		expect(renderToString(app).head).toBe('<style>p{color:red}</style>');
		expect(document.head.childNodes.length).toBe(0);
	});
});

describe('server mode', () => {
	it('runs onCreate and effect, but no hook that needs a page', () => {
		const calls = [];
		class Child extends Component {
			onCreate() { calls.push('class onCreate'); }
			onMount() { calls.push('class onMount'); }
			onUpdate() { calls.push('class onUpdate'); }
			onDestroy() { calls.push('class onDestroy'); }
			onRendered() { calls.push('class onRendered'); }
			render() { return p('child'); }
		}
		const count = stateOf(0);
		const app = () => {
			onCreate(() => calls.push('onCreate'));
			onMount(() => calls.push('onMount'));
			onUpdate(() => calls.push('onUpdate'));
			onDestroy(() => calls.push('onDestroy'));
			effect(() => { calls.push('effect'); return () => calls.push('cleanup'); });
			count.value++;
			return div(new Child(), p({ if: () => false }, 'x'), p('r').onRendered(() => calls.push('onRendered')));
		};
		html(app);
		expect(calls.sort()).toEqual(['class onCreate', 'cleanup', 'effect', 'onCreate']);
	});

	it('is flagged only while rendering', () => {
		let during;
		html(() => { during = isServer; return p('x'); });
		expect(during).toBe(true);
		expect(isServer).toBe(false);
	});

	it('does not start deferred tasks', () => {
		const task = vi.fn();
		const loading = stateOf(false);
		vi.useFakeTimers();
		html(() => { defer(task, { loadingState: loading }); return p('x'); });
		vi.runAllTimers();
		vi.useRealTimers();
		expect(task).not.toHaveBeenCalled();
		expect(loading.value).toBe(false);
	});

	it('renders remembered and session values from their defaults', () => {
		const out = html(() => {
			const session = sessionOf({ user: 'guest' });
			return p(rememberOf('ssr-theme', 'light'), ' ', session.user);
		});
		expect(out).toBe('<p>light guest</p>');
	});

	it('renders the clientOnly fallback', () => {
		expect(html(() => div(clientOnly(() => p('chart'), () => p('loading')))))
			.toBe('<div><p>loading</p></div>');
		expect(html(() => div(clientOnly(() => p('chart'))))).toBe('<div></div>');
	});
});

describe('cleanup', () => {
	it('leaves nothing bound to module-level state after many renders', () => {
		const shared = stateOf('x');
		const flag = stateOf(false);
		const items = listOf(1, 2);
		const app = () => {
			effect(() => shared.value);
			const upper = computed(() => shared.value.toUpperCase());
			return div(
				{ title: shared },
				shared, upper,
				p({ if: () => flag.value }, shared),
				ifElse(() => !flag.value, () => p(shared)),
				div(loop(items, i => p(i, shared)))
			);
		};
		const first = html(app);
		for (let i = 0; i < 100; i++) expect(html(app)).toBe(first);
		expect(shared.subscriberCount).toBe(0);
		expect(flag.subscriberCount).toBe(0);
		expect(shared.container.length).toBe(0);
		expect(items.parentElement.length).toBe(0);
		expect(Jetz.remountByAttr.length).toBe(0);
		expect(Jetz.liveLifecycles).toBe(0);
	});

	it('recovers after a render that throws', () => {
		const shared = stateOf('x');
		expect(() => html(() => div(p(shared), () => { throw new Error('boom'); }))).toThrow('boom');
		expect(isServer).toBe(false);
		expect(shared.container.length).toBe(0);
		expect(html(() => p('ok'))).toBe('<p>ok</p>');
	});

	it('rejects nested, async and non-function apps', () => {
		expect(() => html(() => { html(() => p('inner')); return p('outer'); })).toThrow('inside another');
		expect(() => html(async () => p('x'))).toThrow('synchronous');
		expect(() => html(p('x'))).toThrow(TypeError);
	});
});

describe('handing over to the client', () => {
	it('mounts over an emptied server target and stays reactive', () => {
		const count = stateOf(1);
		const app = () => p('Count: ', count);
		const target = document.createElement('div');
		document.body.append(target);
		target.innerHTML = html(app);
		target.replaceChildren();
		Jetz.mount(app, target);
		count.value = 2;
		expect(target.innerHTML).toBe('<p>Count: 2</p>');
		Jetz.unmount(target);
		target.remove();
	});
});

describe('serialize', () => {
	it('cannot close the surrounding script element', () => {
		const text = serialize({ a: '</script><script>alert(1)</script>' });
		expect(text).not.toContain('<');
		expect(JSON.parse(text).a).toBe('</script><script>alert(1)</script>');
	});

	it('writes states as their current value', () => {
		expect(JSON.parse(serialize({ user: stateOf({ name: 'D' }), n: stateOf(2) })))
			.toEqual({ user: { name: 'D' }, n: 2 });
	});

	it('turns undefined into null', () => {
		expect(serialize(undefined)).toBe('null');
	});
});
