/**
 * True only while `renderToString()` is rendering. It is a live binding, so read
 * it at render time: a module-level `if (!isServer)` runs at import, before any
 * render, and always sees `false`.
 */
export let isServer = false;

/**
 * Renders `fallback` on the server and `render` in the browser. While hydrating,
 * the server's fallback is adopted first and swapped for `render` afterwards.
 */
export function clientOnly(render, fallback = () => null) {
	// a function child: which side it is on is decided when it is appended
	return () => {
		if (isServer) return fallback();
		if (!_hydration) return render();
		const ready = stateOf(false);
		_hydration.after.push(() => ready.setState(true));
		return ifElse(() => ready.getValue(), render, fallback);
	};
}

/** True while a server render must leave the markers `Jetz.hydrate()` reads. */
let _hydratable = false;
/** The hydration pass in progress, or null. */
let _hydration = null;

/** Elements whose content the HTML parser reads as text, so it holds no markers. */
const textOnlyElements = new Set(['TEXTAREA', 'SCRIPT', 'STYLE', 'TITLE']);

/**
 * Hands server-rendered nodes to the render in the order it creates them. After
 * the first difference it stops handing out nodes: everything else is created,
 * lands after what was claimed, and the unclaimed server nodes are removed.
 */
class Hydration {
	/** Server nodes nobody has claimed yet. */
	pending = new Set();
	/** Server elements whose children may be claimed. */
	claimed = new WeakSet();
	/** Root elements, which are rendered without a parent. */
	roots = new WeakSet();
	cursors = new WeakMap();
	mismatch = null;
	/** Work to run once the page is interactive. */
	after = [];

	constructor(target) {
		this.target = target;
		this.claimed.add(target);
		const collect = node => node.childNodes.forEach(child => {
			this.pending.add(child);
			collect(child);
		});
		collect(target);
	}
	canClaim(parent) {
		return !this.mismatch && parent != null && this.claimed.has(parent);
	}
	/** The next unclaimed server node of `parent`, or null. */
	peek(parent) {
		let node = this.cursors.has(parent) ? this.cursors.get(parent) : parent.firstChild;
		if (node && node.parentNode !== parent) node = parent.firstChild;
		while (node) {
			if (!this.pending.has(node)) {
				node = node.nextSibling;
			} else if (node.nodeType === 8 && node.data === '|') {
				const next = node.nextSibling;
				this.pending.delete(node);
				node.remove();
				node = next;
			} else break;
		}
		this.cursors.set(parent, node);
		return node;
	}
	take(parent, node) {
		this.pending.delete(node);
		this.cursors.set(parent, node.nextSibling);
		return node;
	}
	/** Puts `created` where the marker `node` is. */
	replace(parent, node, created) {
		this.take(parent, node);
		node.replaceWith(created);
		return created;
	}
	fail(parent, expected, node) {
		if (!this.mismatch) {
			const path = [];
			for (let at = parent; at && at !== this.target; at = at.parentNode) path.unshift(at.nodeName.toLowerCase());
			const found = !node ? 'nothing' : node.nodeType === 1 ? `<${node.localName}>` : node.nodeName;
			this.mismatch = { expected, found, path: path.join(' > ') };
		}
		return null;
	}
	element(parent, tag) {
		if (!this.canClaim(parent)) return null;
		const node = this.peek(parent);
		// a hidden `_if` branch: built in its place, then hidden as on any mount
		if (node?.nodeType === 8 && node.data === 'off') return this.replace(parent, node, document.createElement(tag));
		if (node?.nodeType !== 1 || node.localName.toLowerCase() !== tag.toLowerCase()) {
			return this.fail(parent, `<${tag}>`, node);
		}
		this.take(parent, node);
		if (textOnlyElements.has(node.tagName)) {
			node.childNodes.forEach(child => this.pending.delete(child));
			node.textContent = '';
		} else {
			this.claimed.add(node);
		}
		// these two are added to, not replaced, so the server's values would linger
		node.removeAttribute('class');
		node.removeAttribute('style');
		return node;
	}
	/** A text node holding `value`, or null when the caller has to create one. */
	text(parent, value) {
		if (!this.canClaim(parent)) return null;
		const node = this.peek(parent);
		if (node?.nodeType === 3) {
			this.take(parent, node);
			if (node.data !== value) node.data = value;
			return node;
		}
		if (node?.nodeType === 8 && node.data === 't') return this.replace(parent, node, document.createTextNode(value));
		if (value === '') return this.insert(parent, document.createTextNode(''));
		return this.fail(parent, 'text', node);
	}
	/** Inserts a node the server does not send, such as an `ifElse()` marker. */
	insert(parent, node) {
		parent.insertBefore(node, this.mismatch ? null : this.peek(parent));
		return node;
	}
	/** The server's copies of the nodes of an `html()` block, or null. */
	nodes(parent, expected) {
		if (!this.canClaim(parent)) return null;
		const found = [];
		for (const wanted of expected) {
			const node = this.peek(parent);
			if (!node || node.nodeName !== wanted.nodeName) return this.fail(parent, wanted.nodeName, node);
			this.take(parent, node);
			const drop = child => { this.pending.delete(child); child.childNodes.forEach(drop); };
			drop(node);
			found.push(node);
		}
		return found;
	}
	/** Removes what was not claimed; anything but a separator is a difference. */
	finish() {
		for (const node of this.pending) {
			if (!this.target.contains(node)) continue;
			if (!(node.nodeType === 8 && node.data === '|')) this.fail(node.parentNode, 'nothing', node);
			node.remove();
		}
		this.pending.clear();
	}
}

/** What the user typed or picked before the page became interactive. */
function captureUserInput(root) {
	const changes = [];
	root.querySelectorAll('input, textarea, select').forEach(node => {
		if (node.tagName === 'SELECT') {
			const initial = Math.max(0, [...node.options].findIndex(option => option.defaultSelected));
			if (!node.multiple && node.selectedIndex !== initial) changes.push([node, 'value', node.value]);
		} else if (node.type === 'checkbox' || node.type === 'radio') {
			if (node.checked !== node.defaultChecked) changes.push([node, 'checked', node.checked]);
		} else if (node.type !== 'file' && node.value !== node.defaultValue) {
			changes.push([node, 'value', node.value]);
		}
	});
	return changes;
}

/** Puts it back and reports it as a normal edit, so bound states take it. */
function restoreUserInput(changes) {
	for (const [node, property, value] of changes) {
		if (!node.isConnected) continue;
		node[property] = value;
		node.dispatchEvent(new (node.ownerDocument.defaultView.Event)('input', { bubbles: true }));
		node.dispatchEvent(new (node.ownerDocument.defaultView.Event)('change', { bubbles: true }));
	}
}

const Obj = {
	isEmpty: function (target) {
		if (target) {
			for (const _ in target) {
				return false;
			}
		}
		return true;
	},
	isNotEmpty: function (target) {
		return !Obj.isEmpty(target);
	}
}

function serializeRemembered(value) {
	return JSON.stringify(value, (_key, item) => item instanceof State ? item.getValue() : item);
}

function isPlainRememberedObject(value) {
	return value !== null
		&& typeof value === 'object'
		&& !Array.isArray(value)
		&& !(value instanceof State)
		&& !(value instanceof JetzElement)
		&& (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

/** Rows already hydrated by a remembered list: re-setting one must not copy it. */
const _hydratedRememberRows = new WeakSet();

function hydrateRememberedItem(item) {
	if (!isPlainRememberedObject(item)) return item;
	// Already-reactive rows keep their identity: re-hydrating on every
	// set()/transform() replaced the row with a fresh state object (staling
	// every reference the UI held) and left the previous row's subscriptions
	// behind. A row counts as reactive when we hydrated it before or when the
	// caller built it with stateOf() itself.
	if (_hydratedRememberRows.has(item)) return item;
	for (const key of Object.keys(item)) {
		if (item[key] instanceof State) return item;
	}
	const hydrated = stateOf(JSON.parse(serializeRemembered(item)));
	_hydratedRememberRows.add(hydrated);
	return hydrated;
}

function subscribeRememberedValues(value, onChange, seen = new Set()) {
	if (value instanceof State) {
		if (seen.has(value)) return;
		seen.add(value);
		value.subscribe(onChange);
		subscribeRememberedValues(value.getValue(), onChange, seen);
		return;
	}
	if (value === null || typeof value !== 'object' || seen.has(value)) return;
	seen.add(value);
	Object.keys(value).forEach(key => {
		if (typeof value[key] !== 'function') {
			subscribeRememberedValues(value[key], onChange, seen);
		}
	});
}
/**
 * Attribute keys accepted as aliases, matched case-insensitively.
 *
 * `className` is the DOM property name (and the JSX one), so it is written far
 * more often than the HTML attribute it stands for. Unlike an unknown key, which
 * would silently land in the DOM as a junk `classname` attribute, it is mapped
 * onto `class` before merging so it folds together with `css()` on the same
 * element. Only the names listed here and the `data_`/`aria_` prefixes below are
 * rewritten - camelCase attribute names that carry meaning (`viewBox`,
 * `preserveAspectRatio`, …) pass through untouched.
 */
const attributeNameAliases = {
	classname: 'class'
};
/**
 * Attribute prefixes whose `_` separator stands for the HTML `-`.
 *
 * `data_counter` reads naturally in an object literal where the quoted hyphenated
 * form (`{ 'data-counter': … }`) does not, and `dataset` only ever exposes the
 * hyphenated spelling. Every `_` after a `data`/`aria` prefix becomes `-`, so
 * `data_row_index` yields `data-row-index` and `dataset.rowIndex`. Only these two
 * prefixes are converted, so `source_map` or `my_data` stay exactly as written.
 */
const dashedAttributePrefixes = new Set(['data', 'aria']);
/**
 * Maps a key onto the attribute it stands for: the `className` alias, then the
 * `data_`/`aria_` underscore form. Anything else is returned untouched, so a typo
 * like `cssClass` still lands in the DOM verbatim rather than being rerouted.
 */
const _attrNameCache = new Map();
const _ATTR_CACHE_LIMIT = 512;
function _cacheAttrName(key, value) {
	if (_attrNameCache.size >= _ATTR_CACHE_LIMIT) _attrNameCache.clear();
	_attrNameCache.set(key, value);
}
function normalizeAttributeName(name) {
	const key = String(name);
	const cached = _attrNameCache.get(key);
	if (cached !== undefined) return cached;
	const alias = attributeNameAliases[key.toLowerCase()];
	if (alias) return _cacheAttrName(key, alias), alias;
	const separator = key.indexOf('_');
	if (separator > 0 && dashedAttributePrefixes.has(key.slice(0, separator))) {
		const result = key.replace(/_/g, '-');
		return _cacheAttrName(key, result), result;
	}
	return _cacheAttrName(key, key), key;
}
const booleanAttributes = new Set([
	'allowfullscreen', 'async', 'autofocus', 'autoplay', 'checked', 'controls',
	'default', 'defer', 'disabled', 'formnovalidate', 'hidden', 'inert', 'ismap',
	'itemscope', 'loop', 'multiple', 'muted', 'nomodule', 'novalidate', 'open',
	'playsinline', 'readonly', 'required', 'reversed', 'selected'
]);
const booleanAttributeProperties = {
	allowfullscreen: 'allowFullscreen',
	formnovalidate: 'formNoValidate',
	itemscope: 'itemScope',
	ismap: 'isMap',
	nomodule: 'noModule',
	playsinline: 'playsInline',
	readonly: 'readOnly'
};
/**
 * Writes one css declaration. Custom properties (--var) are only reachable
 * through setProperty: assigning them as object keys is silently ignored.
 */
function writeStyle(style, key, value) {
	if (key.startsWith('--')) style.setProperty(key, value);
	else style[key] = value;
}
/**
 * Built-in prototype helpers (`[].last()`, `[].take()`, `(1).range(5)`).
 *
 * Defined non-enumerable: a plain assignment made them enumerable, so every
 * `for...in` over any array in the page (including third-party code) visited
 * `last` and `take` as if they were items. `NodeList` is guarded so the module
 * can be imported where no DOM exists (SSR, workers, tests).
 */
function defineHelper(proto, name, fn) {
	if (!proto) return;
	Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true, enumerable: false });
}
defineHelper(typeof NodeList !== 'undefined' ? NodeList.prototype : null, 'last', function () {
	return this[this.length - 1];
});
defineHelper(Array.prototype, 'last', function () {
	return this[this.length - 1];
});
defineHelper(Array.prototype, 'take', function (to) {
	return this.slice(0, to);
});
defineHelper(Number.prototype, 'range', function (to) {
	return range(this.valueOf(), to);
});
/** Attributes whose value the browser may navigate to or execute. */
const urlAttributes = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'background', 'cite', 'data', 'ping', 'srcset']);
/** Attributes holding a LIST of URLs: a hostile scheme in entry 2+ must be caught too. */
const urlListAttributes = new Set(['ping', 'srcset']);
const unsafeUrlPattern = /^(?:javascript:|vbscript:|data:text\/html)/i;
/** Unanchored variant for list-valued attributes (any entry may be hostile). */
const unsafeUrlInListPattern = /(?:javascript:|vbscript:|data:text\/html)/i;
// `javascript:void(0)` / `javascript:;` / `javascript:` are inert placeholders
// still common in markup; they run nothing, so they stay allowed.
const inertJavascriptUrl = /^\s*javascript\s*:\s*(?:;?|void\s*\(?\s*0\s*\)?\s*;?)\s*$/i;
/**
 * Neutralises script-bearing URLs (`javascript:`, `vbscript:`, `data:text/html`)
 * written into a navigable attribute. Control characters and whitespace that
 * browsers strip before parsing the scheme are removed first, so `java\tscript:`
 * is caught too. Opt out with `Jetz.allowUnsafeUrls = true`.
 */
function sanitizeUrlAttribute(name, value) {
	if (value == null || typeof value === 'boolean' || Jetz.allowUnsafeUrls) return value;
	// fast path: most attributes are lowercase and not navigable, so skip the
	// toLowerCase() allocation unless the name actually has uppercase letters
	if (!urlAttributes.has(name) && (!/[A-Z]/.test(name) || !urlAttributes.has(name.toLowerCase()))) return value;
	const text = String(value);
	const normalized = text.replace(/[\u0000-\u001F\u007F\s]+/g, '');
	const listValued = urlListAttributes.has(name.toLowerCase());
	// list-valued attributes (srcset, ping) cannot use the anchored pattern:
	// their second entry onwards would sail past `^` unchecked
	const hostile = listValued
		? unsafeUrlInListPattern.test(normalized)
		: unsafeUrlPattern.test(normalized);
	if (!hostile || (!listValued && inertJavascriptUrl.test(text))) return value;
	if (typeof console !== 'undefined') {
		console.warn(`Jetz: blocked an unsafe URL in the "${name}" attribute. Set Jetz.allowUnsafeUrls = true to permit it.`);
	}
	return 'about:blank#blocked';
}
/** `on*` attribute names, matched case-insensitively (`onclick`, `OnClick`, …). */
function isEventAttribute(name) {
	return typeof name === 'string' && name.length > 2 && (name.charCodeAt(0) | 32) === 111 && (name.charCodeAt(1) | 32) === 110;
}
class UniqueString extends String {
	constructor(val) {
		super(val)
	}
}
class UniqueNumber extends Number {
	constructor(val) {
		super(val)
	}
}
function toNodes(content) {
	let _ = document.createElement('_');
	_.innerHTML = content;
	return _.childNodes;
}
export function range(start, to) {
	let arr = [];
	while (start <= to) {
		arr.push(start);
		start++;
	}
	return arr;
}
export function flatMap(arr) {
    // Iterative flattening avoids recursive calls, intermediate arrays and spread.
    const result = [];
    const stack = [{ array: arr, index: 0 }];
    while (stack.length) {
        const frame = stack[stack.length - 1];
        if (frame.index >= frame.array.length) {
            stack.pop();
            continue;
        }
        const item = frame.array[frame.index++];
        if (Array.isArray(item) && !(item instanceof ListState)) {
            stack.push({ array: item, index: 0 });
        } else {
            result.push(item);
        }
    }
    return result;
}
/**
 * Injects an external script into the document.
 * @param {string} src - script source URL
 * @param {object} [options] - element attributes (async, defer, type, ...) or an `onload` callback
 */
export function addScript(src, options = {}) {
	if (isServer) return;
	const inject = () => {
		const script = document.createElement('script');
		script.setAttribute('src', src);
		for (const key in options) {
			if (Object.hasOwnProperty.call(options, key)) {
				const optValue = options[key];
				if (isEventAttribute(key) && typeof optValue === 'function') {
					// `onload`, `onerror`, … as functions become listeners; any other
					// on* function used to be stringified into an inline handler
					script.addEventListener(key.slice(2).toLowerCase(), optValue, { once: true });
				} else {
					script.setAttribute(key, optValue);
				}
			}
		}
		document.body.append(script);
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', inject, { once: true });
	} else {
		inject();
	}
}
export class JetzArgument {
	element;
	setElement(element) {
		this.element = element;
	}
}

/**
 * A plain (untagged) template literal stringifies an interpolated function into
 * its source text — `div(`online: ${() => state.value ...}`)` renders the code,
 * not the value, and the closure is already gone. Flags that mistake while
 * `Jetz.devtools` is on (displayed code samples can legitimately contain `=>`,
 * so normal runs stay silent) and points at the tagged forms that stay reactive.
 */
const stringifiedFunctionPattern = /(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>|\bfunction\s*(?:[A-Za-z_$][\w$]*\s*)?\(/;
function warnStringifiedFunction(child) {
	if (!Jetz.devtools || typeof child !== 'string') return;
	if (!stringifiedFunctionPattern.test(child)) return;
	const snippet = child.length > 120 ? child.slice(0, 120) + '…' : child;
	console.warn(
		'Jetz: a text child looks like a stringified function — a plain template ' +
		'literal flattens `${fn}` to its source code. Use a tagged template ' +
		'instead (div`…${fn}` or text`…${fn}`) so it renders reactively. Child: ' +
		JSON.stringify(snippet)
	);
}
function isPlainObject(val) {
    if (val === null || typeof val !== 'object' || Array.isArray(val)) return false;
    // null-prototype objects (Object.create(null)) have no constructor at all
    const ctor = val.constructor;
    // object literals: skip the function-name string comparison
    if (ctor === Object) return true;
    return ctor === undefined ? Object.getPrototypeOf(val) === null : ctor.name === 'Object';
}

// Fast special child detection using constructor.name (avoids instanceof prototype chain walk)
const specialChildNames = new Set([
    'JetzElement', 'State', 'ListState', 'Component',
    'UniqueString', 'UniqueNumber', 'Raw', 'IfElse',
    'StateListener', 'JetzArgument'
]);
function isSpecialChild(val) {
    return val != null && specialChildNames.has(val.constructor?.name);
}

function createElement(tag, ...args) {
	// Most calls have no nested arrays: skip the flattening pass and its allocations.
	let flattened = args;
	for (let i = 0; i < args.length; i++) {
		if (Array.isArray(args[i])) { flattened = flatMap(args); break; }
	}
	let attr = null;
	let count = 0;

	// compact the children in place: attribute objects are merged out
	for (let i = 0; i < flattened.length; i++) {
		const arg = flattened[i];
		if (arg != null && typeof arg === 'object' && isPlainObject(arg) && !isSpecialChild(arg)) {
			attr = mergeObject(attr ?? {}, arg);
		} else flattened[count++] = arg;
	}
	if (count !== flattened.length) flattened.length = count;
	const element = new JetzElement(tag, attr);
	element.children = flattened;
	return element;
}
/**
 * Active component lifecycle context while a component's render() executes.
 * Standalone hooks like onMount(() => ...) register against this context.
 */
let _activeLifecycle = null;
/**
 * Dependency tracking context for computed() and effect().
 * When set, any State.value read will register itself here.
 */
let _trackingEffect = null;
/**
 * Disposal scope for one render: a `loop()` item, an `ifElse()` branch or a
 * component.
 *
 * Anything created in that window - an `effect()`, a `computed()`, an attribute
 * subscription, a DOM listener, a bound state container - registers its teardown
 * here, so the owner can release everything at once when its view is dropped.
 * Outside a scope nothing is registered and every API behaves exactly as
 * before; a scope nested in another one is owned by it and disposed with it.
 */
class ReactiveScope {
	_disposers = new Set();
	#disposed = false;
	/** True when an enclosing scope already releases this one. */
	owned = false;
	constructor(parent = null) {
		if (parent) {
			parent.add(() => this.dispose());
			this.owned = true;
		}
	}
	get disposed() {
		return this.#disposed;
	}
	add(disposer) {
		if (typeof disposer !== 'function') return;
		// registering into a scope that already closed runs the teardown at once
		if (this.#disposed) { disposer(); return; }
		this._disposers.add(disposer);
	}
	dispose() {
		if (this.#disposed) return;
		this.#disposed = true;
		this._disposers.forEach(disposer => {
			try { disposer(); } catch (error) { console.error(error); }
		});
		this._disposers.clear();
	}
}
/** Scope collecting teardown work for the render currently in progress. */
let _activeScope = null;
/** Runs `callback` inside a fresh scope and returns it together with that scope. */
function withReactiveScope(callback) {
	const previous = _activeScope;
	const scope = new ReactiveScope(previous);
	_activeScope = scope;
	try {
		return { value: callback(), scope };
	} finally {
		_activeScope = previous;
	}
}
/** Registers teardown work in the active scope, if there is one. */
function registerDisposable(disposer) {
	if (_activeScope) _activeScope.add(disposer);
}
/** Releases the scope a rendered view was built in (idempotent). */
function disposeViewScope(view) {
	const scope = view?.__scope;
	if (!scope) return;
	view.__scope = null;
	scope.dispose();
}
/**
 * Attaches a scope to the view that owns it, without dropping a scope the view
 * already carries: a component's own render scope and the `loop()` item or
 * `ifElse()` branch it was built in are both owners, so they are chained and
 * released together whichever one is dropped first.
 */
function adoptScope(view, scope) {
	if (view == null || typeof view !== 'object' || !scope) return;
	const current = view.__scope;
	if (!current || current === scope || current.disposed) view.__scope = scope;
	else current.add(() => scope.dispose());
}
/**
 * Names an owner for the scope a component rendered in, so its `effect()` and
 * `computed()` resources are released with it.
 *
 * A scope built while a `loop()` item or an `ifElse()` branch was rendering is
 * already chained to that render and needs no second owner; everything else -
 * a page, a widget mounted directly, a component in a plain tree - is owned by
 * its entry element, whose teardown runs when the subtree is dropped.
 */
function ownComponentScope(entry, scope) {
	if (!scope || scope.owned) return;
	if (entry instanceof JetzElement) adoptScope(entry, scope);
}
/**
 * Structural diagnostics.
 *
 * A binding is evaluated while the framework renders, so by the time its target
 * is read the caller's frames are gone from the stack. These helpers keep enough
 * context to name the code that has to change - the loop item being built and
 * the template that bound it - instead of leaking an internal
 * "Cannot read properties of undefined (reading 'value')".
 */

/** Loop item currently being built, if any. Set by ListState.createItemView(). */
let _renderContext = null;
/** Creation stacks, captured per element when `Jetz.devtools` is on. */
const _elementOrigins = new WeakMap();
/** Frames that belong to the framework rather than to the caller's code. */
const _frameworkFrame = /(?:^|\/)(?:jetz|jetz-ui)(?:\.min)?\.js/;

/**
 * True for every value `bind` accepts: a State, a State subclass, or a custom
 * state object exposing the same read/write/broadcast contract.
 */
function isBindableState(value) {
	if (value instanceof State) return true;
	if (value === null || value === undefined) return false;
	if (typeof value === 'function' && value.prototype instanceof State) return true;
	return 'value' in Object(value)
		&& typeof value.subscribe === 'function'
		&& typeof value.unsubscribe === 'function';
}

/** The first stack frame that is not the framework itself. */
function firstUserFrame(stack) {
	if (!stack) return null;
	for (const line of String(stack).split('\n').slice(1)) {
		const frame = line.trim();
		if (!frame || _frameworkFrame.test(frame) || /\bnode_modules\b/.test(frame)) continue;
		return frame;
	}
	return null;
}

/** Readable description of whatever the caller handed to `bind`. */
function describeBindingTarget(value) {
	if (value === undefined) return 'undefined';
	if (value === null) return 'null';
	if (Array.isArray(value)) return 'an array';
	if (typeof value === 'function') return 'a function that is not a state';
	if (typeof value === 'object') {
		const keys = Object.keys(value);
		return `a plain object with keys [${keys.length ? keys.join(', ') : 'none'}]`;
	}
	return `${typeof value} (${String(value)})`;
}

/** The `bind` lines of a loop item template: they name the failing expression. */
function bindingSnippet(template) {
	if (typeof template !== 'function') return null;
	let source;
	try { source = Function.prototype.toString.call(template); } catch (error) { return null; }
	const hits = source.split('\n')
		.map(line => line.trim())
		.filter(line => /\bbind\b/.test(line))
		.map(line => line.length > 200 ? `${line.slice(0, 197)}...` : line);
	return hits.length ? hits.slice(0, 4).map(line => `    ${line}`).join('\n') : null;
}

/**
 * Thrown when `bind` receives something that cannot be read reactively.
 *
 * It stays a TypeError so existing try/catch keeps working, but the message
 * names the element, what was received and - inside `loop()` - the item and the
 * template the developer has to fix.
 */
export class JetzBindingError extends TypeError {
	constructor(message, options) {
		super(message, options);
		this.name = 'JetzBindingError';
	}
}

/** Builds the guidance shown when a `bind` target is not a state. */
function describeBindingFailure(stateTarget, element) {
	const node = element.o;
	const tag = (node?.tagName ?? element.tagName ?? 'element').toLowerCase();
	const inputType = element.attributes?.type ?? node?.type;
	const lines = [
		`Jetz: \`bind\` on <${tag}${inputType ? ` type="${inputType}"` : ''}> expected a state but received ${describeBindingTarget(stateTarget)}.`,
		'',
		'A `bind` target has to come from stateOf(), computed() or rememberOf().'
	];
	if (stateTarget === undefined) {
		lines.push(
			'',
			'`undefined` usually means the state object is missing that field, e.g.',
			'    stateOf({ id, title })                // then `bind: task.done` reads undefined',
			'    stateOf({ id, done: false, title })   // give every bound field a value'
		);
	}
	if (_renderContext) {
		const { index, key, template } = _renderContext;
		lines.push('', `While rendering the list item at index ${index}${key === undefined ? '' : ` (key ${String(key)})`}.`);
		const snippet = bindingSnippet(template);
		if (snippet) lines.push('The item template binds:', snippet);
	}
	const origin = firstUserFrame(_elementOrigins.get(element));
	if (origin) lines.push('', `The element was built by: ${origin}`);
	else if (!_renderContext) {
		lines.push('', 'Set `Jetz.devtools = true` to include the code that built this element.');
	}
	return lines.join('\n');
}
let _batchDepth = 0;
let _isFlushingBatch = false;
// The pending queues are swapped for fresh instances on every drain instead of
// being copied into an array and cleared: same "snapshot then reset" semantics,
// without materialising a new Array on each pass of the flush loop.
let _pendingBatchStates = new Map();
let _pendingBatchComputations = new Set();
let _pendingBatchEffects = new Set();
/**
 * Upper bound on drain passes per flush. A computation/effect that writes a
 * state it also reads re-queues itself forever; without a cap the while loop
 * below hangs the page. On overflow the remaining queues are dropped and the
 * cycle is reported, mirroring the "potential infinite loop" guards of larger
 * reactive frameworks.
 */
const MAX_BATCH_FLUSH_PASSES = 1000;

function flushBatch() {
	if (_batchDepth > 0 || _isFlushingBatch) return;
	let hasStateChanges = false;
	_isFlushingBatch = true;
	let passes = 0;
	try {
		while (_pendingBatchStates.size || _pendingBatchComputations.size || _pendingBatchEffects.size) {
			if (++passes > MAX_BATCH_FLUSH_PASSES) {
				_pendingBatchStates = new Map();
				_pendingBatchComputations = new Set();
				_pendingBatchEffects = new Set();
				Jetz.reportError(new Error(
					`Jetz: batch flush exceeded ${MAX_BATCH_FLUSH_PASSES} passes and the pending queues were dropped. `
					+ 'An effect/computed is probably writing a state it also reads; break the cycle or write inside untrack().'
				), { source: 'flushBatch' });
				break;
			}
			while (_pendingBatchStates.size || _pendingBatchComputations.size) {
				// Swap, don't copy: work runs on the detached queue while writes
				// triggered by it land in the fresh one and are picked up next pass.
				const stateChanges = _pendingBatchStates;
				_pendingBatchStates = new Map();
				stateChanges.forEach(notify => {
					hasStateChanges = true;
					notify();
				});
				const computations = _pendingBatchComputations;
				_pendingBatchComputations = new Set();
				computations.forEach(recompute => recompute());
			}
			const effects = _pendingBatchEffects;
			_pendingBatchEffects = new Set();
			effects.forEach(run => run());
		}
	} finally {
		_isFlushingBatch = false;
	}
	if (hasStateChanges) Jetz.triggerByState();
}

function batch(callback) {
	_batchDepth++;
	try {
		return callback();
	} finally {
		_batchDepth--;
		if (_batchDepth === 0) flushBatch();
	}
}
/**
 * Deferred execution with an optional loading indicator.
 *
 * `loadingState` flips to `true` synchronously so the browser paints the
 * loading UI first, `taskFn` runs one animation frame plus one macrotask
 * later (i.e. after that paint), and the flag returns to `false` on the frame
 * after the task finished — a heavy DOM swap cannot visually cancel the
 * indicator while the UI is still busy. The flag is cleared even when
 * `taskFn` throws.
 *
 * @param {Function} taskFn - reactive mutation to run deferred
 * @param {Object} [options] - configuration object
 * @param {State} [options.loadingState] - signal toggled around the task
 */
function defer(taskFn, options = {}) {
	// a timer started on the server would outlive the request that asked for it
	if (isServer) return;
	const { loadingState = null } = options;
	// no visual context (SSR, workers): fall back to a ~one-frame timeout so
	// the deferral contract still holds without requestAnimationFrame
	const nextFrame = typeof requestAnimationFrame === 'function'
		? requestAnimationFrame
		: callback => setTimeout(callback, 16);

	if (loadingState) {
		loadingState.value = true;
	}

	nextFrame(() => {
		// one frame lets the browser paint the loading state first
		setTimeout(() => {
			try {
				taskFn();
			} finally {
				if (loadingState) {
					// clear only after the post-render frame: the task's own
					// DOM changes may still be painting at this point
					nextFrame(() => {
						loadingState.value = false;
					});
				}
			}
		}, 0);
	});
}
/**
 * Registers a hook on the currently rendering component. Intended for
 * function components:
 *
 *   function UserComponent(user) {
 *     onMount(() => { ... });
 *     return div(user.name);
 *   }
 */
function useLifecycle(stage, callback) {
	if (_activeLifecycle) {
		_activeLifecycle.add(stage, callback);
	} else if (typeof console !== 'undefined') {
		console.warn(`Jetz: ${stage}() called outside of a component render; ignored.`);
	}
}
const onCreate = callback => useLifecycle('onCreate', callback);
const onMount = callback => useLifecycle('onMount', callback);
const onUpdate = callback => useLifecycle('onUpdate', callback);
const onDestroy = callback => useLifecycle('onDestroy', callback);
/**
 * Lightweight Flux-style action dispatcher for unidirectional data flow.
 *
 * One action fans out to every registered handler, so domain logic can live in
 * independent stores instead of a single switch:
 *
 *   const dispatcher = new Dispatcher();
 *   dispatcher.subscribe((action, payload) => { ... }, 'users');
 *   dispatcher.subscribe((action, payload) => { ... }, 'orders');
 *   dispatcher.dispatch('LOAD', { id: 1 });
 *
 * Backward compatible: `new Dispatcher(fn)` registers `fn` as the first
 * handler and `dispatch()` returns the first handler's result, so the original
 * single-callback usage behaves exactly as before.
 *
 * Handlers run in registration order. A throwing handler is contained and
 * reported (`onError`, default `console.error`), so one broken store cannot
 * abort the dispatch or take unrelated stores down with it. Even `onError`
 * itself is guarded: a throwing reporter is logged and the dispatch continues.
 *
 * A handler subscribed mid-dispatch takes effect on the *next* dispatch, never
 * the running one. `waitFor` is synchronous and does not await `async`
 * handlers: it runs the dependency's synchronous prefix and returns.
 */
class Dispatcher {
	/** Optional reporter: `(error, action, token) => void`. Defaults to `console.error`. */
	onError = null;
	/** Registered handlers, in invocation order. */
	#handlers = [];
	/** The dispatch cycle currently on the stack, read by `waitFor()`. */
	#cycle = null;

	constructor(callback) {
		if (typeof callback === 'function') this.subscribe(callback);
	}

	/** Number of registered handlers. */
	get size() {
		return this.#handlers.length;
	}

	/**
	 * Registers a handler invoked as `handler(action, ...args)`.
	 *
	 * Both argument orders are supported — pick whichever reads better:
	 *
	 *   dispatcher.subscribe(handler, "cart");   // handler first
	 *   dispatcher.subscribe("cart", handler);   // token first
	 *
	 * A handler subscribed *during* a dispatch joins the roster for the *next*
	 * cycle, never the running one: dispatch iterates a snapshot, so the current
	 * fan-out is fixed the moment it starts.
	 *
	 * @param {((action: any, ...args: any[]) => any) | any} handlerOrToken handler, or token when using the swapped form
	 * @param {any} [tokenOrHandler] token when handler comes first, or the handler itself
	 * @returns {() => void} unsubscribe function
	 */
	subscribe(handlerOrToken, tokenOrHandler) {
		// Accept both subscribe(handler, token) and subscribe(token, handler).
		let handler = handlerOrToken;
		let token = tokenOrHandler;
		if (typeof handler !== 'function' && typeof token === 'function') {
			[handler, token] = [token, handler];
		}
		if (typeof handler !== 'function') {
			throw new TypeError('Jetz Dispatcher: subscribe(handler, token?) expects a function as the first argument (or second when the token comes first)');
		}
		const entry = { handler, token: token === undefined ? handler : token };
		this.#handlers.push(entry);
		return () => { this.unsubscribe(handler); };
	}

	/** Removes a handler previously passed to the constructor or `subscribe()`. */
	unsubscribe(handler) {
		this.#handlers = this.#handlers.filter(entry => entry.handler !== handler);
		return this;
	}

	/**
	 * Runs a prerequisite handler *now*, before the caller continues, so a store
	 * that derives from others can force its dependencies to settle first:
	 *
	 *   dispatcher.subscribe(() => {
	 *     dispatcher.waitFor('users');            // 'users' runs to completion
	 *     total.value = users.count.value + orders.count.value;
	 *   }, 'summary');
	 *
	 * A handler already invoked in the current cycle is not run twice, so
	 * `waitFor` also doubles as a re-entrancy guard. Calling it outside a
	 * dispatch warns and is a no-op. Waiting on an unknown token is a silent
	 * no-op by design, so optional stores can stay unregistered.
	 *
	 * `waitFor` is synchronous: it runs the dependency's *synchronous* prefix
	 * now and returns. An `async` handler's promise resolves later, so `waitFor`
	 * does not await it — order async flows with explicit awaits instead.
	 */
	waitFor(tokens) {
		const cycle = this.#cycle;
		if (cycle == null) {
			console.warn('Jetz Dispatcher: waitFor() called outside dispatch() - ignored.');
			return this;
		}
		const wanted = Array.isArray(tokens) ? tokens : [tokens];
		for (const token of wanted) {
			for (const entry of [...this.#handlers]) {
				if (entry.token !== token) continue;
				this.#run(entry, cycle);
			}
		}
		return this;
	}

	/** Fans `action` out to every registered handler; returns the first result. */
	dispatch(action, ...args) {
		const cycle = { action, args, invoked: new Set() };
		const previous = this.#cycle;
		this.#cycle = cycle;
		let result;
		let captured = false;
		try {
			for (const entry of [...this.#handlers]) {
				// a handler removed by an earlier handler this cycle must not run
				if (cycle.invoked.has(entry) || !this.#handlers.includes(entry)) continue;
				const value = this.#run(entry, cycle);
				if (!captured) {
					captured = true;
					result = value;
				}
			}
		} finally {
			this.#cycle = previous;
		}
		return result;
	}

	#run(entry, cycle) {
		// marked before the call, so a handler that waitFor()s itself or is
		// reached twice in one cycle cannot recurse forever
		if (cycle.invoked.has(entry)) return undefined;
		cycle.invoked.add(entry);
		try {
			return entry.handler(cycle.action, ...cycle.args);
		} catch (error) {
			this.#report(error, cycle.action, entry);
			return undefined;
		}
	}

	#report(error, action, entry) {
		if (typeof this.onError === 'function') {
			try {
				this.onError(error, action, entry.token);
			} catch (reporterError) {
				// a broken reporter must not take the dispatch down with it
				console.error('Jetz Dispatcher: onError threw while reporting', reporterError);
			}
			return;
		}
		const label = typeof entry.token === 'string' ? ` "${entry.token}"` : '';
		console.error(`Jetz Dispatcher: handler${label} threw while handling "${String(action)}"`, error);
	}
}

class Component {
	$params;
	static new(...arg) {
		return new this(...arg);
	}
	render() {
		return null;
	};
	/** Runs once before the component's render() is invoked. */
	onCreate() { }
	/** Runs once after the component's element is attached to the document. */
	onMount() { }
	/** Runs on every state change while the component is alive. */
	onUpdate() { }
	/** Runs once when the component's element is removed from the document. */
	onDestroy() { }
	/** @deprecated use onMount() instead */
	onRendered() { }
}
/**
 * Collects the lifecycle hooks registered by a component (class or function).
 * A single context drives all four stages, so class components and function
 * components share the same machinery.
 */
class LifecycleContext {
	component = null;
	entry = null;
	mounted = false;
	destroyed = false;
	#created = false;
	/** Re-entrancy guard: an onUpdate hook that writes state re-entered the sweep. */
	#updating = false;
	hooks = { onCreate: [], onMount: [], onUpdate: [], onDestroy: [] };
	add(stage, callback) {
		if (typeof callback === 'function' && stage in this.hooks) {
			this.hooks[stage].push(callback);
		}
	}
	runCreate() {
		if (this.#created) return;
		this.#created = true;
		Jetz.emitDevtoolsEvent({ type: 'lifecycle', stage: 'create', element: this.entry });
		this.hooks.onCreate.forEach(cb => cb());
	}
	runMount() {
		if (isServer || _hydration || this.mounted || this.destroyed) return;
		this.mounted = true;
		Jetz.emitDevtoolsEvent({ type: 'lifecycle', stage: 'mount', element: this.entry });
		this.hooks.onMount.forEach(cb => cb());
		const component = this.component;
		if (component && component.constructor.prototype.hasOwnProperty('onMount')) {
			component.onMount();
		}
	}
	runUpdate() {
		if (isServer || !this.mounted || this.destroyed || this.#updating) return;
		// An onUpdate hook that writes state used to re-enter Jetz.triggerByState
		// -> #sweepLifecycles -> runUpdate until the stack overflowed. The guard
		// breaks the cycle: a nested update of the same component is skipped
		// (the outer pass already observes the latest state).
		this.#updating = true;
		try {
			Jetz.emitDevtoolsEvent({ type: 'lifecycle', stage: 'update', element: this.entry });
			this.hooks.onUpdate.forEach(cb => cb());
			const component = this.component;
			if (component && component.constructor.prototype.hasOwnProperty('onUpdate')) {
				component.onUpdate();
			}
		} finally {
			this.#updating = false;
		}
	}
	runDestroy() {
		if (this.destroyed) return;
		this.destroyed = true;
		// on the server the context is only released: no hook mounted it
		if (!isServer) {
			Jetz.emitDevtoolsEvent({ type: 'lifecycle', stage: 'destroy', element: this.entry });
			this.hooks.onDestroy.forEach(cb => cb());
			const component = this.component;
			if (component && component.constructor.prototype.hasOwnProperty('onDestroy')) {
				component.onDestroy();
			}
		}
		// a destroyed context never fires again: release callbacks and back-references
		this.hooks.onCreate.length = 0;
		this.hooks.onMount.length = 0;
		this.hooks.onUpdate.length = 0;
		this.hooks.onDestroy.length = 0;
		this.component = null;
		this.entry = null;
		// A destroyed context can never fire again: onMount, onUpdate and
		// onDestroy are all guarded by this flag. Dropping it from the sweep
		// registry releases the component, its closures and its detached nodes
		// instead of pinning them until the next pass finds them disconnected.
		Jetz.releaseLifecycle(this);
	}
}
/**
 * Resolves a component using the same lifecycle context for nested and routed
 * components. A function receives route params when supplied; class instances
 * retain their own lifecycle methods.
 */
export function renderComponent(component, params = null) {
	if (typeof component === 'function' && component.prototype instanceof Component) {
		component = new component();
	}
	if (component instanceof Component) {
		if (arguments.length > 1) component.$params = params;
		const context = new LifecycleContext();
		context.component = component;
		component.$lifecycle = context;
		// the render window is a disposal scope: an `effect()` or `computed()` the
		// component creates is its own resource, released with it instead of
		// staying subscribed to whatever state it read
		const { value: result, scope } = withReactiveScope(() => {
			const previous = _activeLifecycle;
			_activeLifecycle = context;
			try {
				if (component.constructor.prototype.hasOwnProperty('onCreate')) {
					component.onCreate();
				}
				context.runCreate();
				return component.render();
			} finally {
				_activeLifecycle = previous;
			}
		});
		if (result instanceof JetzElement && component.constructor.prototype.hasOwnProperty('onRendered')) {
			result.onRendered(component.onRendered.bind(component));
		}
		const entry = Array.isArray(result) ? result[0] : result;
		ownComponentScope(entry, scope);
		if (entry instanceof JetzElement && !entry.lifecycle) {
			entry.attachLifecycle(context);
		}
		return result;
	}
	if (typeof component !== 'function') return component;
	const context = new LifecycleContext();
	const { value: result, scope } = withReactiveScope(() => {
		const previous = _activeLifecycle;
		_activeLifecycle = context;
		try {
			return params == null ? component.call() : component(params);
		} finally {
			_activeLifecycle = previous;
		}
	});
	const entry = Array.isArray(result) ? result[0] : result;
	if (entry instanceof JetzElement) {
		Jetz.emitDevtoolsEvent({
			type: 'component',
			element: entry,
			name: component.displayName || component.name || 'Anonymous component'
		});
		ownComponentScope(entry, scope);
		if (context.hooks.onCreate.length + context.hooks.onMount.length +
			context.hooks.onUpdate.length + context.hooks.onDestroy.length > 0) {
			context.component = component;
			if (!entry.lifecycle) entry.attachLifecycle(context);
		}
	}
	return result;
}
/** What a boundary shows: the element itself, or a layout-neutral wrapper around anything else. */
function boundaryView(result) {
	if (result instanceof JetzElement && !result.boundary) return result;
	return createElement('div', { style: { display: 'contents' } }, ...(Array.isArray(result) ? result : [result]));
}

/**
 * Renders `component`, and shows `fallback(error)` in its place when building or
 * first rendering it throws. The error goes to `Jetz.reportError()`. Errors from
 * event handlers, onMount() and later updates are outside its reach.
 *
 * @param {Function|Component} component
 * @param {Function} [fallback] - receives the error; renders nothing by default
 */
export function errorBoundary(component, fallback = () => null) {
	const name = component?.displayName || component?.name || component?.constructor?.name || 'Anonymous component';
	const recover = error => {
		Jetz.reportError(error, { source: 'errorBoundary', component: name });
		return boundaryView(typeof fallback === 'function' ? renderComponent(fallback, error) : fallback);
	};
	const previous = _activeScope;
	const scope = new ReactiveScope(previous);
	let view = null;
	let failure = null;
	_activeScope = scope;
	try {
		view = boundaryView(renderComponent(component));
	} catch (error) {
		failure = { error };
	} finally {
		_activeScope = previous;
	}
	if (failure) {
		scope.dispose();
		return recover(failure.error);
	}
	adoptScope(view, scope);
	view.boundary = recover;
	return view;
}

const whitespacePattern = /\s/;

class JetzElement {
	// element rendered
	o;
	tagName;
	// created on first access: most elements have no attributes at all
	get attributes() { return this._attributes ??= {}; }
	set attributes(value) { this._attributes = value; }
	children;
	// Lazily allocated: most elements never hide(), never touch the imperative
	// .style API and carry no render hooks, so three eager {} objects per
	// element were pure GC pressure across large renders.
	get style() {
		// Most elements never use the imperative style API; pay Proxy cost only on access.
		if (!this._styleProxy) {
			const element = this;
			this._styleProxy = new Proxy(this._styleTarget ?? (this._styleTarget = {}), {
				set(target, key, value) {
					if (element.o) writeStyle(element.o.style, String(key), value);
					target[key] = value;
					return true;
				},
				deleteProperty(target, key) {
					if (element.o) {
						if (String(key).startsWith('--')) element.o.style.removeProperty(String(key));
						else element.o.style[key] = '';
					}
					return delete target[key];
				}
			});
		}
		return this._styleProxy;
	}
	set style(value) {
		this._styleTarget = value && typeof value === 'object' ? value : {};
		this._styleProxy = null;
	}
	// Allocate these collections only when reactive/class bindings are used.
	/** Reactive bindings created for this element (listeners, subscriptions, containers). */
	/** Scope this element was rendered in by a `loop()` item, if any. */
	get listener() { return this._listener ?? (this._listener = []); }
	set listener(value) { this._listener = value; }
	parent;
	/** Render hooks (`onRendered`/`onStart`); allocated only when used. */
	get collectionConditionalChild() { return this._collectionConditionalChild ?? (this._collectionConditionalChild = []); }
	set collectionConditionalChild(value) { this._collectionConditionalChild = value; }
	/** Component lifecycle context attached by Component rendering. */
	/** Set by errorBoundary(): builds the view shown when rendering this element throws. */
	/** Helper calls made before render() that need the real element. */
	attachLifecycle(context) {
		this.lifecycle = context;
		context.entry = this;
		const component = context.component;
		if (component) {
			const name = typeof component === 'function'
				? component.displayName || component.name || 'Anonymous component'
				: component.displayName || component.constructor?.displayName ||
					component.constructor?.name || 'Anonymous component';
			Jetz.emitDevtoolsEvent({ type: 'component', element: this, name });
		}
		Jetz.registerLifecycle(context);
		context.runCreate();
	}
	#notifyLifecycleUpdate() {
		if (this.lifecycle) this.lifecycle.runUpdate();
	}

	constructor(tag, attributes, ...children) {
		this.tagName = tag;
		this._attributes = attributes;
		this.children = children;
		if (Jetz.isObservingDevtools) Jetz.emitDevtoolsEvent({
			type: 'create',
			element: this,
			tag,
			key: _renderContext?.key,
			index: _renderContext?.index
		});
		// Opt-in only: capturing a stack per element is measurable on large lists,
		// so it happens only when the developer asked for binding diagnostics.
		if (Jetz.devtools) _elementOrigins.set(this, new Error().stack);
		// Bound-handler cache is allocated only if this element registers listeners.
	}

	/**
	 * Records the teardown of one binding this element created and mirrors it
	 * into the active reactive scope, so dropping the element (or the `loop()`
	 * item that owns it) releases it deterministically.
	 */
	#bindTeardown(disposer) {
		const entry = () => {
			if (!this._disposers.delete(entry)) return;
			try { disposer(); } catch (error) { console.error(error); }
		};
		(this._disposers ??= new Set()).add(entry);
		registerDisposable(entry);
	}
	/**
	 * Releases every binding this element created, then its subtree.
	 * Idempotent, and never called implicitly on `remove()`: `if/else` removes an
	 * element only to re-insert the same node later, so teardown is driven by the
	 * reconciler (`loop()`) and by `empty()` where the subtree is really dropped.
	 */
	disposeBindings() {
		this.#releaseBindings();
		this.children.forEach(child => {
			if (child instanceof JetzElement) child.disposeBindings();
		});
		return this;
	}
	/** Releases only this element's own bindings (not its subtree). */
	#releaseBindings() {
		if (Jetz.isObservingDevtools) Jetz.emitDevtoolsEvent({ type: 'dispose', element: this });
		this._disposers?.forEach(entry => entry());
		this.#unbindClassParts();
		disposeViewScope(this);
		// the static remount registry is a strong root; drop entries owned by a
		// subtree that is being discarded, or it pins the whole detached tree
		Jetz.unregisterRemount(this);
		// conditional children (ifElse branches) hold references to their nodes
		this._collectionConditionalChild?.forEach(child => {
			if (typeof child?.disposeBindings === 'function') child.disposeBindings();
		});
		this._collectionConditionalChild = null;
	}
	triggerCondition() {
		this.collectionConditionalChild.forEach(condition => {
			condition.trigger();
		});
		// this.collectionConditionalChild = [];
	}
	setPrevious(previous) {
		this.previousElement = previous;
	}
	render(parent = null, renderPosition = 0) {
		if (!this.boundary) return this.#renderElement(parent, renderPosition);
		const remounts = Jetz.remountByAttr.length;
		const previous = _activeScope;
		const scope = new ReactiveScope(previous);
		let failure = null;
		_activeScope = scope;
		try {
			this.#renderElement(parent, renderPosition);
		} catch (error) {
			failure = { error };
		} finally {
			_activeScope = previous;
		}
		if (!failure) return adoptScope(this, scope);

		// release what the half-built subtree had already wired up
		const partial = this.o;
		Jetz.remountByAttr.slice(remounts).forEach(element => Jetz.unregisterRemount(element));
		this.destroyLifecycle();
		this.disposeBindings();
		scope.dispose();
		if (_hydration) {
			// a server node may already be claimed: drop it and build fresh from here
			_hydration.fail(parent?.o ?? _hydration.target, 'a component that renders', partial);
			partial?.remove();
		}
		this.#becomeView(this.boundary(failure.error));
		this.#renderElement(parent, renderPosition);
	}
	/** Takes on another, not yet rendered element, so whoever holds this one shows that. */
	#becomeView(view) {
		this.boundary = null;
		this.o = undefined;
		this.tagName = view.tagName;
		this.attributes = view.attributes;
		this.children = view.children;
		this._listener = view._listener;
		this._styleTarget = view._styleTarget;
		this._styleProxy = null;
		this.oldStyle = view.oldStyle;
		this.lifecycles = view.lifecycles;
		this._queued = view._queued;
		this.lifecycle = view.lifecycle;
		if (this.lifecycle) this.lifecycle.entry = this;
		if (view.__scope) adoptScope(this, view.__scope);
	}
	#renderElement(parent, renderPosition) {
		this.renderPosition = renderPosition;
		this.parent = parent; // Parent JetzElement
		if (Jetz.isObservingDevtools) Jetz.emitDevtoolsEvent({
			type: 'attach',
			element: this,
			parent: parent instanceof JetzElement ? parent : null
		});
		// re-rendering replaces `this.o` with a brand new node, so the bindings
		// made for the previous node are stale: drop them instead of piling up.
		// The item scope is untouched: it belongs to the render call that created
		// this element, not to this element's own node.
		if (this.o) {
				this._disposers?.forEach(entry => entry());
			this.#unbindClassParts();
		}
		if (this.lifecycles?.onStart) this.lifecycles.onStart();
		const claimed = _hydration?.element(
			parent?.o ?? (_hydration.roots.has(this) ? _hydration.target : null), this.tagName);
		this.o = claimed ?? document.createElement(this.tagName);
		this.assignAttributes();
		this.assignChildren();
		if (this.tagName === 'select') this.#keepSelectValue();
		this.initStyle();
		this.initListener();
		this._queued?.forEach(apply => apply());
		this.o.$ = this;
		if (Jetz.isObservingDevtools) Jetz.emitDevtoolsEvent({ type: 'render', element: this });
		// class components fire their own onMount/onRendered once their
		// element exists; function components registered through context
		if (this.lifecycle) {
			const component = this.lifecycle.component;
			if (component && component.constructor.prototype.hasOwnProperty('onRendered')) {
				const hooks = this.lifecycles ??= {};
				const prevHook = hooks.onRendered;
				hooks.onRendered = () => {
					prevHook?.();
					component.onRendered();
				};
			}
		}
		if (this.lifecycles?.onRendered) Jetz.addRenderedEffect(this.lifecycles.onRendered);

		// if the element is attached to the document right away, mount now
		if (this.o && this.o.isConnected && this.lifecycle) {
			this.lifecycle.runMount();
		}
	}
	/**
	 * Fires onMount for this element and its subtree once the nodes are in
	 * the document. Called by the parent after appending the child.
	 * While the tree is still detached (initial render / route swap), mount is
	 * deferred: Jetz.onFirstRenderPage() or the lifecycle sweep fires it as
	 * soon as the subtree becomes connected.
	 */
	#notifyMounted() {
		if (!this.o || !this.o.isConnected) return;
		if (this.lifecycle) this.lifecycle.runMount();
		this.children.forEach(child => {
			if (child instanceof JetzElement) child.#notifyMounted();
		});
	}
	getElement() {
		return this.o;
	}
	onRendered(callback = null) {
		(this.lifecycles ??= {}).onRendered = callback;
		return this;
	}
	onStart(callback = () => { }) {
		(this.lifecycles ??= {}).onStart = callback;
		return this;
	}
	assignAttributes() {
		for (const attr in this._attributes) {
			if (Object.hasOwnProperty.call(this._attributes, attr)) {
				const attrValue = this._attributes[attr];
				if (isEventAttribute(attr)) {
					// only functions become listeners: a string handler would be
					// compiled by the browser from whatever data reached the key
					if (typeof attrValue === "function") {
						const eventName = attr.substring(2);
						const handler = attrValue.bind(this);
						const node = this.o;
						node.addEventListener(eventName, handler);
						// detach on teardown: a listener bound to `this` is the edge
						// that keeps a removed row (and its captured data) alive
						this.#bindTeardown(() => node.removeEventListener(eventName, handler));
					}
				} else if (attr === 'bind') {
					this.#bindInputValue(attrValue);
				} else if (attr === "style") {
					// object form: { color: 'red', … }
					// string form: a css declaration block, e.g. from `style`…``
					if (attrValue != null && typeof attrValue === 'object' &&
						!(attrValue instanceof State) && !(attrValue instanceof JetzElement)) {
						this.#addStyle(attrValue);
					} else {
						this.#addStyleText(attrValue);
					}
					continue;
				} else if (attr === 'if' || attr === 'else' || attr === 'elseif') {
					this.#assignConditionalAttr(attr, attrValue);
				} else {
					if (attr == 'arg') {
					}
					this.addAttr(attr, attrValue);
				}
			}
		}
	}
	#assignConditionalAttr(attrName, attrValue) {
		if (!this.parent) {
			console.warn(`Jetz: '${attrName}' attribute on a root element has no parent, skipped.`);
			return;
		}
		if (attrName === 'if') {
			let attrSpecial = new If(this, attrValue);
			// // check is assign or not
			this.parent.collectionConditionalChild.push(attrSpecial);
			Jetz.registerRemount(this.parent);
		} else if (attrName === 'else') {
			var currentIfElement = this.parent.collectionConditionalChild.last();
			var newElse = new Else(this, currentIfElement);
			if (currentIfElement) {
				currentIfElement._else = newElse;
			}
		} else if (attrName === 'elseif') {
			var currentIfElement = this.parent.collectionConditionalChild.last();
			if (currentIfElement) {
				let newElseIf = new ElseIf(this, attrValue);
				currentIfElement.addElseIf(newElseIf);
			} else {
				throw new Error('expect IF declaration before ELSE IF', this.o);
			}
		}
	}
	#bindInputValue(stateTarget) {
		if (!isBindableState(stateTarget)) {
			throw new JetzBindingError(describeBindingFailure(stateTarget, this));
		}
		const inputType = this.attributes.type ?? this.o.type;
		if (this.o instanceof HTMLInputElement && inputType === 'checkbox') {
			this.o.checked = Boolean(stateTarget.value);
			this.#addListener('change', e => {
				stateTarget.value = e.target.checked;
			});
			const sync = value => {
				this.o.checked = Boolean(value);
			};
			stateTarget.subscribe(sync);
			this.#bindTeardown(() => stateTarget.unsubscribe(sync));
			return;
		}
		this.#addListener('input', e => {
			stateTarget.value = e.target.value
		});
		this.addAttr('value', stateTarget);
	}
	#addStyle(styles) {
		for (const key in styles) {
			if (Object.hasOwnProperty.call(styles, key)) {
				this.#applyStyleValue(key, styles[key]);
			}
		}
	}
	/**
	 * Applies a css declaration block given as text (the `style`…`` tagged form).
	 * Every declaration is routed through #applyStyleValue, so a reactive value
	 * (State / callback) inside the block keeps updating on its own.
	 */
	#addStyleText(value) {
		if (value instanceof State) {
			this.#parseStyleText(value.value);
			const apply = next => this.#parseStyleText(next);
			value.subscribe(apply);
			this.#bindTeardown(() => value.unsubscribe(apply));
			return;
		}
		this.#parseStyleText(value);
	}
	#parseStyleText(text) {
		if (text == null) return;
		const declarations = String(text).split(';');
		for (const declaration of declarations) {
			const separator = declaration.indexOf(':');
			// skip blanks and malformed entries; custom properties are real
			// declarations and go through #applyStyleValue like any other
			if (separator <= 0) continue;
			this.#applyStyleValue(
				declaration.slice(0, separator).trim(),
				declaration.slice(separator + 1).trim()
			);
		}
	}
	/** Binds one css declaration, reacting to its value when it is a State. */
	#applyStyleValue(key, value) {
		if (typeof value === 'function') value = computed(value);
		if (value instanceof State) {
			const styleState = new StyleState(this.o.style, key, value);
			value.addContainer(styleState);
			// the container holds this element's CSSStyleDeclaration, so it
			// must be dropped when the element (row) leaves the tree
			this.#bindTeardown(() => value.removeContainer(styleState));
			writeStyle(this.o.style, key, value.value);
		} else {
			writeStyle(this.o.style, key, value);
		}
	}
	assignChildren() {
		this.#appendChildren(this.children);
	}
	/**
	 * A <select> drops a value that has no matching option, and attributes are
	 * assigned before children. Applies the value once the options exist, then
	 * again whenever they change (a list that loads late, a swapped branch).
	 */
	#keepSelectValue() {
		if (!('value' in this.attributes) && !('bind' in this.attributes)) return;
		const node = this.o;
		const apply = () => {
			if (node.hasAttribute('value')) node.value = node.getAttribute('value');
		};
		apply();
		// one value cannot describe several selections: leave those to the user
		if (node.multiple || isServer || typeof MutationObserver !== 'function') return;
		// remember what the user picked, so new options do not undo the choice
		const remember = () => node.setAttribute('value', node.value);
		node.addEventListener('change', remember);
		const observer = new MutationObserver(apply);
		observer.observe(node, { childList: true, subtree: true });
		this.#bindTeardown(() => {
			observer.disconnect();
			node.removeEventListener('change', remember);
		});
	}
	#appendChildren(children) {
		children.forEach((child, i) => {
			if (child === null || child === undefined || typeof child === "boolean") return;
			if (child instanceof JetzElement) {
				this.addPreviousElement(child, children, i);
			}
			this.append(child);
		});
	}
	addPreviousElement(element, children, childPosition) {
		const prevPosition = childPosition - 1;
		if (prevPosition >= 0) {
			let childPrev = children[prevPosition];
			if (childPrev instanceof State || (childPrev !== null && typeof childPrev === "function" && childPrev.prototype instanceof State))
				element.setPrevious(childPrev.container.last());
			else
				element.setPrevious(childPrev);
		}
	}
	append(child) {
		if (child === null || child === undefined) return this;
		if (arguments.length > 1) {
			this.#appendChildren(Array.from(arguments));
			return this;
		}
		// Fast path for static text, the most common child in large renders.
		if (typeof child === 'string' && this.o !== undefined) {
			warnStringifiedFunction(child);
			if (this.renderPosition == 0 && !_hydration?.text(this.o, child)) this.o.append(child);
			return this;
		}
		// kept as an element until this one renders, so it renders (and is released) with it
		if (this.o === undefined && child instanceof JetzElement) {
			this.children.push(child);
			return this;
		}
		let _child;
		if (typeof child === "object") {
			if (child instanceof JetzElement) {
				child.render(this);
				_child = child.getElement();
			} else if (child instanceof State || (child !== null && typeof child === "function" && child.prototype instanceof State)) {
				_child = child.generateMutable(this);
				// the state keeps a strong reference to this node; without this the
				// text/element node of a removed row stays reachable from the row's
				// state and keeps the whole detached subtree with it
				const node = _child;
				this.#bindTeardown(() => child.removeContainers(node, this.o));
			} else if (child instanceof ListState) {
				child.assignParent(this);
				// releasing this element (branch swap, re-render, loop row drop)
				// must take the views this append created with it: otherwise the
				// list keeps pinning the detached rows, their nodes and closures
				this.#bindTeardown(() => {
					child.detachFrom?.(this);
				});
				return this;
			} else if (
				child instanceof UniqueString ||
				child instanceof UniqueNumber
			) {
				_child = child;
			} else if (child instanceof Raw) {
				_child = child;
			} else if (child instanceof IfElse) {
				child.attachParent(this);
				if (!this.collectionConditionalChild.includes(child)) {
					this.collectionConditionalChild.push(child);
					// a branch swap re-renders this element's conditional children via
					// triggerCondition(): the child must be released when this element
					// leaves the tree, otherwise the swap keeps the whole detached
					// subtree (and its closures) reachable from the IfElse instance
					this.#bindTeardown(() => {
						child.disposeBindings?.();
						this.collectionConditionalChild =
							this.collectionConditionalChild?.filter(item => item !== child) ?? null;
					});
					Jetz.registerRemount(this);
				}
				if (typeof this.o !== "undefined") {
					// marker + first branch are rendered here to keep the child order
					child.trigger();
				} else {
					// parent is not rendered yet, replay on render
					this.children.push(child);
				}
				return this;
			} else if (child instanceof JetzArgument) {
				// asLink() and friends configure the element instead of adding a node
				if (typeof this.o === 'undefined') {
					this.children.push(child);
				} else {
					child.setElement(this);
					child.onAssigned();
				}
				return this;
			} else if (child instanceof StateListener) {
				this.#appendStateListener(child);
				return this;
			}
		} else if (typeof child === 'function' && !(child.prototype instanceof Component)) {
			const childFunction = renderComponent(child);
			if (Array.isArray(childFunction))
				this.append(...childFunction);
			else
				this.append(childFunction);
			return this;
		} else {
			_child = child;
			warnStringifiedFunction(child);
		}
		if (child instanceof Component) {
			return this.#appendComponent(child);
		} else if (typeof child != 'undefined' && child.prototype instanceof Component) {
			return this.#appendComponent(new child());
		}
		if (typeof this.o === "undefined") {
			this.children.push(_child);
		} else {
			if (this.renderPosition == 0) {
				if (_child instanceof Raw) {
					let nodes = toNodes(_child.get());
					if (nodes.length > 0 && !_hydration?.nodes(this.o, nodes))
						this.o.append(...nodes);
				} else if (!_hydration) {
					this.o.append(_child);
				} else if (_child instanceof Node) {
					// a claimed node is already in place
					if (_child.parentNode !== this.o) this.o.append(_child);
				} else if (!_hydration.text(this.o, String(_child))) {
					this.o.append(_child);
				}
			}
			// newly attached subtree is in the document: fire onMount down the tree
			if (child instanceof JetzElement && child.o) child.#notifyMounted();
		}
		if (child instanceof JetzElement) {
			if (!isServer) child.lifecycles?.onRendered?.();
		}

		return this;
	}
	/**
	 * Attaches a child that `append()` would otherwise re-render. `append()`
	 * always renders its child first, so feeding it a view the reconciler has
	 * already built discards the node that render produced and runs the child
	 * body a second time — doubling construction and leaving the lifecycle of
	 * the discarded pass registered against a detached node. This path only
	 * places the existing node and completes what `append()` does after it.
	 */
	attachRendered(child, before = null) {
		if (!(child instanceof JetzElement) || !child.o) {
			return this.append(child);
		}
		if (typeof this.o === 'undefined') {
			// same carrier `append()` uses before this element is rendered: the
			// node is replayed by assignChildren() once `this.o` exists
			this.children.push(child.o);
			return this;
		}
		if (!_hydration || child.o.parentNode !== this.o) {
			if (before) this.o.insertBefore(child.o, before);
			else this.o.append(child.o);
		}
		child.#notifyMounted();
		if (!isServer) child.lifecycles?.onRendered?.();
		return this;
	}
	/** Registers a reactive listener child - it renders nothing, its callback is triggered instead. */
	#appendStateListener(listener) {
		listener.attachParent(this);
		let previous = typeof this.o !== "undefined" ? this.o.lastChild : null;
		while (previous?.jetzAnchor) previous = previous.previousSibling;
		listener.attachPrev(previous);
		if (!this.collectionConditionalChild.includes(listener)) {
			this.collectionConditionalChild.push(listener);
			Jetz.registerRemount(this);
		}
		if (typeof this.o === "undefined") {
			// parent is not rendered yet, replay on render
			this.children.push(listener);
		} else if (!Jetz.isMounting) {
			// during a mount the first call comes from Jetz.triggerByState(),
			// which would otherwise notify the listener twice
			listener.trigger();
		}
		return this;
	}
	/** Renders a Component (instance or class) and wires its lifecycle hooks. */
	#appendComponent(component) {
		const childComponent = renderComponent(component);
		if (Array.isArray(childComponent)) {
			this.#appendChildren(childComponent);
			return this;
		}
		this.append(childComponent);
		return this;
	}
	initStyle() {
		// check if this.style have a value
		if (Obj.isNotEmpty(this._styleTarget)) this.#addStyle(this._styleTarget);
	}
	initListener() {
		if (!this._listener) return;
		for (let i = 0; i < this._listener.length; i++) this.#attachListener(this._listener[i]);
	}
	/** Binds and attaches a listener entry once, keeping the bound reference for off(). */
	#attachListener(listener) {
		if (listener.boundCallback) return;
		const cache = this._boundHandlerCache ?? (this._boundHandlerCache = new Map());
		const cached = cache.get(listener.callback);
		if (cached) listener.boundCallback = cached;
		else {
			listener.boundCallback = listener.callback.bind(this);
			cache.set(listener.callback, listener.boundCallback);
		}
		this.#addListener(listener.eventName, listener.boundCallback);
	}
	hide() {
		if (typeof this.o !== "undefined") {
			// preserve original display value before hiding
			const old = this.oldStyle ??= {};
			if (typeof old.display === "undefined") {
				old.display = this.o.style.display ?? "";
			}
			this.o.style.display = "none";
		} else {
			this.style.display = "none";
		}

		return this;
	}
	show() {
		if (typeof this.o === "undefined") {
			delete this.style.display;
			return this;
		}
		const old = this.oldStyle;
		if (old?.display && old.display !== "none") {
			this.o.style.display = old.display;
		} else {
			this.o.style.display = null;
		}
		return this;
	}
	text(data) {
		if (this.o) {
			this.o.textContent = data;
		} else {
			this.#dropPendingContent();
			this.children.push(String(data));
		}
		return this;
	}
	/** Forgets content that has not been rendered; directives such as listen() stay. */
	#dropPendingContent() {
		this.children = this.children.filter(child =>
			child instanceof JetzArgument || child instanceof StateListener);
		this._collectionConditionalChild = this._collectionConditionalChild?.filter(
			child => !(child instanceof IfElse)) ?? null;
	}
	#later(apply) {
		(this._queued ??= []).push(apply);
	}
	/**
	 * Edits a plain-text class list before render. False when the classes are
	 * reactive, so the edit has to wait for the element.
	 */
	#editPendingClass(edit) {
		const current = this.attributes.class;
		if (current != null && typeof current !== 'string') return false;
		const next = edit(current ? current.split(/\s+/).filter(Boolean) : []);
		if (next.length > 0) this.attributes.class = [...new Set(next)].join(' ');
		else delete this.attributes.class;
		return true;
	}
	removeAttr(attrName) {
		if (this.o) this.o.removeAttribute(attrName);
		else delete this.attributes[normalizeAttributeName(attrName)];
		return this;
	}
	addAttr(attrName, attrValue) {
		attrName = normalizeAttributeName(attrName);
		if (!this.o) {
			// render() reads the attributes, so recording it here is enough
			if (attrName === 'class') this.addClass(attrValue);
			else if (!isEventAttribute(attrName)) this.attributes[attrName] = attrValue;
			return this;
		}
		if (typeof attrValue === 'function') {
			attrValue = computed(attrValue);
		}
		if (attrName === 'class') {
			// #bindClassParts also covers a single reactive source, so this one
			// branch handles every case that can change after mount
			if (this.#hasReactiveParts(attrValue)) {
				this.#bindClassParts(attrValue);
			} else {
				this.addClass(attrValue);
			}
		} else {
			if (attrValue instanceof State) {
				const update = value => this.#setAttributeValue(attrName, value);
				update(attrValue.getValue());
				attrValue.subscribe(update);
				this.#bindTeardown(() => attrValue.unsubscribe(update));
			} else if (typeof attrValue === 'object') {
				if (attrValue !== null && attrValue.constructor.prototype instanceof JetzArgument) {
					attrValue.setElement(this);
					attrValue.onAssigned();
				}
			} else {
				this.#setAttributeValue(attrName, attrValue);
			}
		}
		return this;
	}
	#setAttributeValue(attrName, value) {
		// a reactive value can never install an inline event handler
		if (isEventAttribute(attrName)) return;
		value = sanitizeUrlAttribute(attrName, value);
		if (attrName === 'value') {
			this.o.value = value;
			if (value == null) this.o.removeAttribute(attrName);
			else this.o.setAttribute(attrName, value);
			return;
		}
		if (booleanAttributes.has(attrName.toLowerCase())) {
			const enabled = Boolean(value);
			if (enabled) this.o.setAttribute(attrName, attrName);
			else this.o.removeAttribute(attrName);
			const property = booleanAttributeProperties[attrName.toLowerCase()] || attrName.toLowerCase();
			if (property in this.o) this.o[property] = enabled;
			return;
		}
		this.o.setAttribute(attrName, value);
	}
	/** True when a class value - or any part of a merged array - can change. */
	#hasReactiveParts(value) {
		if (value instanceof State || typeof value === 'function') return true;
		if (Array.isArray(value)) return value.some(item => this.#hasReactiveParts(item));
		return false;
	}
	/**
	 * Binds a class attribute assembled from more than one source.
	 *
	 * `div(css('base'), css(() => …))` merges into `{ class: ['base', state] }`
	 * via mergeObject. A plain array used to fall through to addClass, which
	 * flattened it into a one-off classList, so every reactive part stayed
	 * frozen at the value it happened to hold on mount. Each part is kept so
	 * the whole attribute can be recomposed when any of them changes.
	 */
	#bindClassParts(value) {
		// re-binding replaces the previous wiring; without dropping it a re-render
		// would leave the earlier compose callback subscribed as well
		const newParts = (Array.isArray(value) ? value.flat(Infinity) : [value])
			.map(part => (typeof part === 'function' ? computed(part) : part));
		
		// Reuse a subscription only when the part stays at the SAME index with the
		// same identity. Matching by identity anywhere in the array kept the old
		// index's subscription alive while a second one was added at the new
		// index: subscriber counts grew with every shift and each stale compose
		// callback kept recomputing (and retaining the element).
		const oldParts = this._classParts ?? [];
		const oldUnsubs = this._classUnsubs ?? [];
		const newUnsubs = [];
		
		newParts.forEach((part, i) => {
			if (!(part instanceof State)) {
				newUnsubs.push(null);
				return;
			}
			const oldPart = oldParts[i];
			if (oldPart === part && oldUnsubs[i]) {
				// Same subscription, keep it
				newUnsubs.push(oldUnsubs[i]);
				return;
			}
			// New or moved part - subscribe a fresh compose
			const compose = () => this.#setClassAttribute(
				this._classParts.map(p => (p instanceof State ? p.getValue() : p))
			);
			part.subscribe(compose);
			newUnsubs.push(() => part.unsubscribe(compose));
		});
		
		// One shared teardown entry for the whole class attribute: rebinds used
		// to push a fresh entry into _disposers per part per call, which grew
		// without bound when a listen() recomposed the class on every change.
		if (!this._classPartsTeardown) {
			this._classPartsTeardown = () => {
				this._classPartsTeardown = null;
				this.#unbindClassParts();
			};
			this.#bindTeardown(this._classPartsTeardown);
		}
		
		// Unsubscribe every slot whose part is not reused at that index
		oldParts.forEach((part, i) => {
			if (part instanceof State && newParts[i] !== part) {
				oldUnsubs[i]?.();
			}
		});
		
		this._classParts = newParts;
		this._classUnsubs = newUnsubs;
		
		// Initial compose
		this.#setClassAttribute(
			this._classParts.map(part => (part instanceof State ? part.getValue() : part))
		);
	}
	#unbindClassParts() {
		this._classUnsubs?.forEach(off => off?.());
		this._classUnsubs = null;
		this._classParts = null;
		this._classPartsTeardown = null;
	}
	#setClassAttribute(value) {
		// `value` is already flat (produced by `_classParts.map(...)`), but each
		// entry can still be a multi-class string like 'a-1 b-2', so it has to be
		// split on whitespace the way `addClass` does. Done with an index loop +
		// charCode scanning: no regex engine, no intermediate filter/flatMap
		// arrays, and consecutive separators collapse for free (space only).
		const values = Array.isArray(value) ? value : [value];
		let className = '';
		for (let i = 0; i < values.length; i++) {
			const item = values[i];
			if (item == null || item === false || item === '') continue;
			const text = typeof item === 'string' ? item : String(item);
			let pending = '';
			for (let j = 0; j < text.length; j++) {
				const code = text.charCodeAt(j);
				// space, tab, LF, CR, FF, VT, NBSP
				if (code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11 || code === 160) {
					if (pending) { className = className ? className + ' ' + pending : pending; pending = ''; }
				} else {
					pending += text[j];
				}
			}
			if (pending) className = className ? className + ' ' + pending : pending;
		}
		if (className) this.o.setAttribute('class', className);
		else this.o.removeAttribute('class');
	}
	addClass(value) {
		if (typeof (this.o) === 'undefined') {
			const parts = [value].flat(Infinity);
			if (parts.every(part => part == null || part === false || typeof part === 'string')) {
				const tokens = parts.flatMap(part => part ? part.split(/\s+/).filter(Boolean) : []);
				if (!this.#editPendingClass(current => [...current, ...tokens])) {
					this.#later(() => this.addClass(value));
				}
			} else {
				const current = this.attributes.class;
				this.attributes.class = current == null ? value : [current, value].flat(Infinity);
			}
		} else {
			if (Array.isArray(value)) {
				const values = flatMap(value.map(x => (typeof x === 'string') ? x.split(/\s+/) : x))
					// classList stringifies whatever it is given, so a conditional
					// that resolved to false/null would otherwise be added as a
					// class literally named "false" or "null"
					.filter(item => item != null && item !== false && item !== '');
				this.#addClassClassification(values);
			} else if (typeof value === 'string') {
				// one token on a class-less element needs no split or classList
				if (value !== '' && !whitespacePattern.test(value) && !this.o.hasAttribute('class')) {
					this.o.className = value;
					return this;
				}
				// split on any whitespace run, not just plain spaces: a multiline
				// class string would otherwise hand classList.add a token that
				// still contains a newline, which throws and aborts the render.
				const tokens = value.split(/\s+/).filter(item => item !== '');
				if (tokens.length > 0) this.o.classList.add(...tokens);
			}
		}
		return this;
	}
	#addClassClassification(cssClass) {
		this.o.classList.add(...cssClass);
	}
	toggleClass(className) {
		if (this.o) {
			this.o.classList.toggle(className);
		} else if (!this.#editPendingClass(tokens => tokens.includes(className)
			? tokens.filter(token => token !== className)
			: [...tokens, className])) {
			this.#later(() => this.toggleClass(className));
		}
	}
	removeClass(className) {
		if (!this.o) {
			if (!this.#editPendingClass(tokens => className === "*" ? [] : tokens.filter(token => token !== className))) {
				this.#later(() => this.removeClass(className));
			}
			return this;
		}
		if (className === "*") {
			this.removeAttr("class");
		} else {
			this.o.classList.remove(className);
		}
		return this;
	}
	/** Swaps every class that equals `oldClass`, or matches it when it is a RegExp. */
	replaceClass(oldClass, newClass) {
		const matches = token => {
			if (!(oldClass instanceof RegExp)) return token === oldClass;
			oldClass.lastIndex = 0; // a /g pattern remembers where it stopped
			return oldClass.test(token);
		};
		const swap = tokens => {
			if (oldClass === "*") return [];
			if (!tokens.some(matches)) return tokens;
			return [...new Set(tokens.map(token => matches(token) ? newClass : token)
				.join(' ').split(/\s+/).filter(Boolean))];
		};
		if (!this.o) {
			if (!this.#editPendingClass(swap)) this.#later(() => this.replaceClass(oldClass, newClass));
			return this;
		}
		const current = [...this.o.classList];
		const next = swap(current);
		if (next !== current) this.o.setAttribute('class', next.join(' '));
		return this;
	}
	#addListener(eventName, callback) {
		this.o.addEventListener(eventName, callback);
	}
	on(eventName, callback = (e) => { }) {
		const listener = { eventName, callback };
		this.listener.push(listener);
		// the element can already be rendered, so attach right away
		if (typeof this.o !== "undefined") {
			this.#attachListener(listener);
		}
		return this;
	}
	data(dataName) {
		let value;
		if (this.o) {
			value = this.o.dataset[dataName];
		} else {
			const attribute = 'data-' + dataName.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
			const pending = this.attributes[attribute];
			value = pending instanceof State ? pending.getValue() : pending;
			if (value != null) value = String(value);
		}
		if (typeof value === "undefined") {
			console.error(`data ${dataName} no exist in ${this.o}`);
		}
		return value;
	}
	value(newValue = null) {
		if (!this.o) {
			if (newValue != null) this.attributes.value = newValue;
			const pending = this.attributes.value ?? this.attributes.bind;
			return pending instanceof State ? pending.getValue() : pending;
		}
		if (newValue != null) {
			if (typeof this.o.value === "undefined") {
				console.error(`The ${this.o} not support for value`);
				return undefined;
			}
			if (typeof newValue !== "undefined") {
				this.o.value = newValue;
			}
		}
		return this.o.value;
	}
	empty() {
		// fire destroy hooks for the removed subtree
		if (this.o) {
			[...this.o.childNodes].forEach(node => {
				const $ = node.$;
				if ($ instanceof JetzElement) $.destroyLifecycle();
			});
		}
		// the children are dropped for good here, so release their bindings too
		this.children.forEach(child => {
			if (child instanceof JetzElement) child.disposeBindings();
		});
		if (this.o) {
			this.children = [];
			this.o.innerHTML = "";
		} else {
			this.#dropPendingContent();
		}
		return this;
	}
	remove() {
		if (this.o) {
			this.destroyLifecycle();
			// remove() is a real drop: release reactive bindings (subscribers,
			// computed/effect scopes, listeners, class parts) and the strong
			// remount registry entry, then detach the node. Internal hide/show
			// paths (_if/_else) detach the raw node instead and keep bindings.
			this.disposeBindings();
			this.o.remove();
		}
	}
	/** Fires onDestroy for this element and its whole subtree. */
	destroyLifecycle() {
		if (this.lifecycle) this.lifecycle.runDestroy();
		this.children.forEach(child => {
			if (child instanceof JetzElement) child.destroyLifecycle();
		});
	}
	/** Removes a previously attached event listener. */
	off(eventName, callback) {
		const listener = this.listener.find(item => item.eventName === eventName && item.callback === callback);
		this.o?.removeEventListener(eventName, listener?.boundCallback ?? callback);
		if (listener) {
			this.listener = this.listener.filter(item => item !== listener);
		}
		return this;
	}
	/** Applies style(s) before or after render. */
	setStyle(styles) {
		if (typeof this.o === "undefined") {
			Object.assign(this.style, styles);
		} else {
			this.#addStyle(styles);
		}
		return this;
	}
	getStyle(key) {
		return this.o ? this.o.style[key] : this.style[key];
	}
	/** Gets an attribute value (rendered or pending). */
	attr(name) {
		return this.o ? this.o.getAttribute(name) : this.attributes[name];
	}
	disable() {
		this.addAttr('disabled', 'disabled');
		return this;
	}
	enable() {
		this.removeAttr('disabled');
		return this;
	}
	focus() {
		if (this.o) this.o.focus();
		return this;
	}
	blur() {
		if (this.o) this.o.blur();
		return this;
	}
	getParent() {
		return this.parent;
	}
	id(idName) {
		this.attributes.id = idName;
		return this;
	}
	findId(idName) {
		var element = document.getElementById(idName);
		return element.$;
	}
}
// Rarely written fields live on the prototype: an element pays for one only once
// it is actually set, which matters with hundreds of thousands of wrappers.
JetzElement.prototype.oldStyle = null;
JetzElement.prototype._styleTarget = null;
JetzElement.prototype._styleProxy = null;
JetzElement.prototype.__scope = null;
JetzElement.prototype._listener = null;
JetzElement.prototype.position = undefined;
JetzElement.prototype.childPosition = 0;
JetzElement.prototype.lifecycles = null;
JetzElement.prototype._collectionConditionalChild = null;
JetzElement.prototype.renderPosition = 0;
JetzElement.prototype.lifecycle = null;
JetzElement.prototype.boundary = null;
JetzElement.prototype._attributes = null;
JetzElement.prototype._classParts = null;
JetzElement.prototype._classUnsubs = null;
JetzElement.prototype._classPartsTeardown = null;
JetzElement.prototype._disposers = null;
JetzElement.prototype._queued = null;

class Jetz {
	/**
	 * When true, elements remember the stack that created them, so a binding error
	 * can point at the offending line. Off by default: it captures a stack per
	 * element, which is measurable on large lists.
	 */
	static devtools = false;
	// Jetz Element Collection that have If Else Annotation
	static remountByAttr = [];
	/**
	 * Membership index for `remountByAttr`: `isAllowToRemount()` ran
	 * `Array#includes` per registration, i.e. O(n²) over a page with thousands of
	 * conditional parents. The index is trusted only while the public array is
	 * the one it was built for and has the length it expects; if user code
	 * replaced or mutated the array directly, it falls back to a linear scan.
	 */
	static #remountIndex = new WeakSet();
	static #remountIndexedArray = null;
	static #remountIndexedLength = 0;
	/**
	 * When true, `javascript:` / `vbscript:` / `data:text/html` URLs are written
	 * into `href`, `src`, `action`, … unchanged. Off by default (they are blocked).
	 */
	static allowUnsafeUrls = false;
	/**
	 * Optional central error handler `(error, info) => void` for errors thrown by
	 * lifecycle hooks, effects and event listeners that Jetz already catches.
	 * Defaults to `console.error`.
	 */
	static errorHandler = null;
	/** @internal Routes a caught error to `Jetz.errorHandler` (or the console). */
	static reportError(error, info = {}) {
		const handler = Jetz.errorHandler;
		if (typeof handler === 'function') {
			try { handler(error, info); return; } catch (handlerError) { console.error(handlerError); }
		}
		console.error(error);
	}
	static #onRenderedCollections = [];
	static #isMounting = false;
	static #devtoolsListeners = new Set();
	// live component lifecycle contexts
	static #lifecycles = new Set();
	/** True while Jetz.mount() renders and triggers the element tree. */
	static get isMounting() {
		return Jetz.#isMounting;
	}
	/** @internal True while a devtools observer is installed (hot-path guard,
	 *  so the per-element event objects are not allocated in normal runs). */
	static get isObservingDevtools() {
		return Jetz.#devtoolsListeners.size > 0;
	}
	/** Subscribes to opt-in element and component lifecycle events. */
	static observeDevtools(listener) {
		if (typeof listener !== 'function') throw new TypeError('Jetz.observeDevtools expects a function');
		Jetz.#devtoolsListeners.add(listener);
		return () => Jetz.#devtoolsListeners.delete(listener);
	}
	/** @internal Emits instrumentation only when a devtools subscriber is installed. */
	static emitDevtoolsEvent(event) {
		if (Jetz.#devtoolsListeners.size === 0) return;
		for (const listener of Jetz.#devtoolsListeners) {
			try {
				listener(event);
			} catch (error) {
				console.error('Jetz devtools observer failed:', error);
			}
		}
	}
	/** Registers a component lifecycle context for update/destroy tracking. */
	static registerLifecycle(context) {
		Jetz.#lifecycles.add(context);
	}
	/** Drops a context the sweep can never fire again (already destroyed). */
	static releaseLifecycle(context) {
		Jetz.#lifecycles.delete(context);
	}
	/**
	 * How many component lifecycles the sweep still tracks. A diagnostic with no
	 * references of its own: a number, so reading it cannot retain a component.
	 */
	static get liveLifecycles() {
		return Jetz.#lifecycles.size;
	}
	static #triggerDepth = 0;
	/**
	 * Maximum nesting of triggerByState() calls. Lifecycle hooks, listeners and
	 * conditionals may write state, which re-enters this method; the per-context
	 * runUpdate() guard already breaks component cycles, this cap is the last
	 * line of defence for exotic hook/subscriber ping-pong.
	 */
	static #MAX_TRIGGER_DEPTH = 100;
	static triggerByState() {
		if (Jetz.#triggerDepth >= Jetz.#MAX_TRIGGER_DEPTH) {
			Jetz.reportError(new Error(
				`Jetz: reactive trigger recursion exceeded depth ${Jetz.#MAX_TRIGGER_DEPTH}; the nested trigger was dropped. `
				+ 'A lifecycle hook or subscriber is writing state in a cycle - break the cycle or write inside batch().'
			), { source: 'triggerByState' });
			return;
		}
		Jetz.#triggerDepth++;
		try {
			// Walk by index, not forEach(): forEach() visits a range fixed before the
			// first callback, but a trigger can build new UI whose _if/_elseif children
			// register their parent element onto remountByAttr mid-pass (e.g. an
			// ifElse branch rendering a panel that contains its own conditionals).
			// Such a parent would miss its first trigger and show every branch at once
			// until the next state change. New entries only appear once per freshly
			// built element (IfElse re-renders only on a condition change), so the
			// growing index terminates.
			for (let i = 0; i < this.remountByAttr.length; i++) {
				const element = this.remountByAttr[i];
				element.collectionConditionalChild.forEach(rm => rm.trigger());
			}
			if (!Jetz.#isMounting) {
				Jetz.#sweepLifecycles();
			}
		} finally {
			Jetz.#triggerDepth--;
		}
	}
	/** Fires onUpdate for live components and onDestroy for detached ones. */
	static #sweepLifecycles() {
		Jetz.#lifecycles.forEach(context => {
			const node = context.entry?.o;
			if (node && !node.isConnected) {
				context.runDestroy();
				Jetz.#lifecycles.delete(context);
			} else if (node && !context.mounted) {
				// connected after a route swap or late render: onMount never ran yet
				context.runMount();
			} else if (context.mounted && !context.destroyed) {
				context.runUpdate();
			}
		});
	}
	static addRenderedEffect(callback) {
		if (isServer) return;
		Jetz.#onRenderedCollections.push(callback)
	}
	/**
	 * @internal Used by `jetz/server`. Runs one synchronous render with its own
	 * remount, lifecycle and rendered-callback registries and its own reactive
	 * scope, then releases everything it created and puts the previous state back.
	 */
	static runOnServer(task, onError = null, hydratable = false) {
		if (isServer) throw new Error('Jetz: a server render cannot be started inside another one.');
		const previous = {
			remount: Jetz.remountByAttr,
			lifecycles: Jetz.#lifecycles,
			rendered: Jetz.#onRenderedCollections,
			errorHandler: Jetz.errorHandler,
			scope: _activeScope
		};
		const scope = new ReactiveScope();
		Jetz.remountByAttr = [];
		Jetz.#lifecycles = new Set();
		Jetz.#onRenderedCollections = [];
		if (onError) Jetz.errorHandler = onError;
		_activeScope = scope;
		isServer = true;
		_hydratable = hydratable;
		try {
			return task();
		} finally {
			scope.dispose();
			isServer = false;
			_hydratable = false;
			_activeScope = previous.scope;
			Jetz.remountByAttr = previous.remount;
			Jetz.#lifecycles = previous.lifecycles;
			Jetz.#onRenderedCollections = previous.rendered;
			Jetz.errorHandler = previous.errorHandler;
		}
	}
	static onFirstRenderPage() {
		// drain, don't replay: the queue was never cleared, so it grew with every
		// render for the page's lifetime and a second mount re-ran old callbacks
		const callbacks = Jetz.#onRenderedCollections;
		Jetz.#onRenderedCollections = [];
		callbacks.forEach(callback => callback());
		// nodes are attached after mount; fire onMount for every live component
		Jetz.#lifecycles.forEach(context => {
			if (context.entry?.o?.isConnected) {
				context.runMount();
			}
		});
	}
	static mount(jetzElement, target, event = { onStart() { }, onLoad() { } }) {
		if (typeof (target) === 'string') {
			target = document.querySelector(target);
		}
		if (target == null) {
			console.error('Jetz.mount: mount target not found');
			return;
		}
		let components = flatMap([jetzElement])
		this.onStart(event.onStart);
		Jetz.#isMounting = true;
		try {
			if (Array.isArray(components)) {
				components.forEach(element => {
					if (element != null) {
						if (typeof element === 'function' || element instanceof Component) {
							// renderComponent() gives the documented bootstrap
							// (Jetz.mount(App, '#app')) a real LifecycleContext: hooks in
							// the ROOT component used to be ignored (it was called
							// plainly, useLifecycle() warned and dropped them) and a
							// class root threw when invoked without `new`. The render
							// scope it opens also owns the root's effect()/computed(),
							// so Jetz.unmount() releases them with the tree.
							element = renderComponent(element);
						}

						element.render();
						target.append(element.getElement());
					}
				});
			}
			Jetz.onFirstRenderPage();
			Jetz.triggerByState();
		} finally {
			Jetz.#isMounting = false;
		}

		this.onLoad(event.onLoad);
	}
	/**
	 * Takes over markup from `renderToString(app, { hydratable: true })`: keeps its
	 * nodes and attaches listeners and state to them. On an empty target this is
	 * `mount()`. Text and attributes follow the client; where the structure
	 * differs, the rest is rendered fresh and `onMismatch` is told the first spot.
	 *
	 * @param {Function} app - the same factory the server rendered
	 */
	static hydrate(app, target, options = {}) {
		const { onStart, onLoad, onMismatch } = options;
		if (typeof target === 'string') target = document.querySelector(target);
		if (target == null) {
			console.error('Jetz.hydrate: target not found');
			return;
		}
		if (!target.firstChild) return Jetz.mount(app, target, { onStart, onLoad });

		const typed = captureUserInput(target);
		const session = new Hydration(target);
		this.onStart(onStart);
		Jetz.#isMounting = true;
		try {
			_hydration = session;
			try {
				flatMap([app]).forEach(entry => {
					if (entry == null) return;
					const element = typeof entry === 'function' || entry instanceof Component
						? renderComponent(entry)
						: entry;
					session.roots.add(element);
					element.render();
					if (element.getElement().parentNode !== target) target.append(element.getElement());
				});
				session.finish();
			} finally {
				_hydration = null;
			}
			Jetz.onFirstRenderPage();
			Jetz.triggerByState();
		} finally {
			Jetz.#isMounting = false;
		}
		restoreUserInput(typed);
		session.after.forEach(task => task());
		if (session.mismatch && onMismatch) onMismatch(session.mismatch);
		this.onLoad(onLoad);
	}
	static style(cssStyle) {
		const _style = document.createElement("style");
		_style.textContent = cssStyle;
		document.head.append(_style);
	}
	static onStart(callback) {
		if (callback != null) {
			callback.call();
		}
	}
	static onLoad(callback) {
		if (callback != null) {
			if (document.readyState === 'loading') {
				document.addEventListener('DOMContentLoaded', () => callback(), { once: true });
			} else {
				callback();
			}
		}
	}
	static isAllowToRemount(findElement) {
		const list = Jetz.remountByAttr;
		if (list === Jetz.#remountIndexedArray && list.length === Jetz.#remountIndexedLength) {
			return !Jetz.#remountIndex.has(findElement);
		}
		// the array was replaced or edited outside Jetz: rebuild the index
		Jetz.#remountIndex = new WeakSet(list.filter(item => item !== null && typeof item === 'object'));
		Jetz.#remountIndexedArray = list;
		Jetz.#remountIndexedLength = list.length;
		return !Jetz.#remountIndex.has(findElement);
	}
	/** @internal Adds an element to `remountByAttr`, keeping the index in sync. */
	static registerRemount(element) {
		if (!Jetz.isAllowToRemount(element)) return;
		Jetz.remountByAttr.push(element);
		Jetz.#remountIndex.add(element);
		Jetz.#remountIndexedLength = Jetz.remountByAttr.length;
	}
	/** @internal Removes an element from `remountByAttr`, keeping the index in sync. */
	static unregisterRemount(element) {
		if (Jetz.isAllowToRemount(element)) return;
		Jetz.remountByAttr = Jetz.remountByAttr.filter(item => item !== element);
		Jetz.#remountIndex.delete(element);
		Jetz.#remountIndexedArray = Jetz.remountByAttr;
		Jetz.#remountIndexedLength = Jetz.remountByAttr.length;
	}
	static use(app) {
		app.install(Jetz);
	}
	static get version() {
		return '1.7.0';
	}
	/** Clears the target container (string selector or element). */
	static unmount(target) {
		if (typeof target === 'string') {
			target = document.querySelector(target);
		}
		if (target) {
			// fire onDestroy for components rendered inside the container
			[...target.querySelectorAll('*')].forEach(node => {
				const $ = node.$;
				if ($ instanceof JetzElement) {
					$.destroyLifecycle();
					// the container is being wiped: release reactive bindings too
					$.disposeBindings();
				}
			});
			target.innerHTML = '';
		}
	}
}
class StyleState {
	container;
	key;
	value;
	constructor(container, key, value) {
		this.container = container;
		this.key = key;
		this.value = value;
	}
}
/**
 * Reactive state container. Bind it to attributes/children to keep the DOM
 * in sync; call `setState` (or set `.value`) to update all bound containers.
 */
const _defaultStateHandler = { get(obj, prop) { return obj[prop] }, set(obj) { } };
const _computedStateHandler = {
	get(obj) { return obj.getValue(); },
	set(obj, val) { obj.setState(val); return true; }
};

class State {

	#value;
	#handler;
	// both lists start empty and are created on first use, sized to what they
	// hold: pushing onto `[]` reserves room for many entries that never come
	#subscribers = null;
	get container() { return this._container ??= []; }
	set container(value) { this._container = value; }
	constructor(value, handler = _defaultStateHandler) {
		this.#value = value;
		this.#handler = handler;
	}
	addContainer(container) {
		this.container.push(container)
	}
	/** Detaches a container previously added with `addContainer`/`generateMutable`. */
	removeContainer(container) {
		this.container = this.container.filter(item => item !== container);
		return this;
	}
	/**
	 * Detaches every container bound to `node` or to a node inside `root`.
	 * A state that renders an element swaps its container on every update, so the
	 * exact node is not always the one still held; `root` covers the replacements.
	 */
	removeContainers(node, root = null) {
		this.container = this.container.filter(item => {
			if (item === node) return false;
			if (root != null && item instanceof Node && root.contains?.(item)) return false;
			return true;
		});
		return this;
	}
	generateMutable(parent = null) {
		let element = null;
		if (this.#value instanceof JetzElement) {
			// hydration needs to know whose child this is, to claim the right node
			this.#value.render(_hydration ? parent : null);
			element = this.#value.getElement();
		} else {
			// Reuse an existing Text node only while it is still unparented.
			// A State may be bound in several trees at once; handing the same
			// node to a second parent would detach it from the first one.
			const existingText = this._container?.find(c => c instanceof Text && c.parentNode == null && !c.jetzHeld);
			const claimed = _hydration && parent?.o
				? _hydration.text(parent.o, this.#value === undefined ? '' : String(this.#value))
				: null;
			element = claimed ?? existingText ?? new Text(this.#value);
		}
		if (this._container?.length) this._container.push(element);
		else this._container = [element];
		return element;
	}
	/** Registers a listener invoked as `listener(newValue, oldValue)` on every change. */
	subscribe(listener) {
		if (typeof listener !== 'function') return this;
		if (this.#subscribers?.length) this.#subscribers.push(listener);
		else this.#subscribers = [listener];
		return this;
	}
	unsubscribe(listener) {
		this.#subscribers = this.#subscribers?.filter(fn => fn !== listener) ?? null;
		return this;
	}
	/**
	 * How many subscribers this state still holds. Diagnostic only: it reads a
	 * length, so a test that observes retention cannot retain anything itself.
	 */
	get subscriberCount() {
		return this.#subscribers?.length ?? 0;
	}
	setState(newValue) {
		const oldValue = this.#value;
		this.#value = newValue;
		if (_batchDepth > 0 || _isFlushingBatch) {
			if (!_pendingBatchStates.has(this)) {
				_pendingBatchStates.set(this, () => this.#notify(oldValue));
			}
			return;
		}
		this.#notify(oldValue);
		Jetz.triggerByState();
	}
	#notify(oldValue) {
		// Each container and each subscriber is isolated: one throwing target
		// used to abort the forEach/map and silently freeze every binding and
		// computed registered after it. Errors are routed to Jetz.reportError
		// and the notification continues.
		this.container = this.container.map(container => {
			try {
				if (this.#value instanceof JetzElement) {
					this.#value.render();
					let element = this.#value.getElement();
					// the swapped-out node is detached for good: release its bindings
					const previous = container.$;
					container.replaceWith(element);
					if (previous instanceof JetzElement && previous !== this.#value) {
						previous.disposeBindings?.();
					}
					// trigger lifecycle
					if (!isServer) this.#value.lifecycles?.onRendered?.();
					return element;
				} else if (typeof (this.#value) === 'object') {
					// console.log('obj')
				} else {
					this.#assignContainerValue(container, this.#value);
				}
			} catch (error) {
				Jetz.reportError(error, { source: 'state container update' });
			}
			return container;
		});
		this.#subscribers?.forEach(fn => {
			try {
				fn(this.#value, oldValue);
			} catch (error) {
				Jetz.reportError(error, { source: 'state subscriber' });
			}
		});
	}
	#assignContainerValue(container, value) {
		if (container instanceof HTMLElement) {
			// state values are text everywhere else (Text nodes); writing them as
			// markup here turned a string state into an HTML injection sink. Use
			// html`…` / Raw for intentional markup.
			container.textContent = value == null ? '' : String(value);
		} else if (container instanceof Attr) {
			if (container.nodeName === 'value') {
				container.ownerElement.value = value;
				container.nodeValue = value;
			} else
				container.nodeValue = value;
		} else if (container instanceof Text) {
			container.textContent = value;
		} else if (container instanceof StyleState) {
			container.value = value;
			writeStyle(container.container, container.key, container.value);
		}
	}
	getValue() {
		return this.#value;
	}
	/** Untracked read: returns the value without registering in computed/effect. */
	peek() {
		return this.#value;
	}
	get value() {
		// auto-tracking: register this state as a dependency
		if (_trackingEffect) {
			_trackingEffect.add(this);
		}
		// custom read mapping: the handler may transform the raw value
		// (stateOf(v, { get })); returning undefined keeps the raw value
		const mapped = this.#handler.get(this);
		return mapped === undefined ? this.getValue() : mapped;
	}
	set value(val) {
		this.#handler.set(this, val);
	}
	toString() {
		if (this.constructor.name === State.name)
			return String(this.#value);
		else if (this.constructor.name === ListState.name)
			return this.values.join(',');
	}
	valueOf() {
		return this.#value;
	}
}

class _RememberStateTemp {
	static storageDriver = (function () {
		try { return localStorage; } catch (e) { return null; }
	})();
	static keyRememberState = 'app-remember-state';
	static rememberCollections = {};
	static assignCollectionValue(id, childKey, childValue) {
		if (isServer || this.storageDriver == null) return;
		// The in-memory collection is the single source of truth: the old code
		// re-read and re-parsed the whole blob from localStorage on every write,
		// which cost O(total) per keystroke on remembered fields. init() loads
		// once; concurrent-tab merges were only approximated before and are
		// last-write-wins now.
		if (!this.rememberCollections || typeof this.rememberCollections !== 'object') {
			this.rememberCollections = {};
		}
		if (!Object.prototype.hasOwnProperty.call(this.rememberCollections, id)) {
			this.rememberCollections[id] = {};
		}
		this.rememberCollections[id][childKey] = childValue;
		// save collection
		try {
			this.storageDriver.setItem(this.keyRememberState, JSON.stringify(this.rememberCollections));
		} catch (e) { /* storage unavailable or full */ }
	}
	static getCollectionValue(id, key, def = null) {
		if (isServer || this.storageDriver == null) return def;
		const collections = this.rememberCollections[id];
		if (collections == null) return def;
		const value = collections[key];
		if (value == null) return def;
		return value;
	}
	static init() {
		if (this.storageDriver == null) {
			this.rememberCollections = {};
			return;
		}
		const _rememberCollections = this.storageDriver.getItem(this.keyRememberState);
		if (_rememberCollections == null) {
			this.rememberCollections = {};
		} else {
			try {
				this.rememberCollections = JSON.parse(_rememberCollections);
			} catch (e) {
				this.rememberCollections = {};
			}
		}
	}
}
_RememberStateTemp.init();

class RememberState extends State {
	id;
	static #idTemp = 0;
	static generateId(_state) {
		RememberState.#idTemp++;
		_state.id = _state.pathId + RememberState.#idTemp;
	}
	valueOf() {
		return this.getValue();
	}
	pathId = location.pathname.split('/').join('__');
	constructor(value, handler = { get(obj) { }, set(obj) { } }, key) {
		super(value, handler);
		if (key === undefined) {
			RememberState.generateId(this);
		} else {
			this.id = `${this.pathId}__key__${key}`;
		}
		let oldValue = _RememberStateTemp.getCollectionValue(this.pathId, this.id);
		if (oldValue != null) {
			this.setState(oldValue);
		}
	}
	setState(newValue) {
		super.setState(newValue);
		_RememberStateTemp.assignCollectionValue(this.pathId, this.id, newValue);
	}
	toString() {
		return this.getValue();
	}
	// toInteger(){
	// 	return this.getValue();
	// }
}

/**
 * Indexes of the longest strictly increasing subsequence of `values`, which are
 * already in list order. Patience sorting: `tails[k]` holds the index of the
 * smallest value an increasing run of length k+1 can end with, so each element
 * is placed by binary search and the whole pass costs O(n log n) — the run is
 * what a keyed refresh can leave untouched while it moves the rest.
 */
function longestIncreasingRun(values) {
	const tails = [];
	const previous = new Array(values.length).fill(-1);
	for (let i = 0; i < values.length; i++) {
		let low = 0;
		let high = tails.length;
		while (low < high) {
			const mid = (low + high) >> 1;
			if (values[tails[mid]] < values[i]) low = mid + 1;
			else high = mid;
		}
		if (low > 0) previous[i] = tails[low - 1];
		tails[low] = i;
	}
	const kept = new Set();
	// the run ends at the index stored in the last tail, not at the last position
	// of the tails array
	for (let i = tails.length ? tails[tails.length - 1] : -1; i !== -1; i = previous[i]) kept.add(i);
	return kept;
}

/**
 * A list view that owns several sibling elements rendered by one item, e.g.
 * `loop(list, item => [li(item.title), li(item.body)])`. It quacks like a single
 * JetzElement for the view bookkeeping (remove/replace), but keeps the render
 * function's structure in the DOM instead of hiding it behind a carrier tag.
 */
class ListViewGroup {
	constructor(elements) {
		this.elements = elements;
	}
	/** DOM nodes currently backing this view. */
	getNodes() {
		return this.elements.map(element => element?.getElement?.()).filter(Boolean);
	}
	/** First node, so single-node consumers keep working. */
	getElement() {
		return this.getNodes()[0] ?? null;
	}
	remove() {
		this.elements.forEach(element => element?.remove?.());
	}
}

export class ListState extends Array {
	parentElement = [];
	values = [];
	views = [];
	uniqueValue = false;
	isRemember = false;
	objRemember;
	/** @internal key extractor for keyed reconciliation */
	_keyFn = null;
	/** @internal enable keyed reconciliation */
	_useKeyedReconciliation = false;
	/** @internal maps key -> { item, view (JetzElement) } per parent */
	_keyMaps = [];
	/** Start and end nodes of each rendering, parallel to `parentElement`. */
	#anchors = [];
	/** Warn-once flag for the duplicate-key degradation below. */
	#keyWarningIssued = false;
	/** @internal lazy version signal, created on first reactive read */
	#version = null;
	/**
	 * A list pushes its views on mutation, which makes it renderable but not
	 * readable: a `computed` that samples a list had no signal to re-run on.
	 * This version State is that signal, so a list can also be passed as a
	 * component prop or read inside a derived value.
	 */
	get version() {
		if (this.#version === null) this.#version = new State(0);
		return this.#version;
	}
	/** Tracked snapshot of the items; writing replaces the whole list. */
	get value() {
		return this.version.value, this.values;
	}
	set value(next) {
		this.set(Array.isArray(next) ? next : (next === null || next === undefined || next === '' ? [] : [next]));
	}
	subscribe(listener) {
		return this.version.subscribe(listener);
	}
	unsubscribe(listener) {
		return this.version.unsubscribe(listener);
	}
	/**
	 * Bumps the lazy version signal. Returns true when the signal exists -
	 * its setState() already drives Jetz.triggerByState() - so callers run the
	 * trigger themselves only when no reactive reader ever allocated the
	 * signal. Without that fallback `set()`/`transform()`/`sort()` left every
	 * `_if`/`ifElse`/`listen()` stale while `removeAt()` updated them.
	 */
	#bump() {
		// Lists nobody reads reactively never allocate the signal.
		if (this.#version === null) return false;
		this.#version.setState(this.#version.peek() + 1);
		return true;
	}
	#syncArray() {
		// Index copy instead of `super.splice(0, this.length, ...values)`: the
		// spread hands every value in as one argument and overflows the call
		// stack around ~100k items. Writing indices has no such limit.
		const values = this.values;
		for (let i = 0; i < values.length; i++) this[i] = values[i];
		this.length = values.length;
	}
	#commitValues(values) {
		// a sequence wraps every write, not only push(), so equal values stay apart
		if (this.uniqueValue) values = values.map(value => this.#fixValue(value));
		this.values = values;
		this.#syncArray();
		this.renderView(true);
		if (!this.#bump()) Jetz.triggerByState();
		if (this.isRemember) this.#persistRemembered();
		return this;
	}

	/**
	 * Builds a list from an existing array without rest/spread argument
	 * expansion, so arbitrarily large arrays are safe (the rest-args API of
	 * `listOf(...items)` and the constructor is limited by the engine's
	 * maximum argument count).
	 */
	static fromArray(values) {
		const list = new ListState(false);
		list.values = Array.isArray(values) ? values.slice() : [values];
		list.length = list.values.length;
		list.#syncArray();
		return list;
	}

	asUnique() {
		this.uniqueValue = true;
		this.values = this.values.map(val => {
			return this.#fixValue(val)
		});
		this.#syncArray();
		return this;
	}

	/**
	 * Marks this list as persisted to localStorage (per page path) via a
	 * RememberState. Restores previously saved values and keeps saving on
	 * every mutation. Returns the same list for chaining.
	 */
	asRemember(key) {
		if (this.isRemember) return this;
		const objRemember = new RememberState(serializeRemembered(this.values), undefined, key);
		const saved = JSON.parse(objRemember.valueOf());
		this.isRemember = true;
		this.objRemember = objRemember;
		return this.#commitValues(saved.map(item => this.#prepareRememberedItem(item)));
	}
	/** @internal one persist subscription per row/nested state per list */
	#rememberSeen = new WeakSet();
	#prepareRememberedItem(item) {
		const prepared = hydrateRememberedItem(item);
		// One persist subscription per row (and nested state) per list: the old
		// code re-subscribed on every set()/push()/transform(), so N re-sets gave
		// each row N callbacks and every mutation ran N full-storage persists
		// that grew without bound.
		subscribeRememberedValues(prepared, () => this.#persistRemembered(), this.#rememberSeen);
		return prepared;
	}
	#persistRemembered() {
		this.objRemember.setState(serializeRemembered(this.values));
	}

	at(index) {
		return this.values[index];
	}

	renderCallback = item => { return item };

	constructor(isRemember = false, ...values) {
		if (isRemember) {
			var objRemember = new RememberState(serializeRemembered(values));
			values = JSON.parse(objRemember.valueOf()).map(hydrateRememberedItem);
			super(...values);
			this.isRemember = true;
			this.objRemember = objRemember;
		} else {
			super(...values);
		}
		this.values = values;
		this.length = values.length;
		if (this.isRemember) {
			this.values.forEach(item => subscribeRememberedValues(item, () => this.#persistRemembered(), this.#rememberSeen));
		}
	}
	set(newData) {
		const values = this.isRemember
			? newData.map(item => this.#prepareRememberedItem(item))
			: newData;
		return this.#commitValues(values);
	}
	clear() {
		this.empty();
	}
	empty() {
		this.set([]);
	}
	createItemView(parent, item, index) {
		// Each item render gets its own scope: every effect/computed/binding it
		// creates is registered there and released together when the reconciler
		// drops this view (keyed removal, item swap, or a full refresh).
		const { value: view, scope } = withReactiveScope(() => {
			// Publish which item is being built so a binding error raised by the
			// render callback can name the item and its template instead of only
			// the internal frame that read `.value`.
			const previousContext = _renderContext;
			_renderContext = {
				index,
				key: this._keyFn ? this._keyFn(item) : undefined,
				template: this.renderCallback
			};
			try {
				return this.#buildItemView(parent, item, index);
			} finally {
				_renderContext = previousContext;
			}
		});
		if (view != null && typeof view === 'object') adoptScope(view, scope);
		return view;
	}
	#buildItemView(parent, item, index) {
		var renderedItem = this.renderCallback(item, index);
		// a render function may return several nodes for one item: keep them as
		// siblings instead of collapsing them into a carrier element
		const parts = (Array.isArray(renderedItem) ? renderedItem.flat(Infinity) : [renderedItem])
			.filter(entry => entry != null && entry !== false);
		if (parts.length === 1 && parts[0] instanceof JetzElement) {
			parts[0].render(parent);
			return parts[0];
		}
		if (parts.length > 1 && parts.every(entry => entry instanceof JetzElement)) {
			// render eagerly so the nodes exist for keyed reordering, matching
			// the single-element path below
			parts.forEach(element => element.render(parent));
			return new ListViewGroup(parts);
		}
		// plain values need a carrier element so views stay removable/replaceable
		const carrier = createElement('span', renderedItem);
		carrier.render(parent);
		return carrier;
	}
	/** DOM nodes backing a stored view (single element, group, or raw node). */
	#viewNodes(view) {
		if (view instanceof JetzElement) return [view.getElement()];
		if (view instanceof ListViewGroup) return view.getNodes();
		return view ? [view] : [];
	}
	/** Removes a stored view whatever shape it has. */
	#removeView(view) {
		this.#releaseView(view);
		if (view instanceof JetzElement) { view.o?.remove(); return; }
		if (view instanceof ListViewGroup) { view.remove(); return; }
		view?.remove?.();
	}
	/**
	 * Releases a view's scope, bindings and lifecycle but leaves its nodes in the
	 * DOM. `#removeView` couples the two; a bulk path needs them apart, so every
	 * `onDestroy` still runs while its node is connected exactly as it would be
	 * one node at a time.
	 */
	#releaseView(view) {
		// release the item's reactive scope before detaching its nodes
		disposeViewScope(view);
		if (view instanceof JetzElement) { view.disposeBindings?.(); view.destroyLifecycle(); return; }
		if (view instanceof ListViewGroup) {
			view.elements.forEach(element => element?.disposeBindings?.());
			view.elements.forEach(element => element?.destroyLifecycle?.());
		}
	}
	/**
	 * Two empty text nodes bound each place a list renders into, so later rows
	 * land inside the list's own range whatever stands before or after it.
	 */
	#createAnchor(parent) {
		const node = document.createTextNode('');
		node.jetzAnchor = true;
		if (_hydration) _hydration.insert(parent.o, node);
		else parent.o.append(node);
		return node;
	}
	/** The bounds of one rendering, or null when the parent no longer holds them. */
	#anchorsOf(index) {
		const anchors = this.#anchors[index];
		const host = this.parentElement[index]?.o;
		return anchors && anchors.start.parentNode === host && anchors.end.parentNode === host ? anchors : null;
	}
	/** @internal Every node of one rendering, bounds included. */
	nodesAt(index) {
		const anchors = this.#anchorsOf(index);
		const nodes = [];
		if (!anchors) return nodes;
		for (let node = anchors.start; node; node = node.nextSibling) {
			nodes.push(node);
			if (node === anchors.end) break;
		}
		return nodes;
	}
	/** Attaches a freshly created view to its parent element. */
	#appendView(parent, view, before = null) {
		if (view instanceof ListViewGroup) {
			view.elements.forEach((element, position) => {
				if (element instanceof JetzElement) parent.addPreviousElement(element, view.elements, position);
				parent.attachRendered(element, before);
			});
			return;
		}
		parent.attachRendered(view, before);
	}
	/** True when two items resolve to the same key. */
	#keysCollide(keys) {
		const seen = new Set();
		for (let i = 0; i < keys.length; i++) {
			if (seen.has(keys[i])) return true;
			seen.add(keys[i]);
		}
		return false;
	}
	/**
	 * Drops out of keyed reconciliation for good. The key map is strictly
	 * 1:1 key -> view, so duplicate keys used to overwrite each other and the
	 * reconciliation then dropped rows from the DOM (silent data loss). The
	 * classic path re-renders every row and never loses one.
	 */
	#disableKeyed() {
		this._useKeyedReconciliation = false;
		if (!this.#keyWarningIssued) {
			this.#keyWarningIssued = true;
			console.warn('Jetz: loop() keys must be unique - duplicate keys detected; this list falls back to full re-render so no row is lost.');
		}
	}
	/**
	 * Finds the rows at both ends of the list that are already where they belong,
	 * judged against the live DOM, so a small change in a large list only plans
	 * the span that actually differs. Only single-element views are skipped.
	 */
	#unchangedEnds(parent, keyMap, newKeys, anchors) {
		const values = this.values;
		const nodeAt = (j, expected) => {
			const entry = keyMap.get(newKeys[j]);
			return entry !== undefined && entry.item === values[j]
				&& entry.view instanceof JetzElement && entry.view.o === expected
				? entry.view : null;
		};
		let start = 0;
		let end = newKeys.length;
		const head = [];
		const tail = [];
		let cursor = anchors ? anchors.start.nextSibling : parent.o.firstChild;
		let view;
		while (start < end && cursor && (view = nodeAt(start, cursor))) {
			head.push(view);
			cursor = cursor.nextSibling;
			start++;
		}
		const first = cursor;
		let after = anchors?.end ?? null;
		cursor = anchors ? anchors.end.previousSibling : parent.o.lastChild;
		while (end > start && cursor && (view = nodeAt(end - 1, cursor))) {
			tail.push(view);
			after = cursor;
			cursor = cursor.previousSibling;
			end--;
		}
		return { start, end, head, tail, first, after };
	}
	/**
	 * Resolves every item of a keyed refresh to the view that must represent it,
	 * in list order, and marks the rows that can stay where they are: the longest
	 * increasing run of previous DOM positions. Returns null when the sequence
	 * cannot be trusted — duplicate keys, or a reused view whose node is not in
	 * this parent — and the caller then falls back to the position-by-position
	 * walk, so those cases keep their previous behaviour.
	 */
	#planOrder(parent, keyMap, newKeys, { start, end, first, after }) {
		const plan = [];
		const reused = [];
		// keys are already known to be unique (checked by renderView)
		for (let j = start; j < end; j++) {
			const key = newKeys[j];
			const item = this.values[j];
			let entry = keyMap.get(key);
			let retained = false;
			if (entry && entry.item !== item) {
				this.#removeView(entry.view);
				keyMap.delete(key);
				entry = undefined;
			}
			if (!entry) {
				entry = { item, view: this.createItemView(parent, item, j) };
				keyMap.set(key, entry);
			} else {
				entry.item = item;
				retained = true;
			}
			const nodes = this.#viewNodes(entry.view);
			if (nodes.length === 0) return null;
			plan.push({ view: entry.view, nodes, retained });
			if (retained) reused.push(plan.length - 1);
		}

		// Previous positions come from the DOM, not from keyMap insertion order:
		// a mid-list insert leaves the map ordered by creation, not by placement.
		const positionOf = new Map();
		let position = 0;
		for (let node = first; node && node !== after; node = node.nextSibling) {
			positionOf.set(node, position++);
		}
		const positions = [];
		for (const index of reused) {
			const at = positionOf.get(plan[index].nodes[0]);
			if (at === undefined) return null;
			positions.push(at);
		}
		const kept = longestIncreasingRun(positions);
		reused.forEach((index, position) => {
			if (kept.has(position)) plan[index].keep = true;
		});
		return plan;
	}
	/**
	 * Places a plan into its parent, walking from the last row to the first so
	 * each placement only needs the node that follows it. Rows marked `keep` are
	 * already correct relative to one another and are never touched.
	 */
	#relocate(parent, plan, after = null) {
		let anchor = after;
		for (let j = plan.length - 1; j >= 0; j--) {
			const { nodes, keep } = plan[j];
			if (!keep) {
				const last = nodes[nodes.length - 1];
				// a single row already sitting where it belongs costs no mutation
				const ready = nodes.length === 1 && last.parentNode === parent.o && last.nextSibling === anchor;
				if (!ready) {
					for (let d = 0; d < nodes.length; d++) {
						if (anchor) parent.o.insertBefore(nodes[d], anchor);
						else parent.o.appendChild(nodes[d]);
					}
				}
			}
			anchor = nodes[0];
		}
	}
	push(...items) {
		for (let _i = 0; _i < items.length; _i++) {
			let item = items[_i];

			if (this.uniqueValue)
				item = this.#fixValue(item);
			if (this.isRemember)
				item = this.#prepareRememberedItem(item);
			super.push(item);
			this.values.push(item);
			this.parentElement.map((parent, i) => {
				this.newView(i, this.views[i], item, this.values.length - 1);
				// Keep keyed bookkeeping in sync: `newView` appends the node
				// directly, so without registering the key here a later keyed
				// refresh (set/insertAt/...) cannot find this item and would
				// create a duplicate view for it.
				if (this._useKeyedReconciliation && this._keyFn) {
					const keyMap = this._keyMaps[i];
					const currentView = this.views[i]?.[this.views[i].length - 1];
					if (keyMap && currentView) {
						const key = this._keyFn(item);
						if (keyMap.has(key)) {
							// duplicate key pushed into an existing map: the old
							// entry would be overwritten and its row dropped on the
							// next keyed refresh
							this.#disableKeyed();
						} else {
							keyMap.set(key, { item, view: currentView });
						}
					}
				}
				return parent;
			});
			// remember effect
			if (this.isRemember) {
				this.#persistRemembered();
			}
		}
		if (!this.#bump()) Jetz.triggerByState();
	}
	renderView(refresh = false) {
		// Keyed reconciliation path
		if (this._useKeyedReconciliation && this._keyFn && refresh) {
			const newKeys = this.values.map(item => this._keyFn(item));
			const newKeySet = new Set(newKeys);
			if (newKeySet.size !== newKeys.length) {
				// duplicate keys cannot live in the 1:1 key map; degrade to the
				// classic full refresh instead of dropping rows
				this.#disableKeyed();
				this.renderView(true);
				return;
			}
			this._keyMaps.forEach((keyMap, parentIdx) => {
				const parent = this.parentElement[parentIdx];
				if (!parent || !parent.o) return;
				// 1. Detect how many old keys survive into the new set
				let retainedCount = 0;
				for (const [key] of keyMap) {
					if (newKeySet.has(key)) retainedCount++;
				}

				// 2. Full-swap fast path: every old key is gone, every new key is
				//    fresh. Release the old views, render the new ones into a
				//    DocumentFragment, then change the DOM once — disposal runs while
				//    the old nodes are still connected, and the detach is batched with
				//    the insert instead of one removal per row.
				if (retainedCount === 0) {
					const stale = [];
					for (const [, entry] of keyMap) {
						this.#releaseView(entry.view);
						stale.push(...this.#viewNodes(entry.view));
					}
					keyMap.clear();
					// Render all new items and collect DOM nodes
					const frag = document.createDocumentFragment();
					const newViews = [];
					for (let j = 0; j < newKeys.length; j++) {
						const item = this.values[j];
						const rendered = this.createItemView(parent, item, j);
						keyMap.set(newKeys[j], { item, view: rendered });
						newViews.push(rendered);
						const domNodes = this.#viewNodes(rendered);
						for (let d = 0; d < domNodes.length; d++) frag.appendChild(domNodes[d]);
					}
					// replaceChildren() also drops anything else in the parent, so it is
					// only allowed when this list owns the whole body; otherwise the old
					// nodes are detached individually and the rest of the host survives.
					const anchors = this.#anchorsOf(parentIdx);
					const bounds = anchors ? 2 : 0;
					const inPlace = stale.every(node => node?.parentNode === parent.o);
					if (inPlace && parent.o.childNodes.length === stale.length + bounds) {
						if (anchors) parent.o.replaceChildren(anchors.start, frag, anchors.end);
						else parent.o.replaceChildren(frag);
					} else {
						stale.forEach(node => node?.remove?.());
						parent.o.insertBefore(frag, anchors?.end ?? null);
					}
					this.views[parentIdx] = newViews;
					return;
				}

				// 3. Incremental path: some keys survive, reconcile individually
				// Remove items no longer in the list
				for (const [key, entry] of keyMap) {
					if (!newKeySet.has(key)) {
						this.#removeView(entry.view);
						keyMap.delete(key);
					}
				}
				// Minimal moves: keep the longest run of rows that is already in the
				// right relative order and relocate only the rest.
				const anchors = this.#anchorsOf(parentIdx);
				const span = this.#unchangedEnds(parent, keyMap, newKeys, anchors);
				const plan = this.#planOrder(parent, keyMap, newKeys, span);
				if (plan) {
					this.#relocate(parent, plan, span.after);
					const views = span.head;
					for (let j = 0; j < plan.length; j++) views.push(plan[j].view);
					for (let j = span.tail.length - 1; j >= 0; j--) views.push(span.tail[j]);
					this.views[parentIdx] = views;
					return;
				}
				// Add/reorder items
				let prevNode = null;
				for (let j = 0; j < newKeys.length; j++) {
					const key = newKeys[j];
					let entry = keyMap.get(key);
					if (entry && entry.item !== this.values[j]) {
						this.#removeView(entry.view);
						keyMap.delete(key);
						entry = undefined;
					}
					if (!entry) {
						// New item: create view
						const rendered = this.createItemView(parent, this.values[j], j);
						entry = { item: this.values[j], view: rendered };
						keyMap.set(key, entry);
						// Insert at correct position
						const domNodes = this.#viewNodes(rendered);
						if (prevNode) {
							prevNode.after(...domNodes);
						} else if (anchors) {
							anchors.start.after(...domNodes);
						} else {
							parent.o.prepend(...domNodes);
						}
					} else {
						// Existing item: reorder if needed
						entry.item = this.values[j];
						const domNodes = this.#viewNodes(entry.view);
						const domNode = domNodes[0];
						if (prevNode) {
							if (domNode?.previousSibling !== prevNode) {
								prevNode.after(...domNodes);
							}
						} else {
							if ((anchors ? anchors.start.nextSibling : parent.o.firstChild) !== domNode) {
								if (anchors) anchors.start.after(...domNodes);
								else parent.o.prepend(...domNodes);
							}
						}
					}
					const entryNodes = this.#viewNodes(entry.view);
					prevNode = entryNodes[entryNodes.length - 1] ?? prevNode;
				}
				// Rebuild views array from keyMap order
				this.views[parentIdx] = newKeys.map(k => keyMap.get(k).view);
			});
			return;
		}
		// Classic (non-keyed) path
		if (refresh) {
			this.views = this.views.map(view => {
				// if its HTML element
				view.map(v => {
					this.#removeView(v);
					return [];
				})
				return [];
			})
		}
		this.views.map((view, i) => {
			this.values.forEach((_item, j) => {
				this.newView(i, view, _item, j)
			})
			return view;
		});
	}
	newView(index, view, content, _index) {
		var renderedItem = this.createItemView(this.parentElement[index], content, _index);
		view.push(renderedItem);
		this.#appendView(this.parentElement[index], renderedItem, this.#anchorsOf(index)?.end);
	}
	remove(item) {
		const index = this.values.indexOf(item);
		if (index !== -1) this.removeAt(index);
	}
	removeAt(index) {
		if (!Number.isInteger(index) || index < 0 || index >= this.values.length) return;
		const removedItem = this.values[index];
		this.values.splice(index, 1);
		this.views.forEach(view => {
			this.#removeView(view[index]);
			view.splice(index, 1);
		});
		this.#syncArray();
		if (this._useKeyedReconciliation && this._keyFn) {
			const removedKey = this._keyFn(removedItem);
			this._keyMaps.forEach(keyMap => keyMap?.delete(removedKey));
		}
		if (this.isRemember) this.#persistRemembered();
		if (!this.#bump()) Jetz.triggerByState();
	}
	// The native mutators would change only the array indices, leaving `values`,
	// the page and `size` behind, so each one goes through the list instead.
	pop() {
		return this.#takeAt(this.values.length - 1);
	}
	shift() {
		return this.#takeAt(0);
	}
	#takeAt(index) {
		const item = this.values[index];
		this.removeAt(index);
		return item;
	}
	unshift(...items) {
		if (items.length > 0) this.splice(0, 0, ...items);
		return this.values.length;
	}
	/** Same arguments and return value as `Array.prototype.splice`. */
	splice(...args) {
		if (args.length > 2) args = args.slice(0, 2).concat(args.slice(2).map(item => this.#prepareItem(item)));
		const values = this.values.slice();
		const removed = values.splice(...args);
		if (removed.length > 0 || args.length > 2) this.#commitValues(values);
		return removed;
	}
	reverse() {
		return this.#commitValues(this.values.slice().reverse());
	}
	fill(...args) {
		// not #prepareItem(): a sequence needs one wrapper per slot, which the commit makes
		if (this.isRemember && args.length > 0) args[0] = this.#prepareRememberedItem(args[0]);
		return this.#commitValues(this.values.slice().fill(...args));
	}
	copyWithin(...args) {
		return this.#commitValues(this.values.slice().copyWithin(...args));
	}
	#prepareItem(item) {
		if (this.uniqueValue) item = this.#fixValue(item);
		return this.isRemember ? this.#prepareRememberedItem(item) : item;
	}
	get(index) {
		if (typeof index == 'number') {
			return this.values[index];
		} else if (typeof index == 'string') {
			if (index == 'length') return this.length;
		} else {

		}
	}
	map(callback) {
		return this.values.map(callback);
	}
	transform(callback) {
		const mapped = this.values.map(callback);
		const values = this.isRemember
			? mapped.map(item => this.#prepareRememberedItem(item))
			: mapped;
		return this.#commitValues(values);
	}
	replaceAt(index, item) {
		if (!Number.isInteger(index) || index < 0 || index >= this.values.length) return this;
		const value = this.isRemember ? this.#prepareRememberedItem(item) : item;
		const values = this.values.slice();
		values[index] = value;
		return this.#commitValues(values);
	}
	updateAt(index, updater) {
		if (!Number.isInteger(index) || index < 0 || index >= this.values.length) return this;
		return this.replaceAt(index, updater(this.values[index], index));
	}
	insertAt(index, ...items) {
		if (this.isRemember) items = items.map(item => this.#prepareRememberedItem(item));
		const values = this.values.slice();
		values.splice(index, 0, ...items);
		return this.#commitValues(values);
	}
	sort(compareFn) {
		return this.#commitValues(this.values.slice().sort(compareFn));
	}
	filter(searchCallback) {
		return this.values.filter(searchCallback);
	}
	indexOf(item) {
		return this.values.indexOf(item);
	}
	includes(item) {
		return this.values.includes(item);
	}
	first() {
		return this.values[0];
	}
	last() {
		return this.values[this.values.length - 1];
	}
	/** Item count; inside computed() and effect() a change to the list re-runs them. */
	get size() {
		// only a tracking reader needs the signal, so a plain list never allocates it
		if (_trackingEffect) this.version.value;
		return this.values.length;
	}
	assignParent(parent) {
		// new stack view
		this.views.push([]);
		this.parentElement.push([]);
		let lastIndex = this.parentElement.length - 1;
		this.parentElement[lastIndex] = parent;
		// a parent that is not rendered yet only collects nodes: nothing to bound
		const start = parent.o ? this.#createAnchor(parent) : null;
		if (this._useKeyedReconciliation && this._keyFn && this.#keysCollide(this.values.map(item => this._keyFn(item)))) {
			this.#disableKeyed();
		}
		// Initialize keyed map for this parent
		if (this._useKeyedReconciliation && this._keyFn) {
			const keyMap = new Map();
			this._keyMaps.push(keyMap);
			this.values.forEach((value, i) => {
				var renderedItem = this.createItemView(this.parentElement[lastIndex], value, i);
				this.#appendView(this.parentElement[lastIndex], renderedItem);
				this.views[this.views.length - 1].push(renderedItem);
				keyMap.set(this._keyFn(value), { item: value, view: renderedItem });
			});
		} else {
			this._keyMaps.push(null);
			this.values.forEach((value, i) => {
				var renderedItem = this.createItemView(this.parentElement[lastIndex], value, i);
				this.#appendView(this.parentElement[lastIndex], renderedItem);
				this.views[this.views.length - 1].push(renderedItem);
			});
		}
		this.#anchors[lastIndex] = start ? { start, end: this.#createAnchor(parent) } : null;
	}
	setViews(views) {
		this.views = views;
		if (views.length > 0)
			this.parentElement = views[0].parent;
	}
	/**
	 * Detaches the views this list rendered into `parent` at `parentIndex`.
	 * Used when a list lives inside an `ifElse()` branch: a branch swap must
	 * remove exactly these nodes and release their scopes/bindings, otherwise
	 * the inactive branch stays in the DOM and reachable from the list.
	 */
	detachFrom(parent, parentIndex) {
		if (parent == null || !Array.isArray(this.parentElement)) return this;
		// resolve the entry defensively: the stored index can shift when an
		// earlier entry for the same list was already detached
		const index = (parentIndex != null && this.parentElement[parentIndex] === parent)
			? parentIndex
			: this.parentElement.indexOf(parent);
		if (index < 0 || !Array.isArray(this.views?.[index])) return this;
		const views = this.views[index];
		views.forEach(view => this.#removeView(view));
		this.#anchors[index]?.start.remove();
		this.#anchors[index]?.end.remove();
		this.#anchors.splice(index, 1);
		this.views.splice(index, 1);
		this.parentElement.splice(index, 1);
		this._keyMaps.splice(index, 1);
		return this;
	}
	toState() {
		return this.#commitValues(this.values.map(value => stateOf(value)));
	}
	#fixValue(value) {
		if (typeof value === 'string') {
			return new UniqueString(value);
		} else if (typeof value === 'number') {
			return new UniqueNumber(value);
		} else {
			return value;
		}
	}
	take(to) {
		return this.values.take(to)
	}
	find(searchCallback = value => true) {
		return this.values.filter(searchCallback);
	}
	*[Symbol.iterator]() {
		yield* this.values;
	}
}
export function listOf(...items) {
	return new ListState(false, ...items);
}

export function sequenceOf(...items) {
	let listState = new ListState(false, ...items);
	return listState.asUnique();
}
/**
 * Renders a collection. Supports two signatures:
 *
 *   loop(list, renderFn)           — classic (re-renders all on change)
 *   loop(list, keyFn, renderFn)    — keyed reconciliation (updates only changed items)
 *
 * The keyed form is important for large lists: when one item out of 1000 changes,
 * only that single item is updated instead of re-rendering all 1000.
 *
 * @example
 * // Classic
 * loop(users, user => div(user.name))
 *
 * // Keyed
 * loop(users, user => user.id, user => UserCard(user))
 */
export function loop(collections, keyOrRender, render) {
	// Detect keyed form: loop(list, keyFn, renderFn)
	if (typeof render === 'function' && typeof keyOrRender === 'function') {
		if (collections instanceof ListState) {
			collections._keyFn = keyOrRender;
			collections.renderCallback = render;
			collections._useKeyedReconciliation = true;
		} else {
			// static array: keyed doesn't help, just render
			let rendered = [];
			for (let index = 0; index < collections.length; index++) {
				rendered.push(render(collections[index], index));
			}
			return rendered;
		}
		return collections;
	}
	// Classic form: loop(list, renderFn)
	const renderFn = keyOrRender ?? ((item, index) => item);
	if (collections instanceof ListState) {
		collections.renderCallback = renderFn;
	} else {
		let rendered = [];
		for (let index = 0; index < collections.length; index++) {
			const item = collections[index];
			rendered.push(renderFn(item, index));
		}
		return rendered;
	}
	return collections;
}
export function createList(length, callbackItem = (index) => { return index; }) {
	var dataList = [];
	for (let index = 0; index < length; index++) {
		dataList.push(callbackItem(index));
	}
	return dataList;
}
function rememberOf(keyOrValue, value) {
	const hasKey = arguments.length > 1;
	const key = hasKey ? keyOrValue : undefined;
	const initialValue = hasKey ? value : keyOrValue;
	if (hasKey && typeof key !== 'string') {
		throw new TypeError('rememberOf key must be a string');
	}
	const remember = (rememberKey, rememberValue) => rememberKey === undefined
		? rememberOf(rememberValue)
		: rememberOf(rememberKey, rememberValue);
	let instance = null;
	if (typeof initialValue === 'object' && initialValue !== null && !(initialValue instanceof Array) && !(initialValue instanceof JetzElement)) {
		for (const prop in initialValue) {
			if (Object.hasOwnProperty.call(initialValue, prop)) {
				const propValue = initialValue[prop];
				initialValue[prop] = remember(key === undefined ? undefined : `${key}.${prop}`, propValue);
			}
		}
		instance = initialValue;
	} else if (initialValue instanceof Array) {
		instance = ListState.fromArray(initialValue).asRemember(key);
	} else {
		const optDefaultProxy = {
			get(obj, prop) {
				return obj.getValue();
			},
			set(obj, value) {
				obj.setState(value);
				return true;
			}
		};
		let objState = new RememberState(initialValue, optDefaultProxy, key);
		// custom function string
		instance = objState;
	}
	return instance;
}
let PageSession = {
	setItem(key, value) {
		if (isServer) return;
		try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
	},
	getItem(key, def = null) {
		if (isServer) return def;
		try {
			const raw = sessionStorage.getItem(key);
			return raw == null ? def : JSON.parse(raw);
		} catch (e) {
			return def;
		}
	}
}
function stateOf(value, handler = { get(value) { return value } }) {
	let instance = null;
	// `typeof null === "object"`, so an explicit null check has to come first.
	// Without it `stateOf(null)` fell into the object branch and threw on
	// `value.toObject = …`, which broke conditional classes like
	// css(() => ready ? 'is-ready' : null).
	if (value !== null && typeof value === 'object' && !(value instanceof JetzElement)) {
		for (const prop in value) {
			// `__proto__` as an own key (e.g. from JSON.parse of stored data) would
			// re-parent the object onto a State when assigned back; drop it instead
			if (prop === '__proto__') { delete value[prop]; continue; }
			if (Object.hasOwnProperty.call(value, prop)) {
				const propValue = value[prop];
				value[prop] = stateOf(propValue);
			}
		}
		value.toObject = function () {
			let _obj = {};
			for (const key in value) {
				if (Object.hasOwnProperty.call(value, key)) {
					const element = value[key];
					_obj[key] = element.value;
				}
			}
			delete _obj['toObject'];
			return _obj;
		}
		instance = value;
	} else {
		const optDefaultProxy = {
			get(obj) {
				// custom read hook: handler.get receives the raw value and may
				// map it (identity by default). It used to receive the State
				// itself and its return value was discarded by State.get value,
				// so a custom handler never had any effect.
				const outValue = handler.get(obj.getValue());
				return outValue === undefined ? obj.getValue() : outValue;
			},
			set(obj, value) {
				// custom write hook: handler.set receives the new value and may
				// return a replacement to store (undefined keeps it as-is)
				const next = typeof handler.set === 'function' ? handler.set(value) : undefined;
				obj.setState(next === undefined ? value : next);
				return true;
			}
		};
		let objState = new State(value, optDefaultProxy);
		// custom function string
		instance = objState;
	}
	return instance;
}
/**
 * Lazy signal: initializer runs only on first `.value` read.
 * Like SolidJS's `lazy()` — defers expensive computation until actually needed.
 * Subsequent reads return the cached value without re-running the initializer.
 */
function lazy(initializer) {
	let initialized = false;
	let value;
	const state = new State(undefined, {
		get() {
			if (!initialized) {
				initialized = true;
				value = initializer();
			}
			return value;
		},
		set(obj, next) {
			initialized = true;
			value = next;
			obj.setState(next);
			return true;
		}
	});
	// Override getValue to return the lazy value
	const originalGetValue = state.getValue.bind(state);
	state.getValue = () => {
		if (!initialized) {
			initialized = true;
			value = initializer();
		}
		return value;
	};
	// Override setState to track initialization
	const originalSetState = state.setState.bind(state);
	state.setState = (next) => {
		initialized = true;
		value = next;
		originalSetState(next);
	};
	return state;
}

/**
 * Shallow row state: Proxy-based lazy getters at row granularity.
 *
 * Data stays a plain object in a WeakMap; every property read goes through ONE
 * shared version State (no per-cell State/computed). `rawOf()` reads the plain
 * object directly (untracked, for the filter/sort pipeline); tracked reads and
 * any write bump the single row version so only that row's cells re-render.
 */
/** Registry for shallow rows: untracked raw access without `in`-operator traps. */
const _shallowRows = new WeakSet();
const _shallowData = new WeakMap();
function shallowStateOf(value, handler = { get(value) { return value } }) {
	if (value === null || typeof value !== 'object' || value instanceof JetzElement || Array.isArray(value)) {
		return stateOf(value, handler);
	}
	const data = value;
	const version = new State(0);
	const bump = () => version.setState(version.peek() + 1);
	const proxy = new Proxy(data, {
		get(target, prop, receiver) {
			if (prop === '__sig') return version;
			if (prop === '__data') return target;
			if (prop === 'toObject') return () => ({ ...target });
			if (prop === 'touch') return bump;
			if (prop === 'set') return (patch) => {
				if (patch != null && typeof patch === 'object') {
					for (const key of Object.keys(patch)) {
						if (key !== '__proto__') target[key] = patch[key];
					}
				}
				bump();
			};
			if (prop === 'peek') return (key) => target[key];
			// Symbols / then / prototype: never subscribe, never wrap.
			if (typeof prop !== 'string') {
				const fallback = target[prop];
				if (typeof fallback === 'function') return fallback.bind(target);
				return fallback;
			}
			// Own data keys: tracked read on the single row version signal.
			if (Object.hasOwnProperty.call(target, prop)) {
				version.value;
				return target[prop];
			}
			const fallback = target[prop];
			if (typeof fallback === 'function') return fallback.bind(target);
			return fallback;
		},
		set(target, prop, next) {
			if (prop === '__proto__') return true;
			target[prop] = next;
			bump();
			return true;
		},
		has(target, prop) {
			return prop in target;
		}
	});
	_shallowRows.add(proxy);
	_shallowData.set(proxy, data);
	return proxy;
}
/** Alias tuned for table/grid records: `rowOf({...})` === `shallowStateOf({...})`. */
function rowOf(value) {
	return shallowStateOf(value);
}
/** Untracked access to a shallow row's plain data (for filter/sort pipelines). */
function rawOf(row) {
	if (row != null && (typeof row === 'object' || typeof row === 'function')) {
		try { if (_shallowRows.has(row)) return _shallowData.get(row) ?? row; } catch (e) { /* fall through */ }
	}
	return row;
}
/** Manually bump a shallow row's version (row-level refresh). No-op for other values. */
function touchRow(row) {
	try {
		if (row != null && typeof row.touch === 'function') row.touch();
	} catch (e) { /* ignore */ }
}
/**
 * Merges objects into a new object without mutating the inputs.
 * Conflicting values are collected into arrays; array values are concatenated.
 */
function mergeObject(obj1, ...obj2) {
	var newObj = {};
	// index -1 is obj1: walked in place, without building a filtered copy
	for (let s = -1; s < obj2.length; s++) {
		const obj = s < 0 ? obj1 : obj2[s];
		if (obj == null || typeof obj !== 'object') continue;
		for (const prop in obj) {
			if (Object.hasOwnProperty.call(obj, prop) && prop !== '__proto__') {
				const key = normalizeAttributeName(prop);
				const value = obj[prop];
				// check prop in newobj
				if (Object.hasOwnProperty.call(newObj, key)) {
					const value2 = newObj[key];
					// check datatype
					if (Array.isArray(value)) {
						newObj[key] = Array.isArray(value2) ? [...value, ...value2] : [...value, value2];
					} else if (Array.isArray(value2)) {
						newObj[key] = [...value2, value];
					} else {
						newObj[key] = [value2, value];
					}
				} else {
					newObj[key] = Array.isArray(value) ? [...value] : value;
				}
			}
		}
	}
	return newObj;
}
class Raw {
	#content;
	constructor(content) {
		this.#content = content;
	}
	get() {
		return this.#content;
	}
	set(content) {
		this.#content = content;
	}
	valueOf() {
		return this.#content;
	}
}
/** Takes a hidden branch out of the DOM, marking its place for hydration. */
function detachHidden(branch) {
	const node = branch.element.o;
	if (_hydratable && node?.parentNode) {
		branch.placeholder = document.createComment('off');
		node.before(branch.placeholder);
	}
	node?.remove();
}
/**
 * Showing a branch inserts it at the group's anchor, ahead of the placeholders
 * of the branches before it. Puts the group back in the order it was written.
 */
function orderBranches(branches) {
	const nodes = branches
		.map(branch => branch.element.o?.parentNode ? branch.element.o : branch.placeholder)
		.filter(node => node?.parentNode);
	if (nodes.length < 2) return;
	const parent = nodes[0].parentNode;
	const first = [...parent.childNodes].find(node => nodes.includes(node));
	const end = document.createComment('');
	parent.insertBefore(end, first);
	nodes.forEach(node => parent.insertBefore(node, end));
	end.remove();
}
class AttrSpecial {
	value;
	element;

	beforeNode; // anchor after the sibling preceding this element (positionElement 0)
	parentNode; // anchor at the start of the parent (positionElement 2)

	positionElement;

	_else;
	_elseIf = [];

	isDefined = false;

	constructor(element, value) {
		this.value = value;
		this.element = element;
	}

	initContainer() {
		if (!this.isDefined) {
			if (this.element.o.previousSibling) {
				// anchored after the sibling that precedes this element
				this.beforeNode = this.element.o.previousSibling;
				this.positionElement = 0;
			} else {
				// first child: anchor at the start of the parent. The sibling that
				// follows belongs to the same conditional group and can be detached,
				// so it must not be used as an anchor.
				this.parentNode = this.element.o.parentNode;
				this.positionElement = 2;
			}
			this.isDefined = true;
		}
	}
	addElseIf(elseIf) {
		this._elseIf.push(elseIf);
	}

	hide() {
		this.initContainer();
		// raw node detach, NOT element.remove(): a hidden `_if` branch is shown
		// again by re-inserting the same node, so its bindings must survive the
		// round trip (remove() is a real teardown since the audit fix)
		this.element.destroyLifecycle();
		detachHidden(this);
	}
	show() {
		this.placeholder?.remove();
		this.initContainer();
		if (this.positionElement == 0 && this.beforeNode) {
			this.beforeNode.after(this.element.o);
		} else if (this.positionElement == 2 && this.parentNode) {
			this.parentNode.prepend(this.element.o);
		}
	}
}
class If extends AttrSpecial {
	triggerResult;
	lastCondition;
	lastElseIfResults;
	constructor(element, value) {
		super(element, value);
	}
	trigger() {
		const condition = this.value.call();
		this.triggerResult = condition;

		// the anchors of this element must exist before the _elseif / _else
		// branches copy them (initContainer only runs once and does not touch the DOM)
		this.initContainer();

		// every branch must be evaluated on every trigger, otherwise an _elseif /
		// _else would keep the previous result while this condition stays the same
		const elseIfResults = this._elseIf.map(__elseIf => {
			__elseIf.setParentIf(this);
			__elseIf.initContainer();
			__elseIf.trigger();
			return __elseIf.triggerResult;
		});
		const matchedElseIf = elseIfResults.findIndex(result => result);

		// nothing changed - keep the DOM untouched
		const unchanged = this.lastCondition === condition
			&& this.lastElseIfResults != null
			&& this.lastElseIfResults.length === elseIfResults.length
			&& this.lastElseIfResults.every((result, index) => result === elseIfResults[index]);
		if (unchanged) return;

		if (condition) {
			this.show();
		} else {
			this.hide();
		}
		this._elseIf.forEach((__elseIf, index) => {
			if (!condition && index === matchedElseIf) {
				__elseIf.show();
			} else {
				__elseIf.hide();
			}
		});
		if (this._else) {
			this._else.setParentIf(this);
			this._else.initContainer();
			if (!condition && matchedElseIf === -1) {
				this._else.show();
			} else {
				this._else.hide();
			}
		}
		if (_hydratable) orderBranches([this, ...this._elseIf, ...(this._else ? [this._else] : [])]);
		this.lastCondition = condition;
		this.lastElseIfResults = elseIfResults;
	}
}
class ElseIf extends AttrSpecial {
	parentIfCondition;
	positionElement;
	constructor(element, value) {
		super(element, value);
	}
	setParentIf(parentIf) {
		this.beforeNode = parentIf.beforeNode;
		this.parentNode = parentIf.parentNode;
		this.positionElement = parentIf.positionElement;
	}
	initContainer() {
	}
	trigger() {
		return this.triggerResult = this.value();
	}
}

class Else {
	element;
	currentIf;

	parentIfCondition;
	positionElement;

	initContainer() {
		if (this.parentIfCondition.positionElement == 0) {
			this.beforeNode = this.parentIfCondition.beforeNode;
		} else {
			this.parentNode = this.parentIfCondition.parentNode;
		}
		this.positionElement = this.parentIfCondition.positionElement;
	}
	setParentIf(parentIf) {
		this.parentIfCondition = parentIf;
	}

	constructor(element, currentIf) {
		this.element = element;
		this.currentIf = currentIf;
	}

	hide() {
		// raw node detach, NOT element.remove() — see AttrSpecial.hide()
		this.element.destroyLifecycle();
		detachHidden(this);
	}
	show() {
		this.placeholder?.remove();
		if (this.positionElement == 0 && this.beforeNode) {
			this.beforeNode.after(this.element.getElement());
		} else if (this.positionElement == 2 && this.parentNode) {
			this.parentNode.prepend(this.element.getElement());
		}
	}
}

/**
 * Reactive inline conditional child produced by `ifElse()`.
 * The matching branch is rendered in place (anchored by a comment marker) and
 * swapped whenever the condition changes - i.e. on every state update.
 */
class IfElse {
	targetParent;
	marker = null;
	currentNodes = [];
	currentViews = [];
	currentStates = [];
	currentLists = [];
	currentListeners = [];
	currentScope = null;
	lastCondition;
	rendered = false;

	constructor(condition, trueCallback, falseCallback = null) {
		this.condition = condition;
		this.trueCallback = trueCallback;
		this.falseCallback = falseCallback;
	}

	attachParent(element) {
		this.targetParent = element;
	}

	#evaluateCondition() {
		const condition = this.condition;
		if (typeof condition === 'function') return condition.call();
		if (condition instanceof State) return condition.getValue();
		return condition;
	}

	#initMarker() {
		if (this.marker != null) return;
		this.marker = document.createComment(' jetz:ifElse ');
		if (_hydration) _hydration.insert(this.targetParent.o, this.marker);
		else this.targetParent.o.append(this.marker);
	}

	/** Normalizes a branch result into a list of DOM nodes. */
	#resolveBranch(result) {
		if (result == null || result === false) return [];
		if (result instanceof ListState) {
			// list rendering is delegated to the parent element (stays reactive),
			// then the whole range is handed to the branch to be put in its place
			this.targetParent.append(result);
			// remember which parent entry this append created so the swap can
			// detach exactly these views again
			const index = result.parentElement.length - 1;
			this.currentLists.push({ list: result, parent: this.targetParent, index });
			return result.nodesAt(index);
		}
		if (Array.isArray(result)) {
			return result.map(item => this.#resolveBranch(item)).flat();
		}
		if (typeof result === 'function') {
			// renderComponent() wires a real LifecycleContext: hooks registered by
			// the branch's component (onCreate/onMount/onUpdate/onDestroy) used to
			// be silently ignored because the callback was invoked plainly here
			return this.#resolveBranch(renderComponent(result));
		}
		if (result instanceof Component) {
			return this.#resolveBranch(renderComponent(result));
		}
		if (result instanceof JetzElement) {
			result.render(this.targetParent);
			// tracked so a later branch swap can release the previous branch
			this.currentViews.push(result);
			return [result.getElement()];
		}
		if (result instanceof State || result.prototype instanceof State) {
			const node = result.generateMutable(this.targetParent);
			// the branch is inserted as a whole, so until then this node looks free
			// and the next use of the same state would take it away
			node.jetzHeld = true;
			// the state keeps this node alive; drop it on the next swap so a
			// detached branch is neither pinned nor updated after unmount
			this.currentStates.push({ state: result, node });
			return [node];
		}
		if (result instanceof StateListener) {
			// a listener renders no node but stays reachable from the parent's
			// conditional registry + global remount list; stop it on swap
			this.targetParent.append(result);
			this.currentListeners.push(result);
			return [];
		}
		if (result instanceof Raw) {
			const nodes = Array.from(toNodes(result.get()));
			return _hydration?.nodes(this.targetParent.o, nodes) ?? nodes;
		}
		warnStringifiedFunction(result);
		return [_hydration?.text(this.targetParent.o, String(result)) ?? document.createTextNode(result)];
	}

	/** Releases the branch currently on screen (its bindings and nodes). */
	disposeBindings() {
		this.#clearBranch();
		return this;
	}
	/**
	 * Detaches the active branch so nothing keeps it alive: nodes leave the
	 * DOM, element bindings unsubscribe, state containers drop their nodes,
	 * delegated lists detach their views, and the branch scope releases any
	 * computed()/effect() created while the branch rendered. After this the
	 * branch is immediately eligible for garbage collection.
	 */
	#clearBranch() {
		this.currentNodes.forEach(node => node.remove?.());
		this.currentNodes = [];
		this.currentViews.forEach(view => {
			view.disposeBindings?.();
			// a component rendered in this branch must get its onDestroy too
			view.destroyLifecycle?.();
		});
		this.currentViews = [];
		this.currentStates.forEach(({ state, node }) => {
			try { state.removeContainer?.(node); } catch (error) { /* ignore */ }
		});
		this.currentStates = [];
		this.currentLists.forEach(({ list, parent, index }) => {
			try { list.detachFrom?.(parent, index); } catch (error) { /* ignore */ }
		});
		this.currentLists = [];
		this.currentListeners.forEach(listener => {
			try { listener.stop?.(); } catch (error) { /* ignore */ }
		});
		this.currentListeners = [];
		if (this.currentScope) {
			try { this.currentScope.dispose(); } catch (error) { /* ignore */ }
			this.currentScope = null;
		}
	}
	trigger() {
		if (!this.targetParent || typeof this.targetParent.o === 'undefined') return;
		// the parent element may have been re-rendered since the last trigger
		// (a loop() item view renders once detached, then again on attach): a
		// marker left in the discarded node is orphaned, so re-anchor to the
		// live node. A merely unmounted marker (pre-mount tree) is still
		// contained by the parent and must be kept.
		if (this.marker != null && !this.marker.isConnected && !this.targetParent.o.contains(this.marker)) {
			this.#clearBranch();
			this.marker = null;
			this.rendered = false;
		}
		this.#initMarker();
		const condition = this.#evaluateCondition();
		if (this.rendered && this.lastCondition == condition) return;
		// each trigger renders a brand new branch, so the previous one is really
		// dropped here: detach nodes and release subscriptions/listeners before
		// re-rendering, otherwise the inactive branch stays reachable
		this.#clearBranch();
		const branch = condition ? this.trueCallback : this.falseCallback;
		// evaluate AND render the branch inside one scope: computed()/effect()
		// created while the callback runs (often as arguments of the branch's
		// root element) are owned by the branch and released with it on the
		// next swap - evaluating the callback outside would leave them wired
		const scoped = withReactiveScope(() => {
			const branchResult = (typeof branch === 'function') ? branch.call() : branch;
			return this.#resolveBranch(branchResult ?? null);
		});
		this.currentScope = scoped.scope;
		this.currentNodes = scoped.value;
		// hydrated nodes already follow the marker: moving them would drop focus
		let previous = this.marker;
		const inPlace = this.currentNodes.every(node => {
			const follows = previous.nextSibling === node;
			previous = node;
			return follows;
		});
		if (!inPlace) this.marker.after(...this.currentNodes);
		this.lastCondition = condition;
		this.rendered = true;
	}
}

/**
 * Reactive listener child created by `listen()`.
 * It renders nothing: the callback runs once when the parent element rendered and
 * again on every state change. The callback receives the parent element as `this`
 * and as the first argument, followed by the DOM node that precedes the listener.
 */
class StateListener {
	targetParent;
	targetPrev;
	listener;
	stopped = false;
	constructor(fn = () => { }) {
		this.listener = fn;
	}
	attachPrev(element) {
		this.targetPrev = element;
	}
	attachParent(element) {
		this.targetParent = element;
	}
	trigger() {
		if (this.stopped) return;
		this.listener.call(this.targetParent, this.targetParent, this.targetPrev);
	}
	/** Unregisters the listener from its parent element. */
	stop() {
		this.stopped = true;
		if (this.targetParent) {
			this.targetParent.collectionConditionalChild =
				this.targetParent.collectionConditionalChild.filter(item => item !== this);
		}
		return this;
	}
	/**
	 * Called when the parent element releases its bindings (branch swap,
	 * re-render, `loop()` row removal): detaches the listener so it neither
	 * fires nor keeps its closure reachable from the detached subtree.
	 */
	disposeBindings() {
		this.stop();
		return this;
	}
}

/**
 * Registers a reactive callback as a child of an element (nothing is rendered in its place).
 * @param {(parent: JetzElement, prev: Node|null) => void} fn - called when the parent rendered and on every state change
 * @returns {StateListener} the listener, call `.stop()` to unregister it
 * @example
 * div( 'Count : ', counter, listen(parent => parent.addClass(`count-${counter.value}`)) )
 */
function listen(fn) {
	return new StateListener(fn);
}
/**
 * Inline reactive conditional. Renders the branch matching `condition` and
 * re-evaluates it on every state change (same trigger cycle as `_if`).
 * @param {() => boolean} condition - called on render and on every state change
 * @param {() => any} trueCallback - content rendered when the condition is truthy
 * @param {() => any} [falseCallback] - content rendered when the condition is falsy
 * @returns {IfElse} an appendable child, use it inside an element
 * @example
 * div( ifElse(() => isShow.value, () => div('Im true'), () => 'Im false') )
 */
export function ifElse(condition, trueCallback, falseCallback = null) {
	return new IfElse(condition, trueCallback, falseCallback);
}
const _if = boolCallback => ({ if: boolCallback })
const _elseif = boolCallback => ({ elseif: boolCallback })
const _else = { else: null };
const html = content => new Raw(content);
const _show = _if;

/**
 * Creates a derived/computed state that automatically tracks its dependencies.
 * The compute function is executed immediately, and any `state.value` reads
 * inside it are recorded. Whenever a dependency changes, the computed value
 * is recalculated and all bound DOM containers are updated.
 *
 * @param {() => any} computeFn - pure function that derives a value from one or more states
 * @returns {State} a read-only reactive state
 *
 * @example
 * const firstName = stateOf('Deva');
 * const lastName = stateOf('Arofi');
 * const fullName = computed(() => `${firstName.value} ${lastName.value}`);
 * // use it like any state:
 * span(fullName)  // auto-updates when firstName or lastName changes
 */
function computed(computeFn) {
	let _computing = false;
	let _deps = new Set();
	// `_deps` is the only registry of dependencies: it holds the State instances
	// themselves, so teardown can call `unsubscribe` directly on each one. Keeping
	// a parallel `_unsubs` array of per-dependency closures doubled the allocation
	// (and the GC pressure) of every recompute for no extra reach.
	function scheduleTrack() {
		if (_isFlushingBatch) _pendingBatchComputations.add(track);
		else track();
	}

	// runs computeFn while collecting the states it reads
	function collect() {
		_computing = true;
		_deps.forEach(dep => dep.unsubscribe(scheduleTrack));
		_deps.clear();

		const prevTracking = _trackingEffect;
		_trackingEffect = _deps;
		try {
			return computeFn();
		} finally {
			_trackingEffect = prevTracking;
			_computing = false;
			// keep the dependencies read before a throw: a failed recompute must
			// not leave the computed permanently detached from its sources
			_deps.forEach(dep => dep.subscribe(scheduleTrack));
		}
	}

	let derivedState = null;
	function track() {
		// Prevent circular recomputation
		if (_computing) return;
		const result = collect();
		// An unchanged primitive has nothing to repaint or announce. Objects and
		// functions always notify: they may have been mutated in place.
		const unchanged = (result === null || (typeof result !== 'object' && typeof result !== 'function'))
			&& Object.is(result, derivedState.peek());
		if (!unchanged) derivedState.value = result;
		return result;
	}

let initialValue;
try {
	initialValue = collect();
} catch (error) {
	_deps.forEach(dep => dep.unsubscribe(scheduleTrack));
	_deps.clear();
	throw error;
}
// a State wrapper, so the result always has a .value getter
derivedState = new State(initialValue, _computedStateHandler);

	// Scope teardown: drop every dependency subscription this computed holds.
	// Registered whenever the computed is created inside a managed render - a
	// `loop()` item, an `ifElse()` branch, a component - so that render's owner
	// releases it. Created outside any managed render it keeps living until its
	// source goes away, which is what makes it readable on demand.
	registerDisposable(() => {
		_deps.forEach(dep => dep.unsubscribe(scheduleTrack));
		_deps.clear();
	});

	return derivedState;
}

/**
 * Runs a side-effect function that automatically tracks its state dependencies.
 * The effect re-runs whenever any accessed state changes.
 * Returns a dispose function to stop the effect and clean up subscriptions.
 *
 * @param {() => void} effectFn - function containing side-effects
 * @returns {() => void} dispose function
 *
 * @example
 * const counter = stateOf(0);
 * const dispose = effect(() => {
 *   document.title = `Count: ${counter.value}`;
 * });
 * // later: dispose() to stop the effect
 */
function effect(effectFn) {
	let _deps = new Set();
	let _running = false;
	let _disposed = false;
	let _cleanup = null;
	function scheduleRun() {
		if (_isFlushingBatch) _pendingBatchEffects.add(run);
		else run();
	}

	function run() {
		if (_disposed || _running) return;
		_running = true;

		// Unsubscribe from the previous dependency set (`_deps` holds the State
		// instances, so no per-dependency teardown closures are needed).
		_deps.forEach(dep => dep.unsubscribe(scheduleRun));
		_deps.clear();

		// cleanup returned by the previous run goes first (React/Vue/Solid style)
		runCleanup();

		// Collect dependencies by tracking State.value reads
		const prevTracking = _trackingEffect;
		_trackingEffect = _deps;
		try {
			const result = effectFn();
			if (typeof result === 'function') _cleanup = result;
		} finally {
			_trackingEffect = prevTracking;
			_running = false;
			// Subscribe even when the run threw: the dependencies read before the
			// error are real, and dropping them left the effect dead for good.
			_deps.forEach(dep => dep.subscribe(scheduleRun));
		}
	}
	function runCleanup() {
		const cleanup = _cleanup;
		_cleanup = null;
		if (cleanup) {
			try { cleanup(); } catch (error) { Jetz.reportError(error, { source: 'effect cleanup' }); }
		}
	}

	// Run immediately to collect initial dependencies and execute effect
	run();

	// Return dispose function
	function dispose() {
		if (_disposed) return;
		_disposed = true;
		_deps.forEach(dep => dep.unsubscribe(scheduleRun));
		_deps.clear();
		runCleanup();
	}
	// scope teardown for effects created inside a `loop()` item
	registerDisposable(dispose);
	return dispose;
}

/**
 * Reads states inside `fn` without registering them as dependencies of the
 * surrounding `computed()` / `effect()` (Solid's `untrack`, Vue's `toRaw` read).
 *
 * @example
 * effect(() => log(count.value, untrack(() => label.value))); // re-runs on count only
 */
function untrack(fn) {
	const prevTracking = _trackingEffect;
	_trackingEffect = null;
	try {
		return fn();
	} finally {
		_trackingEffect = prevTracking;
	}
}

/**
 * Explicit watcher (Vue's `watch`): runs `callback(newValue, oldValue, onCleanup)`
 * when `source` changes. `source` is a State or a getter reading states (or an
 * array of those). Only `source` is tracked - state read inside `callback` is
 * not. Returns a stop function and, like `effect()`, is released automatically
 * when created inside a component, `loop()` item or `ifElse()` branch.
 *
 * @param {State|Function|Array<State|Function>} source
 * @param {(value: any, oldValue: any, onCleanup: (fn: () => void) => void) => void} callback
 * @param {{ immediate?: boolean, once?: boolean }} [options]
 * @returns {() => void} stop function
 */
function watch(source, callback, options = {}) {
	if (typeof callback !== 'function') throw new TypeError('Jetz watch(source, callback): callback must be a function');
	const read = item => (typeof item === 'function' && !(item instanceof State) ? item() : isBindableState(item) ? item.value : item);
	const getter = Array.isArray(source) ? () => source.map(read) : () => read(source);
	const { immediate = false, once = false } = options;
	let initialized = false;
	let oldValue;
	let cleanup = null;
	let stop = null;
	const onCleanup = fn => { cleanup = typeof fn === 'function' ? fn : null; };
	const changed = (next, prev) => Array.isArray(next) && Array.isArray(prev)
		? next.length !== prev.length || next.some((value, index) => !Object.is(value, prev[index]))
		: !Object.is(next, prev);
	const fire = (next, prev) => {
		if (cleanup) {
			const previousCleanup = cleanup;
			cleanup = null;
			try { previousCleanup(); } catch (error) { Jetz.reportError(error, { source: 'watch cleanup' }); }
		}
		untrack(() => callback(next, prev, onCleanup));
		if (once && stop) stop();
	};
	const disposeEffect = effect(() => {
		const next = getter();
		if (!initialized) {
			initialized = true;
			oldValue = next;
			if (immediate) fire(next, undefined);
			return;
		}
		// object states mutated in place still notify: compare only primitives/arrays
		if (typeof next === 'object' && next !== null && !Array.isArray(next) ? true : changed(next, oldValue)) {
			const prev = oldValue;
			oldValue = next;
			fire(next, prev);
		}
	});
	stop = () => {
		disposeEffect();
		if (cleanup) {
			const lastCleanup = cleanup;
			cleanup = null;
			try { lastCleanup(); } catch (error) { Jetz.reportError(error, { source: 'watch cleanup' }); }
		}
	};
	if (once && immediate && initialized) {
		// fired during setup: the stop requested by `once` ran before `stop` existed
		stop();
	}
	return stop;
}

export { Jetz, Dispatcher, Component, JetzElement, State, RememberState, Raw, createElement, rememberOf, stateOf, shallowStateOf, rowOf, rawOf, touchRow, computed, effect, batch, defer, lazy, _show, _else, _elseif, _if, html, listen, onCreate, onMount, onUpdate, onDestroy, watch, untrack };
