<div align="center">
  <img src="./public/img/logo/small.png" alt="Jetz Logo" width="140" />
  <h1>Jetz</h1>
  <p><strong>Composable JavaScript Framework for building reactive web interfaces with declarative JavaScript.</strong></p>

  <p>
    <a href="https://github.com/devarofi/jetz/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-ISC-blue.svg" alt="License: ISC" /></a>
    <a href="https://github.com/devarofi/jetz"><img src="https://img.shields.io/badge/version-1.7.0-emerald.svg" alt="Version 1.7.0" /></a>
    <a href="https://rspack.dev"><img src="https://img.shields.io/badge/bundled_with-Rspack-orange.svg" alt="Rspack" /></a>
  </p>

  <p>
    <a href="#quick-start">Quick Start</a> •
    <a href="#why-jetz">Why Jetz?</a> •
    <a href="#jetz-in-60-seconds">60 Seconds</a> •
    <a href="#core-concepts">Core Concepts</a> •
    <a href="#application-features">App Features</a> •
    <a href="#real-world-example-calculator">Calculator Example</a> •
    <a href="#api-quick-reference">API Reference</a>
  </p>
</div>

---

Build modern, reactive web interfaces using clean JavaScript composition — **without JSX, build-time compilation flags, or complex template languages**.

Inspired by the composable, declarative paradigm of Jetpack Compose, Jetz brings that elegance directly to web developers using native JavaScript functions and direct, lightweight DOM updates.

```javascript
import { Jetz, stateOf } from "@daevsoft/jetz";
import { button, div, p } from "@daevsoft/jetz/ui";

const count = stateOf(0);

const App = () => div(
  p("Count: ", count),
  button({ onclick() { count.value++; } }, "Increment")
);

Jetz.mount(App, "#app");
```

```bash
pnpm add @daevsoft/jetz
# or
npm install @daevsoft/jetz
```

---

## Table of Contents

- [Why Jetz?](#why-jetz)
- [Jetz in 60 Seconds](#jetz-in-60-seconds)
- [Feature Overview](#feature-overview)
- [Thinking in Jetz](#thinking-in-jetz)
- [Jetz vs Traditional DOM](#jetz-vs-traditional-dom)
- [Why No JSX or Templates?](#why-no-jsx-or-templates)
- [Jetz and Other Frameworks](#jetz-and-other-frameworks)
- [When Should I Use Jetz?](#when-should-i-use-jetz)
- [Quick Start](#quick-start)
  - [Installation](#1-installation)
  - [Minimal Setup with Rspack](#2-minimal-setup-tutorial-with-rspack)
- [Learning Path](#learning-path)
- [Core Concepts](#core-concepts)
  - [1. Elements & UI Composition](#1-elements--ui-composition)
  - [2. Components (Functions & Classes)](#2-components-functions--classes)
  - [3. Reactive State (`stateOf`, `rememberOf`)](#3-reactive-state-stateof-rememberof)
  - [4. Computed State (`computed`)](#4-computed-state-computed)
  - [5. Side-Effects (`effect`)](#5-side-effects-effect)
  - [6. Reactive Collections (`listOf`, `sequenceOf`)](#6-reactive-collections-listof-sequenceof)
  - [7. Keyed List Reconciliation (`loop`)](#7-keyed-list-reconciliation-loop)
  - [8. Conditional Rendering (`_if`, `_elseif`, `_else`, `ifElse`)](#8-conditional-rendering-_if-_elseif-_else-ifelse)
  - [9. Component Lifecycle](#9-component-lifecycle)
  - [10. Two-Way Data Binding (`bind`)](#10-two-way-data-binding-bind)
  - [11. Reactive Listeners (`listen`)](#11-reactive-listeners-listen)
  - [12. DOM Utilities & Helper Methods](#12-dom-utilities--helper-methods)
  - [13. Deferred Tasks (`defer`)](#13-deferred-tasks-defer)
  - [14. Explicit Watchers (`watch`, `untrack`)](#14-explicit-watchers-watch-untrack)
- [Scaling Large Data Sets](#scaling-large-data-sets)
  - [Shallow Row State (`shallowStateOf`, `rowOf`)](#shallow-row-state-shallowstateof-rowof)
  - [Untracked Pipeline Reads (`rawOf`)](#untracked-pipeline-reads-rawof)
  - [Automatic Cleanup Lifecycle](#automatic-cleanup-lifecycle)
  - [Manual Cleanup (`disposeBindings`)](#manual-cleanup-disposebindings)
- [From Small UI to Complete Application](#from-small-ui-to-complete-application)
- [Application Features](#application-features)
  - [Router & Link Navigation](#router--link-navigation)
  - [Route Middlewares](#route-middlewares)
  - [Session Storage (`JetzSession`, `sessionOf`)](#session-storage-jetzsession-sessionof)
  - [Dispatcher Pattern](#dispatcher-pattern)
  - [Script & Raw HTML Injection](#script--raw-html-injection)
  - [Prototype Extensions & Array Helpers](#prototype-extensions--array-helpers)
  - [Unsafe URL Blocking](#unsafe-url-blocking)
  - [Error Handling & Diagnostics](#error-handling--diagnostics)
  - [Server-Side Rendering & Hydration](#server-side-rendering--hydration)
- [Jetz DevTools](#jetz-devtools)
- [Real-World Example: Calculator](#real-world-example-calculator)
- [Architecture Overview](#architecture-overview)
- [API Quick Reference](#api-quick-reference)
- [Testing](#testing)
- [Development & Build](#development--build)
- [Publishing](#publishing)
- [License & Community](#license--community)

---

## Why Jetz?

Web interfaces frequently force developers to pick between two extremes:
1. **Low-level Imperative DOM APIs:** Manual `createElement`, verbose event listeners, and brittle DOM state synchronization.
2. **Heavyweight Toolchains:** Mandatory JSX compilers, virtual DOM diffing overhead, and specialized templating syntax.

**Jetz offers a third way:** declarative, composable JavaScript with reactive state management, without leaving standard JavaScript.

```text
Traditional DOM Code:
create element → configure element → query element → append element → manually mutate element

Jetz Paradigm:
describe UI → compose components → declare reactive state → DOM updates automatically
```

### Core Philosophy

* **UI = JavaScript Composition:** Build DOM trees with simple, readable function calls (`div`, `button`, `p`).
* **State = Reactive:** State values notify bound elements directly; no virtual-DOM diffing passes required.
* **Components = Composable:** Package UI into pure functions or reusable classes with full lifecycle hooks.
* **DOM = Direct and Lightweight:** Clean abstraction over native elements that preserves direct element access when needed.

---

## Jetz in 60 Seconds

The entire Jetz mental model comes down to four basic steps:

```javascript
import { Jetz, stateOf } from "@daevsoft/jetz";
import { button, div, h1 } from "@daevsoft/jetz/ui";

// 1. Create reactive state
const count = stateOf(0);

// 2. Compose your UI tree
const App = () => div(
  h1("Interactive Counter"),

  // 3. React to state: pass state directly or update it on event
  button({ onclick() {
    count.value++; // automatically triggers fine-grained DOM update
  } }, "Clicked ", count, " times")
);

// 4. Mount to your HTML document
Jetz.mount(App, "#app");
```

No build step required to parse custom syntax. That is valid, executable JavaScript out of the box.

---

## Feature Overview

| Feature | Built-in API | What It Solves |
|---|---|---|
| **Declarative UI** | `div`, `span`, `button`, `inputText`, ... | Compose HTML elements cleanly with nested function calls. |
| **Components** | Functions or `extends Component` | Reusable UI units with input parameters and private state. |
| **Reactive State** | `stateOf(value)` | Fine-grained single-value state with subscribers and watchers. |
| **Remembered State** | `rememberOf(key, value)` | State synchronized with `localStorage` across page reloads. |
| **Derived State** | `computed(fn)` | Auto-tracked computed values with zero manual dependency arrays. |
| **Reactive Classes** | `css(fn)` | Class attributes that re-evaluate whenever the state they read changes. |
| **Side-Effects** | `effect(fn)` | Auto-tracking effects with instant execution and disposal cleanup. |
| **Explicit Watchers** | `watch(source, fn)`, `untrack(fn)` | Change-driven callbacks with old/new values, and reads that stay out of the dependency graph. |
| **Reactive Lists** | `listOf()`, `sequenceOf()` | Observable arrays with chainable methods (`push`, `remove`, `sort`). |
| **Keyed Reconciliation** | `loop(list, keyFn, renderFn)` | Rows are matched by key, so only the rows that changed touch the DOM. |
| **Shallow Row State** | `shallowStateOf()`, `rowOf()` | Row-level reactivity for tables: one signal per record instead of one per cell. |
| **Lazy Signals** | `lazy(fn)` | Deferred initialization: initializer runs only on first `.value` read. |
| **Deferred Tasks** | `defer(taskFn, { loadingState })` | Run heavy mutations after the browser paints, with an optional loading indicator. |
| **Auto Cleanup Lifecycle** | `loop()`, components + `disposeBindings()` | Drops a row's or a component's subscriptions, computed values and listeners when its view leaves the DOM. |
| **Conditional UI** | `_if`, `_elseif`, `_else`, `ifElse` | Show, hide or swap content when state changes. |
| **Component Lifecycle** | `onCreate`, `onMount`, `onUpdate`, `onDestroy` | Deterministic setup and teardown for function and class components. |
| **Two-Way Binding** | `{ bind: state }` | Instant two-way synchronization between input elements and state. |
| **Dynamic Routing** | `Router`, `route`, `link`, `asLink` | Client-side SPA routing with browser history and parameters. |
| **Route Guards** | `Middleware`, `middleware` | Synchronous navigation guards with reason-based denials. |
| **Session State** | `JetzSession`, `sessionOf` | Key-value store saved in `sessionStorage`. |
| **Dispatcher** | `Dispatcher` | Flux-like action dispatching for clean architecture. |
| **DOM Utilities** | `find`, `findAll`, `.attr()`, `.addClass()`, ... | Fluent helper methods on mounted elements. |
| **Safe Navigation** | `Jetz.allowUnsafeUrls` | `javascript:` / `vbscript:` / `data:text/html` URLs are blocked in `href`, `src`, `action`, … |
| **Server Rendering** | `defineApp({ ssr: true })`, `renderToString`, `Jetz.hydrate` | Send HTML from the server or a build step, then take it over in the browser. |
| **Error Boundaries** | `errorBoundary(component, fallback)` | Show a fallback where a component fails to render, and keep the rest of the page. |
| **Error Reporting** | `Jetz.errorHandler`, `Jetz.reportError()` | One sink for errors raised by later updates and by error boundaries. |

---

## Thinking in Jetz

Adopting Jetz is a smooth shift from manual DOM plumbing to declarative composition:

```text
HTML markup                      ───►   JavaScript composition functions
Manual createElement / append    ───►   Nested function hierarchies
Manual DOM innerText updates     ───►   Reactive stateOf and computed values
Spaghetti event listeners        ───►   Inline declarative handler objects
Full list re-renders             ───►   Keyed loop reconciliation
Complex external build configs   ───►   Standard ES Modules and standard JS
```

---

## Jetz vs Traditional DOM

### Traditional Imperative DOM

```javascript
// Verbose, error-prone, manual synchronization
const container = document.createElement("div");
container.className = "card";

const counterText = document.createElement("p");
let count = 0;
counterText.textContent = `Count: ${count}`;

const btn = document.createElement("button");
btn.textContent = "Increment";
btn.addEventListener("click", () => {
  count++;
  counterText.textContent = `Count: ${count}`; // Manual sync required
});

container.appendChild(counterText);
container.appendChild(btn);
document.body.appendChild(container);
```

### With Jetz

```javascript
// Declarative, reactive, clean composition
import { Jetz, stateOf } from "@daevsoft/jetz";
import { div, p, button, css } from "@daevsoft/jetz/ui";

const count = stateOf(0);

const Card = div(css`card`,
  p("Count: ", count),
  button("Increment", {
    onclick: () => count.value++
  })
);

Jetz.mount(Card, document.body);
```

The difference: In Jetz, the relationship between state and UI is declared once. When state changes, only the exact bound text node or attribute updates.

---

## Why No JSX or Templates?

Many modern frameworks rely on JSX or custom template compilers (`.vue`, `.svelte`, `.html`). Jetz intentionally uses standard JavaScript functions:

* **Zero Build Overhead for Syntax:** You can run Jetz in modern browsers, prototyping tools, or standard ESM setups without requiring Babel, SWC, or TypeScript JSX transforms just to render an element.
* **Full Power of JavaScript:** Functions are just functions. Variables, loops, closures, conditionals, arrays, and standard language features work directly without templateDSL constraints.
* **Transparent DOM Mapping:** `div(...)` creates a `JetzElement` that wraps and produces real DOM elements directly. There are no hidden virtual DOM reconciliation layers getting between you and the browser.
* **Composable by Nature:** Passing elements, components, or UI fragments as parameters, returning them from helpers, or composing them dynamically is as natural as writing regular JavaScript functions.

---

## Jetz and Other Frameworks

A summary of how Jetz differs from frameworks you may already know. It compares how you write an app, not speed.

| | Jetz | React | Vue | Svelte | Solid |
|---|---|---|---|---|---|
| UI is written as | JavaScript function calls | JSX | Templates (or JSX) | `.svelte` markup | JSX |
| Compile step for the UI syntax | None | For JSX | Optional | Required | For JSX |
| How updates reach the DOM | Bound nodes are written directly | Virtual DOM diff | Reactive tracking + virtual DOM | Compiled direct updates | Fine-grained direct updates |
| Server rendering | Synchronous string + hydration | Yes, including streaming | Yes | Yes (SvelteKit) | Yes |
| Error boundaries | [`errorBoundary()`](#error-handling--diagnostics), render errors only | Yes | `onErrorCaptured` | `<svelte:boundary>` | `<ErrorBoundary>` |
| Ecosystem | Small, young | Very large | Large | Large | Medium |

Choose Jetz when plain JavaScript and a small footprint (core plus UI helpers are about 22 KB gzipped) matter more than ecosystem size.

---

## When Should I Use Jetz?

### Great Fit For:
* **Interactive Web Apps & SPAs:** Full routing, state, session, and lifecycle built into a lightweight package.
* **Dashboards & Internal Tools:** Rapid prototyping and clean UI creation without heavy build tooling.
* **Component-Driven Frontends:** Teams and developers who prefer the clarity of functional composition over JSX.
* **Performance-Sensitive Micro-UIs:** Situations where virtual-DOM runtime overhead and large bundle sizes are unwanted.

### When to Consider Alternatives:
* Projects where the engineering team is strictly mandated to use JSX/TSX syntax.
* Apps that rely on a large ecosystem of ready-made components and integrations.
* Apps that need streaming or asynchronous server rendering. Jetz has neither.
* Content-heavy static sites with zero interactivity (where plain static HTML/SSG is sufficient).

---

## Quick Start

### 1. Installation

Install Jetz and the Rspack bundler tools:

```bash
# Using pnpm
pnpm add @daevsoft/jetz
pnpm add -D @rspack/core @rspack/cli @rspack/dev-server

# Using npm
npm install @daevsoft/jetz
npm install -D @rspack/core @rspack/cli @rspack/dev-server
```

---

### 2. Minimal Setup Tutorial with Rspack

Here is a minimal, complete single-page application setup with Rspack and Jetz routing:

#### Directory Structure

```text
my-jetz-app/
├── index.html
├── index.js
├── rspack.config.js
├── package.json
└── src/
    ├── app.js
    └── home.js
```

#### A. Bundler Configuration (`rspack.config.js`)

```javascript
import { rspack } from "@rspack/core";

export default {
  entry: "./index.js",
  plugins: [
    new rspack.HtmlRspackPlugin({
      template: "./index.html",
    }),
  ],
  devServer: {
    hot: false,
  },
};
```

#### B. HTML Entry (`index.html`)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Jetz App</title>
</head>
<body>
  <div id="app"></div>
</body>
</html>
```

#### C. App Shell Component (`src/app.js`)

```javascript
import { Jetz } from "@daevsoft/jetz";
import { main } from "@daevsoft/jetz/ui";

export const App = () => {
    return main(
        Jetz.$route.browser()
    );
};
```

#### D. Home Page View (`src/home.js`)

```javascript
import { css, div } from "@daevsoft/jetz/ui";

export const Home = () => {
    return div(css`text-gray-500`, "Hello World");
};
```

#### E. Main Entry Point (`index.js`)

```javascript
import { Jetz } from "@daevsoft/jetz";
import { route, Router } from "@daevsoft/jetz/router";
import { Home } from "./src/home.js";
import { App } from "./src/app.js";

const router = new Router([
    route('/', Home)
]);

Jetz.use(router);

Jetz.mount(App, '#app');
```

#### F. Run the Development Server

Add this script to your `package.json`:

```json
{
  "type": "module",
  "scripts": {
    "dev": "rspack serve",
    "build": "rspack build"
  }
}
```

Then start the server:

```bash
npm run dev
# or
npx rspack serve
```

---

## Learning Path

Follow this structured guide to master Jetz step by step:

1. [Elements & UI Composition](#1-elements--ui-composition) — Learn how HTML tags map to functions
2. [Components](#2-components-functions--classes) — Functional and class-based components
3. [Reactive State](#3-reactive-state-stateof-rememberof) — State management with `stateOf` and `rememberOf`
4. [Computed State](#4-computed-state-computed) — Auto-tracked derived values with `computed`
5. [Side-Effects](#5-side-effects-effect) — Reactive watchers with `effect`
6. [Reactive Collections](#6-reactive-collections-listof-sequenceof) — Arrays with `listOf` and `sequenceOf`
7. [Keyed List Reconciliation](#7-keyed-list-reconciliation-loop) — Fast list rendering with `loop`
8. [Conditional Rendering](#8-conditional-rendering-_if-_elseif-_else-ifelse) — Declarative branch switching
9. [Component Lifecycle](#9-component-lifecycle) — `onCreate`, `onMount`, `onUpdate`, `onDestroy`
10. [Two-Way Binding](#10-two-way-data-binding-bind) — Synchronizing form inputs
11. [Reactive Listeners](#11-reactive-listeners-listen) — Dynamic styling & DOM reactions with `listen`
12. [DOM Utilities](#12-dom-utilities--helper-methods) — Fluent element manipulation helpers
13. [Scaling Large Data Sets](#scaling-large-data-sets) — Shallow rows and automatic cleanup for big tables
14. [Router & Middleware](#router--link-navigation) — Multi-page SPA navigation
15. [Session Storage](#session-storage-jetzsession-sessionof) — Tab-persistent state
16. [Explicit Watchers](#14-explicit-watchers-watch-untrack) — `watch` and `untrack` for change-driven callbacks

---

## Core Concepts

### 1. Elements & UI Composition

Every HTML5 element is exported as a composable JavaScript function from `jetz/ui`:

```javascript
import { div, h1, p, span, button, a, img, css } from "@daevsoft/jetz/ui";

const Banner = div(
  h1("Fast, Declarative UI"),
  p("Composable JavaScript functions represent elements:"),
  span("No templates. No JSX."),
  button("Get Started", {
    onclick: () => alert("Welcome!")
  })
);
```

#### Syntax Flexibility

Element functions accept arguments in any natural order:
* **Strings & Numbers:** Rendered as child text nodes.
* **Child Elements:** Appended directly into the parent.
* **Objects:** Configured as attributes, properties, or event handlers. Keys written `data_*` / `aria_*` render hyphenated, so `{ data_counter: n }` writes `data-counter`.
* **CSS Helpers:** Tagged template `css\`class-name\``, a reactive function `css(() => …)`, style objects, or a css block via `style\`…\``.
* **Reactive States:** Automatically bind their text content.

```javascript
div(
  css`card active`,              // classes
  { id: "hero", role: "banner" }, // attributes
  h2("Title"),                   // child element
  "Text content"                 // text node
)
```

Multiple `css()` calls on one element are merged, so reactive and static classes can be declared side by side. See [Reactive Classes](#reactive-classes).

#### Reactive Tag Templates

Every element factory doubles as a tagged template. Interpolated **functions** are evaluated as reactive text and re-render whenever a state they read changes:

```javascript
const stateOnline = stateOf(true);

div`Is Online : ${() => stateOnline.value ? "Yes" : "No"}`;
span`Hello ${username}!`; // states can be interpolated directly
```

Components and static values keep working as children, so ``div`Status: ${Badge}``` renders the badge element.

> ⚠️ The same code written as a plain string — a normal `div(...)` call with an untagged template literal — cannot work: JavaScript flattens the interpolated function to its source text and the closure is gone before jetz sees it. With `Jetz.devtools = true`, jetz warns when a text child looks like a stringified function and points at the tagged form. The `text` tag behaves the same way:

```javascript
div(text`Count : ${() => count.value}`);
```

The bundled stress page (`public/stress.html`) renders one tagged string per row — the **Ticker** column — and reports a dedicated *Reactive string* metric: a single shared write re-rendering every row's string under load.

---

### 2. Components (Functions & Classes)

You can define components in three ways: as variables, functions, or classes extending `Component`.

#### A. Function Components (Recommended)

Function components are simple JavaScript functions that return an element tree:

```javascript
import { div, h3, p, css } from "@daevsoft/jetz/ui";

export function UserCard(name, role) {
  return div(css`user-card`,
    h3(name),
    p(role)
  );
}

// Usage in parent:
const Page = div(
  UserCard("Alice", "Frontend Engineer"),
  UserCard("Bob", "Product Designer")
);
```

Calling a function like `UserCard(...)` is an ordinary JavaScript call. It works well for simple element-building functions, but does not give that call its own lifecycle. To let Jetz invoke a child component, pass a function reference, such as `div(UserCard)`. That form takes no arguments, so use a small wrapper when the child needs values:

```javascript
import { stateOf } from "@daevsoft/jetz";
import { div, inputText, p } from "@daevsoft/jetz/ui";

function Greeting({ name }) {
  return p("Hello, ", name);
}

const name = stateOf("Ada");
const GreetingForUser = () => Greeting({ name });

const Page = div(
  inputText({ bind: name }),
  GreetingForUser
);
```

Jetz invokes `GreetingForUser` as the child component. The wrapper passes `name` into `Greeting`; because `name` is a State, the greeting updates when the input changes. Put lifecycle hooks in the function Jetz invokes (here, `GreetingForUser`), or use the function reference directly when it needs no parameters. Do not write `div(Greeting(name.value))` if you need a child lifecycle: that calls `Greeting` immediately, outside Jetz's component invocation. Routed function components are different: the router passes route parameters to the function directly.

#### B. Class Components

For complex stateful components or object-oriented architectures, extend `Component`:

```javascript
import { Component, stateOf } from "@daevsoft/jetz";
import { div, button } from "@daevsoft/jetz/ui";

export class CounterComponent extends Component {
  count = stateOf(0);

  increment() {
    this.count.value++;
  }

  render() {
    return div(
      button("Clicked: ", this.count, {
        onclick: () => this.increment() // use arrow function to preserve `this`
      })
    );
  }
}

// Instantiate with `new` or `.new()`:
const App = div(
  new CounterComponent(),
  CounterComponent.new()
);
```

---

### 3. Reactive State (`stateOf`, `rememberOf`)

State in Jetz is created using `stateOf(initialValue)`.

```javascript
import { stateOf } from "@daevsoft/jetz";
import { div, button } from "@daevsoft/jetz/ui";

const counter = stateOf(0);

// Reading & writing state
console.log(counter.value); // 0
counter.value = 10;         // updates value & triggers UI re-renders
counter.setState(20);       // same as counter.value = 20

// Manual subscriptions (if needed)
const report = (newValue, oldValue) => {
  console.log(`Changed from ${oldValue} to ${newValue}`);
};
counter.subscribe(report);
counter.unsubscribe(report); // pass the same function to remove it
```

#### Updating State Values

Assign to `.value` to update a reactive value; use `setState()` when you prefer an explicit setter. Both forms notify subscribers and update bound UI:

```javascript
const count = stateOf(0);
count.value += 1;
count.setState(10);

const profile = stateOf({ name: "Ada" });
profile.name.value = "Grace"; // object properties are reactive states too
```

#### Batching State Updates

Use `batch(fn)` when one user action updates multiple related states. `stateOf()` holds the source values, `computed()` derives a value from them, and `effect()` reacts to that derived value. Without `batch()`, the effect below sees an intermediate name; with `batch()`, it runs once with the completed name.

```javascript
import { batch, computed, effect, stateOf } from "@daevsoft/jetz";

const firstName = stateOf("Ada");
const lastName = stateOf("Lovelace");
const fullName = computed(() => `${firstName.value} ${lastName.value}`);

effect(() => {
  console.log(`Profile name: ${fullName.value}`);
});

// Without batch(), these writes would emit "Augusta Lovelace" then "Augusta King".
batch(() => {
  firstName.value = "Augusta";
  lastName.value = "King";
});

// The effect emits only "Augusta King" for the batched update.
```

Values are readable immediately inside the callback. Computed values, effects, subscribers, and bound DOM update when the outermost batch finishes. Keep the callback synchronous.

Use `stateOf` for temporary UI or application state. Use a `ListState` for collections that need reactive add, remove, or replace operations.

Any value can be held, including falsy ones. `null`, `false`, `0`, `""`, and `undefined` are all valid initial values, so a state can start out "empty" and be filled in later:

```javascript
const filter = stateOf("");   // starts blank
const ready = stateOf(null);  // no value yet
const chosen = stateOf(false);
```

#### Reading Without Subscribing

A `.value` read inside `computed()` or `effect()` registers a dependency. When
you only want the current value, read it untracked:

```javascript
const count = stateOf(0);

count.peek();     // current value, no dependency registered
count.getValue(); // raw stored value, without invoking getter traps
```

`untrack(() => …)` does the same for a whole expression or a call that reads
several states — see [Explicit Watchers](#14-explicit-watchers-watch-untrack).

For diagnostics, `count.subscriberCount` reports how many bindings still hang on
a state; a released view should leave none behind. Reading it retains nothing.

#### Persisting State with `rememberOf`

`rememberOf(key, initialValue)` works like `stateOf`, but synchronizes supported updates to `localStorage` and restores them on refresh. The key should remain stable between visits; remembered values are scoped to the current page path.

```javascript
import { rememberOf } from "@daevsoft/jetz";

const theme = rememberOf("theme", "light");
theme.value = "dark"; // automatically saved to localStorage

// Arrays can also be remembered:
const recentSearches = rememberOf("searches", []);
recentSearches.push("JavaScript"); // persisted
```

A remembered array is a `ListState`: every list method that changes it (`push()`, `removeAt()`, `sort()`, `set()` and the rest) saves it. Changing a plain object inside the array does not; write it back with `replaceAt()`.

Store JSON-serializable data in remembered arrays. If list items need reactive fields, save plain data and recreate the reactive item states when loading.

---

### 4. Computed State (`computed`)

`computed(fn)` creates derived state that **automatically tracks its dependencies**.

When any state accessed inside the computation function changes, the computed value re-evaluates automatically and updates all bound DOM elements:

```javascript
import { stateOf, computed } from "@daevsoft/jetz";
import { div, span, inputText } from "@daevsoft/jetz/ui";

const firstName = stateOf("Ada");
const lastName = stateOf("Lovelace");

// Automatically tracks `firstName` and `lastName`
const fullName = computed(() => `${firstName.value} ${lastName.value}`);

const UserProfile = div(
  span("Full Name: ", fullName), // Updates whenever firstName or lastName changes
  inputText({ bind: firstName, placeholder: "First name" }),
  inputText({ bind: lastName, placeholder: "Last name" })
);
```

#### Chaining Computed States

Computed states are fully reactive states and can depend on other computed states:

```javascript
const price = stateOf(100);
const qty = stateOf(2);

const subtotal = computed(() => price.value * qty.value);
const tax = computed(() => subtotal.value * 0.1);
const grandTotal = computed(() => subtotal.value + tax.value);
```

#### Reactive Classes

`css` accepts either a tagged template or a plain function, and both can be reactive. Pick whichever reads better:

| Form | Use it when |
|---|---|
| ``css`base ${() => …}` `` | Only *part* of the class depends on state. |
| `css(() => …)` | The *whole* class is derived from state. |

In both cases the callback is evaluated as a computed value, and the element's class attribute is rewritten whenever the state it reads changes.

Use a callback interpolation when part of a class depends on state:

```javascript
import { listOf, loop, stateOf } from "@daevsoft/jetz";
import { css, li, ul } from "@daevsoft/jetz/ui";

const tasks = listOf(
  stateOf({ id: 201, done: true, title: "Sketch the onboarding flow" }),
  stateOf({ id: 202, done: false, title: "Review the component API" })
);

const TaskList = ul(loop(tasks, task => li(
  css`task-number ${() => task.done.value ? "completed" : ""}`,
  task.title
)));
```

The callback must read `task.done.value`; an expression like `${task.done ? "completed" : ""}` is evaluated before `css` receives it and cannot track future changes. Static classes remain ordinary tagged templates, for example `css`task-number completed``.

When the *whole* class depends on state, pass a function instead of a tagged template:

```javascript
import { stateOf } from "@daevsoft/jetz";
import { css, div } from "@daevsoft/jetz/ui";

const count = stateOf(0);

const Counter = div(
  css(() => count.value % 2 === 0 ? "text-red-200" : "text-green-200")
);
```

Return `null` to drop the class entirely - handy for conditional styling that should leave no residue when inactive:

```javascript
const ready = stateOf(false);

const Badge = div(css(() => ready.value ? "is-ready" : null));
```

Several `css()` calls on the same element are merged, and **every** reactive part keeps updating. Static classes are preserved across recompositions:

```javascript
const active = stateOf(true);

const Panel = div(
  css("panel base"),                                   // always present
  css(() => active.value ? "is-active" : "is-idle")   // swaps on change
);
```

The same two forms work as a plain attribute, written either as `class` or as its `className` alias:

```javascript
const count = stateOf(0);

const Heading = div({ class: () => (count.value ? "wow" : "now") }, "A counter");
const Same    = div({ className: () => (count.value ? "wow" : "now") }, "A counter");
```

`className` is the DOM property name, so it is accepted and mapped onto `class` *before* attributes are merged - it combines with any `css()` on the same element instead of overwriting it.

**Only `class` and `className` reach the class attribute.** Any other key reaches the DOM under the name you wrote - apart from the `data_`/`aria_` underscore rule shown under Reactive Attributes - and HTML attribute names are case-insensitive, so `div({ cssClass: () => … })` renders `<div cssclass="now">`. The callback does run, and keeps re-running - it updates an attribute that nothing styles, which is why the element looks inert. Jetz maps this one well-known alias and never guesses at the rest, so `viewBox` and `preserveAspectRatio` keep their casing and a mistyped key stays visible in the markup rather than being silently rerouted.

Two rules cover every form above:

* **Read `.value` inside the callback.** A callback tracks the states it reads, so `() => count.value % 2` updates while `${count.value % 2 ? "a" : "b"}` is evaluated before `css` ever sees it and freezes at its first value.
* **Return `null` or `false` to contribute nothing.** Those values are filtered out instead of being stringified, so no stray `class="false"` is left behind.

#### Reactive Styles

The `style` helper accepts the same three forms as `css`: an object of properties, a **tagged template** holding a css declaration block, or a callback/`State` producing either.

```javascript
import { stateOf } from "@daevsoft/jetz";
import { div, style } from "@daevsoft/jetz/ui";

// 1. object form
div(style({ color: "crimson", "max-width": "400px" }))

// 2. tagged template - a css block, straight in the markup
div(
  style`
    max-width: 400px;
    margin: 30px auto;
    padding: 20px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    font-family: sans-serif;
  `,
  "Card content"
)
```

Interpolations inside the template stay **reactive**, exactly like `css`…`` and `div`…``:

```javascript
const accent = stateOf("#334155");

const Panel = div(
  style`
    color: ${() => accent.value};
    padding: 20px;
  `,
  "Panel"
);

accent.value = "#dc2626";   // only the color declaration updates
```

A `State` (or callback) holding the whole block works too:

```javascript
const theme = stateOf("background: #fff; color: #111;");
div(style(theme));
```

The declaration block is parsed into individual properties, so each one keeps its own binding - a reactive interpolation re-renders just that property rather than rewriting the whole `style` attribute. Blank entries and malformed declarations are skipped, and `null`/`false` interpolations contribute nothing.

#### Reactive Attributes

Attribute helpers keep `State` values instead of converting them to strings early. You can also pass a callback to an attribute or style property; its `.value` reads are tracked and the DOM updates when they change:

```javascript
import { stateOf } from "@daevsoft/jetz";
import { a, aria_, data_, button, href, style } from "@daevsoft/jetz/ui";

const destination = stateOf("/tasks");
const saving = stateOf(false);
const color = stateOf("crimson");

const Link = a(href(destination), "Tasks");
const SaveButton = button({ disabled: saving }, "Save");
const Status = a(
  aria_({ busy: saving }),
  data_({ destination }),
  { title: () => `Open ${destination.value}` },
  "Status"
);
const Swatch = a(style({ color: () => color.value }), "Preview");
```

HTML boolean attributes such as `disabled` are added for `true` and removed for `false`. `aria-*` and `data-*` values remain strings, so a false state becomes `"false"` rather than removing the attribute.

Underscores work for these two prefixes, which spares an object literal its quotes:

```javascript
import { stateOf } from "@daevsoft/jetz";
import { css, data_, div, p } from "@daevsoft/jetz/ui";

const counter = stateOf(0);

const Row = p(css`counter-${counter}`, { data_counter: counter }, "Counter:", counter);
// renders data-counter="0" - [data-counter] and element.dataset.counter both find it

const Same = p(data_({ counter }), "Counter:", counter);            // helper form, same attribute
const Note = div({ aria_labelledby: "total", data_row_index: 2 });  // aria-labelledby, data-row-index
```

Every `_` after a `data` or `aria` prefix becomes a `-`, so `data_row_index` reads back as `dataset.rowIndex`. No other key is rewritten - `source_map` and `my_data` stay exactly as written - and a key that merely starts with those letters (`database_id`) is left alone.

Two things to keep in mind:

* **Write the tail lowercase.** HTML lowercases attribute names, so `data_rowIndex` lands as `data-rowindex` and `dataset.rowIndex` misses it; `data_row_index` is the spelling that round-trips.
* **Pick one spelling per element.** `{ data_counter: a }` and `data_({ counter: b })` name the same attribute, and a duplicated non-class attribute is merged into a list that only `class` knows how to use - both values are dropped.

---

### 5. Side-Effects (`effect`)

`effect(fn)` runs an imperative side-effect function that automatically discovers its dependencies by intercepting `.value` reads.

It re-executes whenever any accessed state changes, and returns a `dispose` function:

```javascript
import { stateOf, effect } from "@daevsoft/jetz";

const counter = stateOf(0);

// Executes immediately, then re-runs on every counter change:
const dispose = effect(() => {
  document.title = `Count: ${counter.value}`;
});

// Dynamic conditional tracking:
const loggingEnabled = stateOf(true);
const status = stateOf("idle");

effect(() => {
  if (loggingEnabled.value) {
    console.log("Current status:", status.value); // tracks status only when loggingEnabled is true
  }
});

// Clean up when no longer needed:
dispose();
```

#### Returning a Cleanup from an Effect

When the callback **returns a function**, `effect()` treats it as that run's
teardown: it executes before the next run and once more when the effect is
disposed. This is the React/Vue/Solid shape, and it is how an effect releases
what the previous run allocated - a timer, a subscription, an observer:

```javascript
const pollEvery = stateOf(5000);

const stop = effect(() => {
  const id = setInterval(loadFeed, pollEvery.value);
  return () => clearInterval(id); // runs before the next pass, and on dispose
});

stop(); // last teardown still runs
```

A cleanup that throws does not break the effect; the error is routed to
[`Jetz.errorHandler`](#error-handling--diagnostics) with `source: "effect cleanup"`.

> An `effect()` created **inside** a `loop()` item is cleaned up for you: the
> reconciler calls its `dispose()` when that row leaves the DOM. See
> [Automatic Cleanup Lifecycle](#automatic-cleanup-lifecycle).

---

### 6. Reactive Collections (`listOf`, `sequenceOf`)

For dynamic arrays, Jetz provides reactive collections via `listOf()` and `sequenceOf()`. Use their mutation methods when the collection itself changes; they update rendered lists created with `loop()`:

```javascript
import { listOf, loop } from "@daevsoft/jetz";
import { ul, li } from "@daevsoft/jetz/ui";

const todos = listOf("Learn Jetz", "Build an App");
const TodoList = ul(loop(todos, todo => li(todo)));

todos.push("Test the app");
todos.remove("Build an App");
todos.set(["Ship the feature"]);
```

Use `push()` to append, `insertAt()` to insert at a known position, `remove()` / `removeAt()` to delete, and `set()` to replace the full collection (for example, after filtering or loading new data). Use `sequenceOf()` when creating a list whose duplicate primitive values must remain distinct, or call `asUnique()` on an existing list.

Call `asRemember(key)` when an existing `ListState` should be restored from and saved to `localStorage`. Prefer an explicit, stable key so the list does not depend on creation order. Use `rememberOf(key, initialValue)` when you want to create a remembered value directly; use `asRemember()` when you already have a list to mark as remembered:

```javascript
const selectedTags = listOf("news", "news").asUnique();
const recentSearches = listOf().asRemember("recent-searches");
recentSearches.push("Jetz"); // saved to localStorage
```

#### Complete `ListState` API

| Method / Property | Description |
|---|---|
| `list.push(...items)` | Append one or more items and update rendered lists |
| `list.set(newArray)` | Replace all items; chainable |
| `list.map(fn)` | Return a new array of mapped values without changing the list |
| `list.insertAt(index, ...items)` | Insert items at an index |
| `list.remove(item)` | Remove the first matching item |
| `list.removeAt(index)` | Remove the item at an index |
| `list.pop()` / `list.shift()` | Remove and return the last or first item (updates the page from 1.5.1) |
| `list.unshift(...items)` / `list.splice(start, count, ...items)` | Same arguments and result as on an array (from 1.5.1) |
| `list.reverse()` | Reverse in place; returns the list (from 1.5.1) |
| `list.fill(value, start?, end?)` / `list.copyWithin(target, start, end?)` | As on an array, updating the page (from 1.5.1) |
| `list.sort((a, b) => ...)` | Sort items in place; chainable |
| `list.replaceAt(index, item)` | Swap one item and update rendered views |
| `list.updateAt(index, fn)` | Swap one item with `fn(item, index)`; chainable |
| `list.transform(fn)` | Replace every item with `fn(item, index)` and re-render |
| `list.filter(predicate)` | Return a plain array without changing the list |
| `list.find(predicate?)` | Return an **array** of matching items (`list.find(fn)[0]` for one) |
| `list.take(count)` | Return up to the first `count` values as a plain array |
| `list.at(index)` / `list.get(index)` | Read one item by position |
| `list.indexOf(item)` / `list.includes(item)` | Position and membership lookups |
| `list.clear()` | Empty the collection |
| `list.toState()` | Convert plain object items into recursively reactive states |
| `list.asUnique()` | Make duplicate string/number values distinct entries; chainable |
| `list.asRemember(key?)` | Restore and persist the list using an optional stable key; chainable |
| `list.size` | Returns item count; updates `computed()` / `effect()` from 1.5.1 (`list.length` does not) |
| `list.values` | Direct reference to underlying array |
| `list.value` | Tracked snapshot of the items; assigning an array replaces the list |
| `list.version` | The `State` behind that snapshot — what `computed()` and `effect()` subscribe to |
| `list.subscribe(fn)` / `list.unsubscribe(fn)` | Run `fn` after every mutation (it receives the version counter, so read `list.value` inside it) |
| `list.first()` / `list.last()` | Convenience accessors for boundary items |

`ListState.map()` follows the standard array behavior and returns a new array. Use `transform()` when you want to replace list items and update rendered views. Avoid changing `list.values` or nested item properties in place when you need a rendered update; use a `ListState` method or `set()` with the updated array. A remembered list is saved by every list method that changes it. `asRemember()` stores JSON-serialized values, so prefer plain serializable records over reactive `State` instances.

A list is readable, not only renderable: because `.value` is tracked, a `computed()` or `effect()` that reads it re-runs whenever the list changes, and a `listOf()` can be passed straight to a component as a collection prop.

---

### 7. Keyed List Reconciliation (`loop`)

When rendering large collections, full list re-rendering can be costly. Jetz provides **keyed reconciliation** through the 3-argument form of `loop()`:

```javascript
import { listOf, loop } from "@daevsoft/jetz";
import { ul, li, button, div } from "@daevsoft/jetz/ui";

const users = listOf(
  { id: 101, name: "Alice" },
  { id: 102, name: "Bob" }
);

const UserList = ul(
  loop(
    users,
    user => user.id,         // Key selector: unique identifier
    user => li(user.name)    // Render function
  )
);
```

#### Why Keys Matter

```text
Without Keys (classic loop):
1000 items ──(1 item modified)──► Re-render all 1000 DOM elements

With Keys:
1000 items ──(1 item modified)──► Re-render ONLY the 1 modified DOM element
```

The classic 2-argument form `loop(list, renderFn)` remains available for backward compatibility.

> **Keys must be unique.** A key addresses exactly one row, so duplicate keys
> cannot be tracked 1:1. When a duplicate is detected the list warns once and
> falls back to the classic full re-render for that list, so every item keeps a
> visible row instead of one row silently winning the key.

Beyond diffing, `loop()` also owns the **lifecycle** of each item: every
`effect()`, `computed()`, subscription and listener created while that item
renders is released when the reconciler drops the view. For very large data sets
(pair `loop()` with [shallow row state](#shallow-row-state-shallowstateof-rowof))
see [Scaling Large Data Sets](#scaling-large-data-sets).

---

### 8. Conditional Rendering (`_if`, `_elseif`, `_else`, `ifElse`)

`_if`, `_elseif` and `_else` show or hide the element they are placed in. `ifElse` inserts one of two results where you call it.

#### A. Multi-Branch Conditionals (`_if`, `_elseif`, `_else`)

```javascript
import { stateOf, _if, _elseif, _else } from "@daevsoft/jetz";
import { div, button } from "@daevsoft/jetz/ui";

const tab = stateOf("home");

const Content = div(
  div(_if(() => tab.value === "home"), "Welcome to the Homepage"),
  div(_elseif(() => tab.value === "profile"), "Your Profile Details"),
  div(_else, "Page Not Found"),

  button("Switch", {
    onclick: () => tab.setState(tab.value === "home" ? "profile" : "home")
  })
);
```

#### B. Inline Two-Branch Conditionals (`ifElse`)

`ifElse(conditionFn, trueBranch, falseBranch)` evaluates inline and swaps content seamlessly in place:

```javascript
import { stateOf, ifElse } from "@daevsoft/jetz";
import { div, span, button } from "@daevsoft/jetz/ui";

const isLoggedIn = stateOf(false);

const Nav = div(
  ifElse(
    () => isLoggedIn.value,
    () => span("Welcome back!"),
    () => button("Log In", { onclick: () => isLoggedIn.setState(true) })
  )
);
```

`_show` is an alias of `_if` — same behavior, same import — for code where
"show this block" reads better than "if this is true".

---

### 9. Component Lifecycle

Every Jetz component — whether function-based or class-based — supports four lifecycle stages:

Each component instance that Jetz invokes has its own lifecycle context, including nested and routed components. For a nested function component, pass its function reference to an element (for example, `div(LiveClock)`) and use the imported lifecycle hooks inside it. If it needs values, pass them through a wrapper function as shown in the Components section. A route such as `route("/clock", LiveClock)` can pass route parameters directly to the function. Class components keep using their `onCreate()`, `onMount()`, `onUpdate()`, and `onDestroy()` methods. Lifecycle methods are not called on function components; use the hook functions instead.

```text
onCreate   ──►   onMount   ──►   onUpdate   ──►   onDestroy
(before DOM)     (in DOM)        (state delta)    (removed)
```

| Lifecycle Hook | Timing & Purpose |
|---|---|
| `onCreate` | Executes once before rendering occurs. Ideal for initializing local variables and preparing state. |
| `onMount` | Executes once immediately after the element is attached to the document. Safe to touch DOM, start timers, or fetch data. |
| `onUpdate` | Executes whenever a bound state changes while the component is active in the DOM. |
| `onDestroy` | Executes when the element is removed from DOM (e.g. route change, conditional removal, list delete, `unmount`). Ideal for clearing timers and subscriptions. |

#### Lifecycle in Function Components

```javascript
import { onCreate, onMount, onUpdate, onDestroy, stateOf } from "@daevsoft/jetz";
import { div } from "@daevsoft/jetz/ui";

export function LiveClock() {
  const time = stateOf(new Date().toLocaleTimeString());
  let intervalId;

  onCreate(() => console.log("Clock initializing..."));

  onMount(() => {
    intervalId = setInterval(() => {
      time.setState(new Date().toLocaleTimeString());
    }, 1000);
  });

  onUpdate(() => console.log("Clock updated to:", time.value));

  onDestroy(() => {
    clearInterval(intervalId);
    console.log("Clock cleaned up.");
  });

  return div("Current Time: ", time);
}
```

#### Lifecycle in Class Components

```javascript
import { Component, stateOf } from "@daevsoft/jetz";
import { div } from "@daevsoft/jetz/ui";

export class LiveClockClass extends Component {
  time = stateOf("");
  intervalId = null;

  onMount() {
    this.intervalId = setInterval(() => {
      this.time.value = new Date().toLocaleTimeString();
    }, 1000);
  }

  onDestroy() {
    clearInterval(this.intervalId);
  }

  render() {
    return div("Time: ", this.time);
  }
}
```

---

### 10. Two-Way Data Binding (`bind`)

Bind any `stateOf` instance directly to an input element using the `bind` property:

```javascript
import { stateOf } from "@daevsoft/jetz";
import { div, inputText, p } from "@daevsoft/jetz/ui";

const query = stateOf("");

const SearchBox = div(
  inputText({
    bind: query, // Two-way binding: updates query.value on user input
    placeholder: "Search documentation..."
  }),
  p("Searching for: ", query)
);
```

Whenever the user types, `query.value` updates immediately. Conversely, setting `query.value = "something"` updates the input field's display value automatically.

#### When a binding fails

A `bind` target has to be a reactive state. When it is not - most often because a
list item is missing the field its template binds - Jetz throws a
`JetzBindingError` naming the element, what it received, and the item and
template that have to be fixed, instead of an internal `Cannot read properties of
undefined (reading 'value')`:

```text
Jetz: `bind` on <input type="checkbox"> expected a state but received undefined.

A `bind` target has to come from stateOf(), computed() or rememberOf().

`undefined` usually means the state object is missing that field, e.g.
    stateOf({ id, title })                // then `bind: task.done` reads undefined
    stateOf({ id, done: false, title })   // give every bound field a value

While rendering the list item at index 0 (key 201).
The item template binds:
    task => li(input(type`checkbox`, { bind: task.done }))
```

The error stays a `TypeError`, so existing `try/catch` blocks keep working while
the message tells you which line of *your* code to change.

Outside a `loop()` there is no item template to quote, so set `Jetz.devtools = true`
to also include the stack frame that built the element. It is off by default
because it captures a stack per element, which is measurable on large lists.

---

### 11. Reactive Listeners (`listen`)

`listen(callback)` registers an inline reactive effect tied directly to an element. It renders no DOM element of its own, executing once on mount and subsequently on every state change:

```javascript
import { stateOf, listen } from "@daevsoft/jetz";
import { div, button } from "@daevsoft/jetz/ui";

const count = stateOf(0);

const Box = div(
  "Current count: ", count,
  // runs once, then again whenever a state it reads changes
  listen(parent => {
    if (count.value > 3) parent.addClass("is-high");
    else parent.removeClass("is-high");
  }),
  button("+1", { onclick: () => count.value++ })
);
```

---

### 12. DOM Utilities & Helper Methods

Every `JetzElement` wraps an `HTMLElement` and provides a fluent chainable API. They also work before the element is mounted: the change is applied when it renders.

```javascript
import { Jetz } from "@daevsoft/jetz";
import { div, find, findAll } from "@daevsoft/jetz/ui";

const box = div("Hello World", { "data-role": "card" });
Jetz.mount(box, "#app");

// Attributes & Data
box.attr("data-role");             // Read attribute
box.addAttr("title", "Greetings"); // Set attribute
box.removeAttr("title");          // Remove attribute
box.data("role");                  // Read data-* property

// Styling & Classes
box.setStyle({ color: "blue" });   // Apply inline styles
box.getStyle("color");             // Read style property
box.addClass("active");            // Add class
box.removeClass("active");         // Remove class
box.toggleClass("active");         // Toggle class
box.replaceClass("active", "idle");// Replace class

// DOM Tree & State
box.text("Updated Text");          // Replace text content
box.value();                       // Read an input's value (pass a value to set it)
box.disable(); box.enable();       // Toggle disabled state
box.focus(); box.blur();           // Focus controls
box.append(div("Child"), "text");   // Add children after mount
box.empty();                       // Remove all children (and release their bindings)
box.remove();                      // Remove element from DOM
box.getParent();                   // Owning JetzElement, when there is one

// Events
const handler = () => console.log("clicked");
box.on("click", handler);          // addEventListener wrapper
box.off("click", handler);         // removeEventListener wrapper

// Global Finders
const header = find("#main-header");      // Returns HTMLElement
const items = findAll(".list-item");      // Returns a NodeList
```

`addClass()` / `removeClass()` accept a whitespace-separated string or an array,
so a multiline class list is applied as its individual tokens.
`replaceClass()` swaps the classes equal to a name, or matching a `RegExp` (`replaceClass(/count-\d+/, "count-2")`). It does nothing when none match.

---

### 13. Deferred Tasks (`defer`)

`defer(taskFn, options?)` runs a reactive mutation *after* the browser has had
a chance to paint. Without options it is a plain paint-aware deferral; with
`{ loadingState }` it also wraps the task in a loading indicator:

1. **Frame setup (sync)** — `loadingState.value = true` runs immediately, so
   spinners and disabled buttons are drawn on the very next frame.
2. **One frame + one macrotask later** — `taskFn` starts only *after* that
   loading frame was painted, so a heavy DOM rebuild can no longer freeze the
   UI before the indicator ever appears.
3. **Frame after the task** — the signal returns to `false` only once the
   task's own DOM changes finished painting, so the indicator cannot
   visually disappear while the UI is still busy.

```javascript
import { stateOf, defer, ifElse } from "@daevsoft/jetz";
import { button, div, span } from "@daevsoft/jetz/ui";

const currentPage = stateOf(1);
const isNavigating = stateOf(false);

function handleNextPage() {
  // one line: flips the signal, paints it, then advances the page
  defer(() => currentPage.value++, { loadingState: isNavigating });
}

const page = div(
  button({ onclick: handleNextPage, disabled: () => isNavigating.value }, "Next Page"),
  // reactive indicator: visible only while defer() is working
  ifElse(() => isNavigating.value,
    () => span({ class: "spinner" }, " Loading..."),
    () => null)
);
```

**Why `requestAnimationFrame` + `setTimeout`?**

| Step | Timing | Purpose |
|---|---|---|
| `loadingState.value = true` | Immediate (sync) | Subscribers/DOM update right away; the browser paints them on the next frame. |
| `rAF` → `setTimeout(0)` | After frame 1's paint | The heavy `taskFn` starts only after the loading UI was actually drawn. |
| `rAF(() => loadingState.value = false)` | Frame after the task | Clears the flag only after the task's result painted — the indicator can't vanish while the UI is still frozen. |

**Notes:**
- Works without options too: `defer(taskFn)` is a plain paint-aware deferral.
- If `taskFn` throws, the indicator is still cleared (the `finally` path) and
  the error propagates.
- Wrap `taskFn` in `batch(() => …)` when it performs many signal writes and
  you want a single flush at the end.

---

### 14. Explicit Watchers (`watch`, `untrack`)

`effect()` re-runs on *any* state it read. `watch()` is the narrower tool: it
follows one declared source and hands the callback the **new and old values** —
Vue's `watch` in a few lines of JavaScript.

```javascript
import { stateOf, watch } from "@daevsoft/jetz";

const query = stateOf("");

const stop = watch(query, (value, oldValue) => {
  console.log(`search: "${oldValue}" -> "${value}"`);
});

query.value = "jetz"; // logs: search: "" -> "jetz"
stop();               // watcher released
```

Only the source is tracked. States read *inside* the callback are not
dependencies, so a watcher cannot widen its own trigger set by accident.

#### Sources

Pass a `State`, a getter, or an array of either:

```javascript
const count = stateOf(0);
const label = stateOf("idle");

watch(count, (value) => document.title = String(value));   // one State
watch(() => `${label.value}: ${count.value}`, onChange);    // computed expression
watch([count, label], ([c, l]) => log(c, l));               // several sources
```

An object created by `stateOf({ … })` and a `rowOf()` record are **not** sources
on their own — their `.value` is not a single tracked signal. Watch a getter over
the field you care about instead:

```javascript
const profile = stateOf({ name: "Ada" });
watch(() => profile.name.value, (name) => save(name));   // not watch(profile, …)

const row = rowOf({ id: 1, score: 10 });
watch(() => row.score, (score) => repaint(score));
```

#### Options & cleanup

| Option | Effect |
|---|---|
| `immediate: true` | Run the callback once during setup, with `oldValue` as `undefined`. |
| `once: true` | Stop automatically after the first run. |

The third callback argument registers teardown for the *next* run — the same
contract as an `effect()` return value:

```javascript
watch(socket, (url, previousUrl, onCleanup) => {
  const connection = open(url);
  onCleanup(() => connection.close()); // closes before the next run and on stop()
}, { immediate: true });
```

Writes inside the callback are not re-tracked, and a callback that throws (or a
cleanup that throws) is reported through
[`Jetz.errorHandler`](#error-handling--diagnostics) rather than breaking the
signal that fired it. A watcher created inside a `loop()` item, an `ifElse()`
branch or a component is disposed with that view, exactly like `effect()` —
no manual `stop()` needed. Outside a managed render, keep the returned function.

#### Untracked reads (`untrack`)

`untrack(fn)` runs `fn` and returns its result, while every `.value` read inside
it is skipped by dependency tracking — Solid's `untrack`. Use it when a computed
or effect needs a peek at a value without subscribing to it:

```javascript
import { effect, stateOf, untrack } from "@daevsoft/jetz";

const page = stateOf(1);
const filter = stateOf("");

effect(() => {
  // re-runs on page changes only; filter is read for context
  report(page.value, untrack(() => filter.value));
});
```

For a single State the same thing is `state.peek()`; `untrack()` covers a whole
expression, a loop over many states, or a function call you do not want to
inline. `rawOf(row)` is the shallow-row equivalent.

---

## Scaling Large Data Sets

A grid holding tens of thousands of rows puts two separate pressures on the
reactive engine: **how much memory each record costs**, and **who releases a row
once it leaves the screen**. Jetz addresses both.

### Shallow Row State (`shallowStateOf`, `rowOf`)

`stateOf(object)` walks the object and turns **every property** into its own
reactive `State`. For a 12-column row that is 12 `State` instances before you
even add `computed()` columns, and you pay for all 50 000 rows — including the
49 500 that are off-screen.

`rowOf(object)` (alias: `shallowStateOf()`) keeps the record as a plain object
and gives it **one** version signal:

```javascript
import { computed, listOf, loop, rowOf } from "@daevsoft/jetz";
import { table, tbody, tr, td, button } from "@daevsoft/jetz/ui";

// One signal per row, not one per cell
const employees = listOf(
  rowOf({ id: 1, name: "Alice", dept: "Engineering", score: 92 }),
  rowOf({ id: 2, name: "Bob", dept: "Design", score: 78 })
);

const grid = table(
  tbody(loop(employees, emp => emp.id, emp => tr(
    td(emp.name),                          // immutable column: read once, free
    td({ class: () => emp.dept }),         // reactive: re-read on every bump
    td(computed(() => emp.score)),         // reactive: recomputes on every bump
    td(button("+1", {
      onclick: () => { emp.score = emp.score + 1; } // one write, one row refresh
    }))
  )))
);
```

**Result:** clicking **+1** sets `emp.score = 93`, which bumps that row's single
version signal. Only that one `<tr>` re-renders; the sibling row and the rest of
the grid are untouched, and no property-per-`State` object was ever allocated.

#### Which Forms Re-read the Row

A row bump only refreshes the bindings that *tracked* the row, so it matters how
you read it:

| Form | Re-reads on row bump? | Use for |
|---|---|---|
| `td(emp.score)` | no | columns that never change |
| `td(() => emp.score)` | **no** — a bare function child is called once | function components |
| `td(computed(() => emp.score))` | yes | mutable text cells |
| `td({ "data-x": () => emp.score })` | yes | reactive attributes |
| `td(css\`cell ${() => emp.dept}\`)` | yes | reactive classes |
| `td({ style: { width: () => emp.score + "px" } })` | yes | reactive styles |

> This is the one rule to remember: a **bare value or bare function child is
> evaluated once**. Wrap mutable cell text in `computed()` — or move it into an
> attribute, `class` or `style` — and the row bump reaches it. Immutable columns
> should stay plain, which is exactly where shallow rows save the most.

| Layout | Reactive objects per row (4 cells) | Heap for 50 000 rows |
|---|---|---|
| `stateOf({ ... })` + `computed()` columns | 4 `State` + 4 `computed` per row | baseline |
| `rowOf({ ... })` | **1 version `State`** per row | much lower |

Each shallow row carries four helpers:

| Member | Description |
|---|---|
| `row.touch()` | Bump the row version (row-level refresh) |
| `row.set({ patch })` | Merge a patch and bump once |
| `row.peek(key)` | Read a property **untracked**, like `rawOf()` |
| `row.toObject()` | Plain, non-reactive copy of the record |

> `rowOf()` falls back to plain `stateOf()` for primitives, arrays and
> `JetzElement`s, so you can map it over mixed data without branching.

### Lazy Signals (`lazy`)

`lazy(initializer)` creates a signal that defers its computation until the first
`.value` read. It is useful for expensive initialization that should only happen
when actually needed.

```javascript
import { lazy } from "@daevsoft/jetz";

// Initializer runs only on first access
const heavyData = lazy(() => {
  console.log("Computing...");  // Runs once
  return expensiveComputation();
});

// First read triggers computation
console.log(heavyData.value);  // Logs "Computing..." then returns result

// Subsequent reads return cached value (no re-computation)
console.log(heavyData.value);  // Returns cached result directly
```

#### Lazy Dataset Pattern

For large datasets that may not be needed immediately (e.g., a tab the user
never opens), wrap the data in `lazy()`:

```javascript
import { effect, lazy, listOf, rawOf, rowOf, stateOf } from "@daevsoft/jetz";

// Dataset generated only when pipeline first runs
const allEmployees = lazy(() => fetchEmployees().map(rowOf));

const query = stateOf("");
const page = stateOf(1);
const employees = listOf(); // the rows on screen

// Pipeline reads .value, triggering lazy init and tracking dependency
effect(() => {
  const data = allEmployees.value;  // lazy init happens here
  const filtered = data.filter(emp => 
    rawOf(emp).name.includes(query.value)
  );
  employees.set(paginate(filtered, page.value));
});
```

**Benefits:**
- **Startup performance** — expensive data generation skipped until needed
- **Memory** — off-screen datasets never allocated if user doesn't visit
- **Reactivity** — works with `computed`, `effect`, and DOM bindings like any `State`
- **Write support** — `lazyValue.value = newData` replaces the cached value

### Untracked Pipeline Reads (`rawOf`)

A tracked read inside a `computed()` or an `effect()` **subscribes** it. That is
what you want while rendering a cell, and exactly what you do not want in a
filter/sort pass that walks all 50 000 rows — one read per row would pin the
pipeline to the whole dataset.

`rawOf(row)` returns the underlying plain object, bypassing the row version
signal, so the read stays untracked:

```javascript
import { computed, listOf, loop, rawOf, rowOf, stateOf } from "@daevsoft/jetz";
import { table, tbody, tr, td } from "@daevsoft/jetz/ui";

const all = listOf(...fetchEmployees().map(rowOf));   // the full dataset
const page = stateOf(1);
const query = stateOf("");

// rawOf() keeps these reads untracked: the pipeline is re-run from scratch on
// every keystroke, but the reactive graph never gains a dependency per row.
function visibleRows() {
  return all
    .filter(emp => rawOf(emp).name.toLowerCase().includes(query.value.toLowerCase()))
    .sort((a, b) => rawOf(a).score - rawOf(b).score);
}

// `computed()` is happy with a primitive - the count of matches:
const matchCount = computed(() => visibleRows().length);

// For the rows themselves, drive the rendered list instead:
const employees = listOf(...visibleRows());
query.subscribe(() => employees.set(visibleRows()));

const grid = table(tbody(loop(employees, emp => emp.id, emp => tr(
  td(emp.name),                            // immutable column
  td(computed(() => emp.score))             // mutable column
))));
```

**Result:** typing in the filter box re-runs `visibleRows()` over all 50 000
rows, yet the reactive graph still holds only two subscriptions (`query` and the
rendered page) instead of one per row per column. `rawOf()` is a no-op on values
that are not shallow rows, so it is safe to call on mixed data.

> `computed()` should return a primitive. `stateOf()` walks an array/object
> argument and would rewrite the values handed to it, so derive a count (or any
> scalar) with `computed()` and push the list itself through `list.set()`.

For a bulk edit, write the plain data first and bump once per row:

```javascript
import { batch, rawOf, touchRow } from "@daevsoft/jetz";

batch(() => {
  for (const emp of employees.values) {
    const data = rawOf(emp);   // untracked write target
    data.score += 1;
  }
  for (const emp of employees.values) {
    touchRow(emp);             // one refresh per row, coalesced by batch()
  }
});
```

### Automatic Cleanup Lifecycle

A rendered view is not just DOM: it also owns `effect()` runs, `computed()`
dependency subscriptions, state subscriptions, style containers and event
listeners. If a row is removed while those stay subscribed, the state keeps the
whole detached `<tr>` subtree reachable — the classic "the grid scrolls for ten
minutes and the heap keeps climbing" leak.

Jetz opens a **disposal scope** for every managed render: a `loop()` item, an
`ifElse()` branch, and a component (class or function). Everything created while
that render runs registers its teardown there:

```javascript
import { computed, effect, listOf, loop, rowOf } from "@daevsoft/jetz";
import { table, tbody, tr, td } from "@daevsoft/jetz/ui";

const employees = listOf(...fetchEmployees().map(rowOf));

const grid = table(tbody(loop(employees, emp => emp.id, emp => {
  // created inside the item scope - disposed automatically with the row
  effect(() => { trackRowInAnalytics(emp.name); });

  return tr(
    td({ class: () => emp.dept }),
    td(computed(() => emp.score))
  );
})));

// pagination / filter change -> rows are dropped
employees.set(nextPage);
```

**Result:** `employees.set(nextPage)` releases, for every removed row:

| Released | How |
|---|---|
| `effect()` runs | the effect's own `dispose()` is called |
| `computed()` values | unsubscribed from all their dependencies |
| state subscriptions | attribute, `class`, `bind`, style and text bindings |
| event listeners | `removeEventListener` for every `on*` handler |
| state containers | text/element nodes and `StyleState` containers detached |

The scope is opened by `loop()` itself, so no extra code is needed for keyed
removal, item swap under the same key, a full classic refresh, or `removeAt()`.
A component's scope is owned by the element it returns, so the `effect()` and
`computed()` a component creates are released together with its view — a
long-lived store keeps no subscription of a page that is already gone. A nested
component inherits the scope of the render that created it.

Nothing changes for a reactive resource created outside any managed render — in
a module, an event handler, or a test: it is registered in no scope, so its
source keeps it alive and correct until you call the `dispose()` that `effect()`
returns.

The same teardown runs wherever a subtree is genuinely dropped: `empty()`,
`ifElse()` branch swaps, and `Jetz.unmount(container)`.

Measured on the bundled stress test (80 page swaps x 500 rows = 40 000 rows
rendered, jsdom + `--expose-gc`):

| | Before cleanup | With cleanup lifecycle |
|---|---|---|
| Heap growth over the run | 302.68 MB | **15.10 MB** |
| Row states still pinning a DOM node | 40 500 | **500** |

> `element.remove()` is a **full teardown**: it releases the element's reactive
> bindings (subscribers, computed/effect scopes, listeners, class parts) and its
> remount-registry entry before detaching the node — one call is enough for a
> subtree you drop yourself. The `_if` / `_else` internals only detach the raw
> node (bindings survive a hide/show round trip), which is why that pair is not
> affected. `disposeBindings()` stays available when you want to release
> bindings but keep the node.

### Manual Cleanup (`disposeBindings`)

The same routine is public, for the cases the reconciler cannot see — a dialog
you close yourself, a widget you re-create, a subtree you move elsewhere:

```javascript
import { Jetz } from "@daevsoft/jetz";
import { button, div, span } from "@daevsoft/jetz/ui";

const panel = div(span("Live region"), button("Close", {
  onclick: () => {
    panel.remove();          // full teardown: bindings + detach (disposeBindings() alone also works)
  }
}));

// Or let unmount do both for a whole container:
Jetz.unmount("#app");
```

**Result:** after `disposeBindings()` the state no longer writes into the
detached nodes, and a later `setState()` cannot resurrect them:

```javascript
const label = stateOf("before");
const box   = div(span(label));
Jetz.mount(box, "#app");

box.o.querySelector("span").textContent;   // "before"

box.disposeBindings();
label.setState("after");
box.o.querySelector("span").textContent;   // still "before" - no live binding left
```

`disposeBindings()` is idempotent, so calling it twice is safe.

## From Small UI to Complete Application

Jetz is not just a DOM builder — it scales cleanly from a simple inline element to a full Single Page Application (SPA):

```text
1. Element
   └─ div("Hello World")
2. Component
   └─ function Header(title) { return header(h1(title)); }
3. Reactive State & Computed
   └─ const count = stateOf(0); const double = computed(() => count.value * 2);
4. Reactive Collections
   └─ const items = listOf(); items.push(...)
5. Lifecycle & Effects
   └─ onMount(() => ...); effect(() => ...);
6. Routing & Middleware
   └─ new Router(route('/', Home), middleware(AuthGuard, route('/admin', Admin)))
7. Session Storage
   └─ const session = new JetzSession(); Jetz.use(session);
8. Production Application
   └─ Jetz.mount(App, document.body);
```

---

## Application Features

### Router & Link Navigation

Jetz includes an integrated client-side SPA router:

```javascript
import { Jetz } from "@daevsoft/jetz";
import { Router, route, link, asLink, asBackLink, redirect } from "@daevsoft/jetz/router";
import { div, nav, main } from "@daevsoft/jetz/ui";

// Define view components
const HomeView = () => div("Welcome Home");
const AboutView = () => div("About Us");

// Configure router
const appRouter = new Router(
  route("/", HomeView),
  route("/about", AboutView)
);

// Install router into Jetz
Jetz.use(appRouter);

// Compose App Shell
function AppShell() {
  return main(
    nav(
      link("/", div("Home")),
      link("/about", div("About"))
    ),
    // Mount router viewport:
    Jetz.$route.browser()
  );
}

Jetz.mount(AppShell(), document.body);
```

#### Route SEO Metadata

Attach a `head` callback to a route to update the document title and metadata whenever that route is activated. Return one head element or an array of elements; Jetz removes the previously managed route elements while preserving unrelated tags already in `<head>`.

```javascript
import { Router, route } from "@daevsoft/jetz/router";
import { title, meta } from "@daevsoft/jetz/ui";

const appRouter = new Router(
  route("/", HomeView),
  route("/about", {
    component: AboutView,
    head: () => [
      title("About Jetz"),
      meta({
        name: "description",
        content: "Learn about the Jetz framework."
      })
    ]
  })
);
```

This keeps metadata current during client-side navigation. For search and social crawlers that need metadata in the initial HTML response, use server-side rendering or prerendering as well; client-side updates alone cannot add tags to the response already delivered by the server.

#### Dynamic Route Parameters

Use `:name` for a dynamic path segment. Captured values are URL-decoded and passed to the route component, middleware, and `head` callback. Exact static paths take precedence over dynamic matches.

```javascript
const router = new Router(
  route("/order/:orderId/message", {
    component: ({ orderId }) => div(`Messages for order ${orderId}`),
    head: ({ orderId }) => title(`Messages for order ${orderId}`)
  })
);

router.to("/order/A%2012/message"); // orderId is "A 12"
```

#### Nested Route Groups

Use `group()` to share a path prefix and middleware across nested routes. `route()` continues to define individual endpoints:

```javascript
import { Jetz } from "@daevsoft/jetz";
import { Router, group, route } from "@daevsoft/jetz/router";

const routes = [
  route("/", Home),
  group("/admin", {
    middlewares: AuthGuard,
    routes: [
      route("/", Dashboard),
      group("/users", {
        middlewares: [AdminGuard, RoleGuard],
        routes: [
          route("/", UserList),
          route("/:id", UserDetail)
        ]
      })
    ]
  })
];

const router = new Router(routes);
Jetz.use(router);
```

The nested paths resolve to `/admin`, `/admin/users`, and `/admin/users/:id`. Parent middleware runs before child middleware, so the user detail route runs `AuthGuard`, `AdminGuard`, then `RoleGuard`.

#### Hash Routing

Hash routing (`#/product`) works without any opt-in: a route-shaped fragment always wins over the pathname, so apps on static hosts without server rewrites stay navigable. Register routes as usual and navigate with a `#` target:

```javascript
const router = new Router(
  route("/", HomeView),
  route("/product", ProductView)
);

router.to("#/product"); // URL becomes /#/product, pathname stays /
```

Loading or typing `index.html#/product` (or `#/product/42` for dynamic segments) boots straight into that route, hash back/forward works through the same `hashchange` listener, and `router.to()` output keeps whichever addressing the navigation used. Plain in-page anchors (`#section`) are never treated as routes — they fall through to the pathname route.

#### Loading page data

A route may declare `load`. The router calls it before showing the page, and the component and `head()` receive the result as `data`. With [`defineApp`](#server-side-rendering--hydration) the same function also runs on the server.

```js
route('product/:id', {
    component: ({ id, data }) => h1(data.name),
    load: ({ params, fetch }) => fetch('/api/products/' + params.id).then(r => r.json())
});
```

`load` receives `{ params, url, fetch, request }`. Use that `fetch` for your own API: on the server it completes a relative address and forwards the visitor's cookie (from 1.7.0). `request` is `{ headers, cookies }` on the server and `null` in the browser.

> `load` and `defineApp` need Jetz 1.6.0 or newer.

#### Link Helpers

* `asLink("/path", params)`: Event modifier to navigate to a route on click.
* `asBackLink`: Triggers `history.back()` on click.
* `redirect("https://example.com")`: Programmatic full-page navigation.

---

### Route Middlewares

While a server renders, `this.request.cookies` holds the request's cookies, `HttpOnly` ones included (from 1.7.0). In the browser `this.request` is `null`:

```js
class Auth extends Middleware {
    next() {
        if (!this.request) return true;   // the API decides in the browser
        return this.request.cookies.sid ? true : this.redirect('/login');
    }
}
```

Protect routes with custom middlewares extending `Middleware`:

```javascript
import { Router, route } from "@daevsoft/jetz/router";
import { Middleware, middleware } from "@daevsoft/jetz/middleware";

class AuthGuard extends Middleware {
  next(params, _continue) {
    const isAuthenticated = Boolean(localStorage.getItem("token"));
    if (!isAuthenticated) {
      return this.deny("User is not authenticated");
    }
    return true; // Allow navigation
  }
}

class AdminGuard extends Middleware {
  next(params, _continue) {
    const user = JSON.parse(sessionStorage.getItem("user") || "null");
    if (user?.role !== "admin") {
      return this.deny("Administrator access is required");
    }
    return true;
  }
}

const router = new Router(
  route("/", HomeView),
  // Every guard must return true for navigation to proceed.
  middleware([AuthGuard, AdminGuard],
    route("/admin", AdminView)
  ),
  // Multiple routes can share one middleware too.
  middleware(AuthGuard,
    route("/dashboard", DashboardView),
    route("/settings", SettingsView)
  )
);
```

Middleware arrays run in order. Navigation stops at the first guard that denies it, so `/admin` requires both authentication and the administrator role.

---

### Session Storage (`JetzSession`, `sessionOf`)

Manage persistent browser session state backed by `sessionStorage`:

```javascript
import { Jetz } from "@daevsoft/jetz";
import { JetzSession, sessionOf } from "@daevsoft/jetz/session";

// 1. Create a managed session
const session = new JetzSession({ user: null, theme: "dark" });
Jetz.use(session); // Exposes Jetz.$session

// Property assignments on the data proxy persist automatically:
session.dataProxy.theme = "light";

// Explicit key-value methods:
session.set("user", { id: 1, name: "Alice" });
session.get("user");      // { id: 1, name: "Alice" }
session.has("user");      // true
session.destroy();        // Clear this store's data

// 2. Standalone reactive session proxy
// The second argument is its sessionStorage key (from 1.5.1); without one,
// stores share "app_session" and overwrite each other.
const localSession = sessionOf({ activeFilter: "all" }, "filters");
localSession.activeFilter = "completed"; // persisted
```

When the browser refuses storage — private mode, a sandboxed iframe — reads and
writes are skipped instead of throwing: the app runs on the values it was given
and simply loses them on reload. Route parameters passed between navigations
degrade the same way.

---

### Dispatcher Pattern

For applications requiring an explicit unidirectional data flow, Jetz includes `Dispatcher`:

```javascript
import { stateOf, Dispatcher } from "@daevsoft/jetz";
import { main, nav, ul, li } from "@daevsoft/jetz/ui";

const currentPage = stateOf("home");

const dispatcher = new Dispatcher(action => {
  switch (action) {
    case "NAV_HOME":
      currentPage.setState("home");
      break;
    case "NAV_ABOUT":
      currentPage.setState("about");
      break;
  }
});

const App = main(
  nav(
    ul(
      li("Home", { onclick: () => dispatcher.dispatch("NAV_HOME") }),
      li("About", { onclick: () => dispatcher.dispatch("NAV_ABOUT") })
    )
  ),
  currentPage
);
```

#### Subscriptions & named tokens

Each subscriber receives the dispatched `action` as its first argument. Define action-type constants upfront so every call to `dispatch()` is readable and self-documenting — the same mental model as Flux, Redux, or Pinia.

```javascript
import { Dispatcher, stateOf } from "@daevsoft/jetz";

const currentPage = stateOf("home");

// 1. Define action types as constants
const ACTIONS = {
  NAV_HOME:  "NAV_HOME",
  NAV_ABOUT: "NAV_ABOUT",
};

const d = new Dispatcher();

// Anonymous subscriber — receives every dispatched action
d.subscribe(action => console.log("logger:", action));

// Named subscriber (token "router") — guards by action type
const unsubRouter = d.subscribe("router", action => {
  if (action === ACTIONS.NAV_HOME)  currentPage.value = "home";
  if (action === ACTIONS.NAV_ABOUT) currentPage.value = "about";
});

// Dispatch a known, named action — readable and self-documenting
d.dispatch(ACTIONS.NAV_HOME);

unsubRouter(); // remove the "router" subscriber
```

> **Argument order**: `subscribe(handler, "token")` and `subscribe("token", handler)` are equivalent — pick whichever reads better in your store. The token stays optional; it's only needed for `waitFor()`.

#### Ordered fan-out

When you dispatch an action, every subscriber runs **in the order it was registered**. This is the fan-out: one dispatch reaches many independent store slices. Each slice checks the action type and decides whether to react.

```javascript
import { stateOf, Dispatcher } from "@daevsoft/jetz";

// 1. Shared action-type constants
const ACTIONS = { REFRESH: "REFRESH", CLEAR: "CLEAR" };

const users  = stateOf([]);
const orders = stateOf([]);
const log    = stateOf("idle");

const d = new Dispatcher();

// 2. Each subscriber = one store slice, guarded by action type
d.subscribe("users", action => {
  if (action === ACTIONS.REFRESH) users.value  = [{ id: 1, name: "Alice" }];
  if (action === ACTIONS.CLEAR)   users.value  = [];
});

d.subscribe("orders", action => {
  if (action === ACTIONS.REFRESH) orders.value = [{ id: 10, total: 99 }];
  if (action === ACTIONS.CLEAR)   orders.value = [];
});

d.subscribe("logger", action => {
  if (action === ACTIONS.REFRESH) log.value = "all stores refreshed";
  if (action === ACTIONS.CLEAR)   log.value = "all stores cleared";
});

// 3. One dispatch fans out to all three slices
d.dispatch(ACTIONS.REFRESH);

console.log(users.value);  // [{ id: 1, name: "Alice" }]
console.log(orders.value); // [{ id: 10, total: 99 }]
console.log(log.value);    // "all stores refreshed"
```

#### `waitFor()` — dependency ordering

`waitFor(token)` (or `waitFor([token1, token2])`) forces the named subscriber(s) to run **to completion** before the calling handler continues. Use it when a derived store must read already-updated data from another store in the same dispatch cycle.

```javascript
import { stateOf, Dispatcher } from "@daevsoft/jetz";

// 1. Action-type constants
const ACTIONS = { REFRESH: "REFRESH", CLEAR: "CLEAR" };

const users   = stateOf([]);
const orders  = stateOf([]);
const summary = stateOf("");

const d = new Dispatcher();

// 2. Store slices — registered AFTER "summary" in this example
d.subscribe("users", action => {
  if (action === ACTIONS.REFRESH) users.value  = [{ id: 1 }];
  if (action === ACTIONS.CLEAR)   users.value  = [];
});

d.subscribe("orders", action => {
  if (action === ACTIONS.REFRESH) orders.value = [{ id: 10 }];
  if (action === ACTIONS.CLEAR)   orders.value = [];
});

// 3. "summary" is registered FIRST, so without waitFor() it reads stale data.
//    waitFor() guarantees "users" and "orders" run before this handler continues.
d.subscribe("summary", action => {
  d.waitFor(["users", "orders"]); // force dependencies first
  if (action === ACTIONS.REFRESH)
    summary.value = `${users.value.length} user(s), ${orders.value.length} order(s)`;
  if (action === ACTIONS.CLEAR)
    summary.value = "cleared";
});

// 4. Dispatch — readable because the action name is a known constant
d.dispatch(ACTIONS.REFRESH);

console.log(summary.value); // "1 user(s), 1 order(s)"
```

> **Notes**
> - `waitFor()` is a **no-op** when called outside a `dispatch()` call.
> - Circular `waitFor()` chains are safe — each handler runs at most once per dispatch.
> - Calling `waitFor()` on an unknown token is silently ignored.

#### Passing payload with `dispatch()`

`dispatch(action, payload)` forwards any value as the **second argument** to every subscriber. Use a plain object so you can add fields without changing the call sites.

```javascript
import { stateOf, listOf, Dispatcher } from "@daevsoft/jetz";

const ACTIONS = { ADD: "ADD", REMOVE: "REMOVE" };

const todos = listOf();
const d = new Dispatcher();

// Subscriber receives (action, payload) — destructure freely
d.subscribe("todos", (action, payload) => {
  if (action === ACTIONS.ADD && payload.title.trim())
    todos.push({ id: Date.now(), title: payload.title.trim() });

  if (action === ACTIONS.REMOVE)
    todos.remove(todos.find(t => t.id === payload.id)[0]);
});

// Pass payload as the second argument
d.dispatch(ACTIONS.ADD,    { title: "Write docs" });
d.dispatch(ACTIONS.REMOVE, { id: 1234567890 });
```

> **Multiple args**: `dispatch(action, a, b, c)` → `handler(action, a, b, c)`.  
> Any extra arguments after `action` are spread into the handler — object payloads are recommended for readability.

#### Global store pattern

The Dispatcher becomes *global state* when the store lives in its own module: the module body runs once, so every file that imports it shares the same `Dispatcher` and State instances. Any component can dispatch actions, and every place that renders the state updates automatically — no events, no prop drilling, no globals on `window`. A shopping cart is the classic case:

```javascript
// store/cartStore.js — created once, shared by every importer
import { Dispatcher, computed, listOf } from "@daevsoft/jetz";

export const CART = { ADD: "cart/add", REMOVE: "cart/remove" };

export const cart = listOf();
export const cartCount = computed(() => cart.size);
export const cartStore = new Dispatcher();

cartStore.subscribe("cart", (action, payload) => {
  if (action === CART.ADD)
    cart.push({ id: Date.now(), title: payload.title, price: payload.price });
  if (action === CART.REMOVE) {
    const item = cart.find(i => i.id === payload.id)[0];
    if (item) cart.remove(item);
  }
});
```

```javascript
// product-card.js — far away from the cart panel, same store
import { CART, cartStore } from "./store/cartStore.js";
import { button } from "@daevsoft/jetz/ui";

button("Add coffee", {
  onclick: () => cartStore.dispatch(CART.ADD, { title: "Coffee", price: 4.5 })
});

// header.js — renders the same shared state
import { cartCount } from "./store/cartStore.js";
import { p } from "@daevsoft/jetz/ui";

p("Cart (", cartCount, ")");
```

> **See it live**: the [Global state with Dispatcher](https://jetz.vercel.app/docs/global-state) docs page walks through the complete pattern step by step — action names, store slices, a `waitFor()`-ordered receipt, and an interactive demo.

---

### Script & Raw HTML Injection

```javascript
import { addScript, html } from "@daevsoft/jetz";
import { div } from "@daevsoft/jetz/ui";

// Dynamically load an external script with callback
addScript("https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js", {
  async: true,
  onload: () => console.log("Confetti library loaded!")
});

// Insert an HTML string as elements. Nothing is sanitised: only use HTML you trust
const RawBox = div(html("<strong>Formatted HTML snippet</strong>"));
```

---

### Prototype Extensions & Array Helpers

Jetz provides convenient lightweight utility extensions:

```javascript
import { range, flatMap, createList } from "@daevsoft/jetz";

range(1, 4);                     // [1, 2, 3, 4]
flatMap([1, [2, [3]], 4]);       // [1, 2, 3, 4]
createList(3, i => `Item ${i}`); // ['Item 0', 'Item 1', 'Item 2']

// Extended prototypes:
[10, 20, 30].last();             // 30
[10, 20, 30].take(2);            // [10, 20]
(3).range(6);                    // [3, 4, 5, 6]
document.querySelectorAll("li").last(); // Last matched DOM node
```

---

### Unsafe URL Blocking

A URL you did not write can still reach an attribute — data from an API, a
stored value, user-generated content. Jetz neutralises the script-bearing
schemes before they can execute:

```javascript
a({ href: "javascript:alert(1)" }, "Link");
// renders <a href="about:blank#blocked"> and warns in the console
```

The check covers `javascript:`, `vbscript:` and `data:text/html` on the
attributes a browser can navigate to or load: `href`, `src`, `action`,
`formaction`, `xlink:href`, `poster`, `background`, `cite`, `data` and `ping`.
Control characters and whitespace are stripped before the scheme is matched, so
`java\tscript:` and `javascript :alert(1)` are caught too. Reactive bindings,
`addAttr()` and the `href(...)` helper go through the same path — a state that
later receives an unsafe URL is blocked when it writes.

Two deliberate exceptions:

* Inert placeholders (`javascript:`, `javascript:;`, `javascript:void(0)`) stay
  as written — they are common in existing markup and run nothing.
* `href="javascript:…"` built from a **trusted** literal is still yours to opt
  into, one flag for the whole app:

```javascript
Jetz.allowUnsafeUrls = true; // stop blocking; attributes are written verbatim
```

The same guard covers `redirect()` in the router — a script-bearing target is
refused with a console warning instead of running in the page — and the flag
switches both off. Boolean and `null` attribute values are passed through
untouched.

#### Handlers are listeners, never inline markup

An `on*` key on an element is a **listener**, and only a function becomes one:

```javascript
button("Save", { onclick: () => save() });   // addEventListener("click", …)
div({ onclick: "doEvil()" });                // ignored — nothing is written
```

A string is never compiled into an inline handler, so data from an API or a form
cannot execute in the page, and the app needs no `unsafe-inline` CSP allowance.
Reactive attribute values are excluded from the same path: a `State` or callback
assigned to `on*` is dropped rather than stringified. Function handlers bind to
the element and are detached automatically when the element's view is released.

`addScript()` follows the same rule for its options: any `on*` function
(`onload`, `onerror`, …) is attached as a one-time listener.

```javascript
addScript("/vendor/chart.js", {
  async: true,
  onload: () => buildChart(),
  onerror: () => console.warn("chart.js unavailable"),
});
```

---

### Error Handling & Diagnostics

What happens to an error depends on **when** it is thrown.

| Where it is thrown | What happens |
|---|---|
| A component, `render()`, `computed()` or `loop()` row during the first render | `mount()` throws and **nothing is shown**, unless an `errorBoundary()` contains it. |
| A `computed()`, `effect()`, reactive attribute, `watch()` or subscriber on a later change | Reported to `Jetz.errorHandler`; the page keeps its previous content. |
| A new `loop()` row or `ifElse()` branch on a later change | Thrown from the line that wrote the state. The row or branch is missing. A failing branch can throw again on later, unrelated writes. |
| `onMount()` | Thrown from `mount()`; the elements stay on the page. |
| An event handler (`onclick`, …) | An ordinary browser error. Jetz does not catch it. |
| `renderToString()` | Thrown to the caller. Use `try`/`catch` and answer with status 500. |
| `Jetz.hydrate()` | Thrown. The server's HTML stays visible but is not interactive. |

#### Error boundaries

`errorBoundary(component, fallback)` renders `component`. If building or first rendering it throws, `fallback(error)` takes its place and the rest of the page carries on.

```javascript
import { Jetz, errorBoundary } from "@daevsoft/jetz";
import { div, p } from "@daevsoft/jetz/ui";

const Profile = () => {
  const user = undefined;
  return p(user.name); // throws
};

Jetz.mount(div(
  p("Header"),
  errorBoundary(Profile, error => p("This part failed to load."))
), "#app"); // the header still shows
```

- Pass the component itself (`Profile`, or `() => Profile(props)`), not the result of calling it.
- It covers everything rendered inside: nested components, `computed()`, `loop()` rows, `ifElse()` branches and `bind` mistakes.
- Without a `fallback` nothing is shown.
- The error goes to `Jetz.reportError()` with `info.source` set to `"errorBoundary"` and `info.component` to the function or class name.
- It works in `renderToString()` too, where `onError` receives the error and the status stays `200`.
- It does **not** cover event handlers, `onMount()` or later updates. To protect rows or branches added later, put the boundary inside them:

```javascript
import { errorBoundary, listOf, loop } from "@daevsoft/jetz";
import { li, ul } from "@daevsoft/jetz/ui";

const users = listOf({ id: 1, name: "Ana" });
const Row = user => li(user.name.toUpperCase());

const UserList = () => ul(
  loop(users, user => user.id, user => errorBoundary(() => Row(user), () => li("Unreadable user")))
);
```

#### Finding the line

Errors keep their JavaScript stack, so the first frame in your own file is the line that threw. In a browser bundle that needs **source maps**: enable them in your bundler (Rspack: `devtool: "source-map"`), otherwise the stack points into the minified file. On the server no map is needed for unbundled code.

Setting `Jetz.devtools = true` also records where each element was created, which `bind` errors quote. It captures a stack per element, so leave it off in production.

#### Reporting

Errors that Jetz catches go to `Jetz.reportError()`, which by default prints to `console.error`. Assign a
handler once to route them into your own logging:

```javascript
import { Jetz } from "@daevsoft/jetz";

Jetz.errorHandler = (error, info) => {
  myTracker.capture(error, { tags: { source: info.source } });
};
```

The handler does not receive errors that are thrown (rendering outside a boundary, hydration, event handlers); catch those yourself or listen to `window.onerror`.

`info.source` names the Jetz path that caught it (`"state subscriber"`, `"effect cleanup"`,
`"watch cleanup"`, …). Anything you catch yourself can be forwarded through the
same sink:

```javascript
try {
  await loadPreferences();
} catch (error) {
  Jetz.reportError(error, { source: "bootstrap" });
}
```

A `Dispatcher` fan-out is isolated per subscriber — one broken store cannot abort
the dispatch or take the others down. It reports through its own hook, which
receives the action and the token:

```javascript
const store = new Dispatcher();
store.onError = (error, action, token) => console.error(token, action, error);
```

Two read-only counters help you prove a page released what it created. Neither
retains anything, so reading them cannot keep a component alive:

```javascript
Jetz.liveLifecycles;   // component lifecycles still tracked
filter.subscriberCount; // bindings still attached to one State
```

For a stream of *what* the framework is doing, `Jetz.observeDevtools()` is the
channel `JetzDevtools` itself is built on. It emits element and component events
(`create`, `attach`, `render`, `component`, `lifecycle` with its `stage`,
`dispose`) and costs nothing until a listener is installed:

```javascript
const stopObserving = Jetz.observeDevtools(event => {
  if (event.type === "lifecycle" && event.stage === "destroy") {
    console.log("destroyed", event.element.tagName);
  }
});

stopObserving();
```

---

### Server-Side Rendering & Hydration

Render the same components to HTML on the server, then let the browser take over that HTML. Visitors and search engines see the content before any JavaScript runs.

> Server rendering needs Jetz 1.5.0 or newer.

#### Quick way: one file with `ssr: true`

```js
// app.js, used by both the server and the browser
import { div, h1 } from '@daevsoft/jetz/ui';
import { route } from '@daevsoft/jetz/router';
import { defineApp } from '@daevsoft/jetz/ssr';

export default defineApp({
    ssr: true,
    routes: [
        route('/', () => h1('Home')),
        route('product/:id', {
            component: ({ id, data }) => div(h1(data.name)),
            load: ({ params }) => fetch('https://api.example.com/products/' + params.id).then(r => r.json())
        })
    ]
});
```

```bash
npm install @daevsoft/jetz jsdom
npx jetz-ssr app.js --port 3000
```

This needs Jetz 1.6.0 or newer. No bundler is needed: the browser loads your modules directly. Set `"type": "module"` in `package.json`.

Optional settings for the page, all on `defineApp`:

```js
export default defineApp({
    ssr: true,
    title: 'My shop',          // pages whose route sets no title
    icon: '/icon.png',         // from public/
    meta: { description: 'Fresh fruit', 'og:title': 'My shop' },
    lang: 'id',                // default: 'en'
    routes
});
```

These four build the default page; with your own `template`, write them there.

- `load()` runs on the server for the first page and in the browser on navigation. It is sent to the browser, so keep secrets and database queries behind an API.
- A route with `ssr: false` is rendered in the browser only.
- Keep sessions in an `HttpOnly` cookie. The `fetch` given to `load()` sends it from the server to this app's own address, or to the `origin` you set on `createHandler()` (`ORIGIN` or `--origin` for `jetz-ssr`), and nowhere else. Such pages are sent with `cache-control: private, no-store`. Behind HTTPS in Node itself, set `origin`.
- What `load()` returns is written into the HTML: never return tokens or API keys.
- Routes, middleware and `group()` work as usual. Pass `shell: App` to keep your own frame, and `notFound` for unknown paths.
- On a route with `load`, a path parameter named `data` is replaced by the loaded data.
- Hash URLs (`#/…`) are not rendered on the server, and there is no hot reload.
- The browser gets the files `app.js` imports by relative path, plus `public/`. Other npm packages, CSS imports and TypeScript need your own bundler; the manual steps below cover that.
- `createHandler()` from `@daevsoft/jetz/ssr/server` plugs the same rendering into your own Node server.

The manual setup gives you full control:

#### 1. Install

The server needs a DOM, which comes from `jsdom` (an optional peer dependency). This tutorial bundles the client with `esbuild`.

```bash
npm install @daevsoft/jetz jsdom
npm install --save-dev esbuild
```

Set `"type": "module"` in your `package.json`.

#### 2. Write the app (`app.js`)

The server and the browser import the same file.

```javascript
import { clientOnly, listOf, loop, stateOf } from '@daevsoft/jetz';
import { button, div, h1, li, p, ul } from '@daevsoft/jetz/ui';

export function App(data) {
    // create state inside the function, so two requests never share it
    const count = stateOf(0);
    const items = listOf(...data.items);

    return div(
        h1(data.title),
        ul(loop(items, item => li(item))),
        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count),
        clientOnly(
            () => p('Window width: ', String(window.innerWidth)),
            () => p('Measuring…')
        )
    );
}
```

#### 3. Render on the server (`server.js`)

```javascript
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { renderToString, serialize } from '@daevsoft/jetz/server';
import { App } from './app.js';

createServer(async (req, res) => {
    if (req.url === '/client.js') {
        res.setHeader('content-type', 'text/javascript');
        return res.end(await readFile('public/client.js'));
    }

    const data = { title: 'Fruit', items: ['Apple', 'Mango'] };
    let page;
    try {
        page = renderToString(App, { data, hydratable: true });
    } catch (error) {
        // a component that throws must not crash the server
        console.error(error);
        res.statusCode = 500;
        return res.end('Something went wrong');
    }
    const { html, head } = page;

    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(`<!doctype html>
<html>
<head><meta charset="utf-8">${head}</head>
<body>
<div id="app">${html}</div>
<script type="application/json" id="jetz-data">${serialize(data)}</script>
<script type="module" src="/client.js"></script>
</body>
</html>`);
}).listen(3000, () => console.log('http://localhost:3000'));
```

Load your data **before** calling `renderToString()`: rendering is synchronous. Always embed data with `serialize()`, which is safe inside a `<script>` element, unlike `JSON.stringify()`.

#### 4. Hydrate in the browser (`client.js`)

```javascript
import { Jetz } from '@daevsoft/jetz';
import { App } from './app.js';

const data = JSON.parse(document.getElementById('jetz-data').textContent);

Jetz.hydrate(() => App(data), '#app', {
    onMismatch: info => console.warn('hydration mismatch', info)
});
```

`hydrate()` keeps the server's elements and attaches events and state to them. On an empty container it behaves like `mount()`.

#### 5. Run it

```bash
npx esbuild client.js --bundle --format=esm --outfile=public/client.js
node server.js
```

#### Browser-only code

| Need | Use |
|---|---|
| Content that only makes sense in the browser | `clientOnly(render, fallback)` |
| Code that touches the DOM or starts timers | `onMount()`, which never runs on the server |
| A check inside a component | `isServer` |

`isServer` is `true` only while a render is running, so read it inside a component, not at the top of a module. `rememberOf()` and sessions use their default values on the server. `effect()` does run there.

If a module touches `document` as it is imported, call `installDom()` first and load the app with `await import()`.

#### With the router

Pass a function that returns a new router, plus the requested URL.

```javascript
// routes.js, imported by both sides
import { Jetz } from '@daevsoft/jetz';
import { Router, route } from '@daevsoft/jetz/router';
import { main, p } from '@daevsoft/jetz/ui';

export const createRouter = () => new Router(
    route('/', () => p('Home')),
    route('/about', () => p('About'))
);
export const Shell = () => main(Jetz.$route.browser());
```

```javascript
// server
const { html, head, status, redirect } = renderToString(Shell, {
    url: req.url,
    router: createRouter,
    hydratable: true
});
if (redirect) {
    res.writeHead(status, { location: redirect });
    return res.end();
}
res.statusCode = status; // 200, 403 or 404
```

```javascript
// client
Jetz.use(createRouter());
Jetz.hydrate(Shell, '#app');
```

#### Static prerendering

No server is needed for pages whose content is known at build time. `renderDocument()` places a render into your built `index.html`.

```javascript
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderDocument, renderToString } from '@daevsoft/jetz/server';
import { Shell, createRouter } from './routes.js';

const template = await readFile('dist/index.html', 'utf8');
for (const url of ['/', '/about']) {
    const result = renderToString(Shell, { url, router: createRouter, hydratable: true });
    await mkdir(`dist${url}`, { recursive: true });
    await writeFile(`dist${url}/index.html`, renderDocument(template, result));
}
```

The documentation site is built this way; see [`scripts/prerender.mjs`](https://github.com/devarofi/jetz/blob/main/scripts/prerender.mjs).

#### Keeping hydration clean

- Render the same structure on both sides. Where the structure differs, Jetz creates the rest anew and reports the first difference to `onMismatch`.
- Text and `class` differences are not reported: the client value wins.
- Write HTML the browser will not rewrite: put `tr` inside `tbody`, and never put a `div` inside a `p`.
- Input a visitor typed before hydration is kept.

---

## Jetz DevTools

`JetzDevtools` is an opt-in development plugin. It renders a small toggle and
Shadow DOM panel with the observed Jetz element/component tree, keyed list
items, element highlighting, and uncaught error/unhandled rejection details.
Captured errors are also written to the console without suppressing the
browser's normal error reporting.

Install it before mounting the app:

```javascript
import { Jetz } from "@daevsoft/jetz";
import { JetzDevtools } from "@daevsoft/jetz/devtools";

Jetz.use(new JetzDevtools());
Jetz.mount(App, "#app");
```

The panel activates only when the page URL has `?jetz-devtools`, for example `/?jetz-devtools`. Without it, registering the plugin does nothing.

Install the plugin only in development builds. Developer-source locations in
error stacks depend on source maps being enabled by the consuming build. Set
`Component.displayName` when a stable component label is needed in a minified
build.

The inspector observes Jetz elements and component lifecycle events; it is not
a browser-DOM inspector. It does not evaluate or edit application state.

---

## Real-World Example: Calculator

State, a keyed list, and inline styles in one small app. The [Calculator Demo](https://github.com/devarofi/jetz/blob/main/src/components/calculator/calculator.js) is a fuller version.

```javascript
import { Jetz, stateOf, listOf, loop } from "@daevsoft/jetz";
import { div, h1, button, span, style } from "@daevsoft/jetz/ui";

// 1. Reactive state and history
const display = stateOf("0");
const history = listOf();
let nextId = 1;

function press(key) {
  display.value = display.value === "0" ? key : display.value + key;
}

function clearAll() {
  display.value = "0";
}

// adds up "12+3+4" without eval()
function evaluate() {
  const expr = display.value;
  const result = String(expr.split("+").reduce((sum, part) => sum + Number(part), 0));
  history.push({ id: nextId++, expr, result });
  display.value = result;
}

// 2. Composable UI tree
export function CalculatorApp() {
  const key = label => button(label, { onclick: () => press(label) });

  return div(
    style`max-width: 380px; margin: 40px auto; font-family: sans-serif;`,
    h1("Jetz Calculator"),

    // the screen follows `display`
    div(style`background: #1e293b; color: #fff; font-size: 32px; padding: 16px; text-align: right;`, display),

    div(
      style`display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 12px;`,
      key("7"), key("8"), key("9"), button("C", { onclick: clearAll }),
      key("4"), key("5"), key("6"), key("+"),
      key("1"), key("2"), key("3"), button("=", { onclick: evaluate }),
      key("0")
    ),

    div(
      span("History:"),
      loop(history, item => item.id, item => div(span(`${item.expr} = `), span(item.result)))
    )
  );
}

Jetz.mount(CalculatorApp, "#app");
```

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────┐
│                       Jetz Application                      │
└──────────────────────────────┬──────────────────────────────┘
                               │
       ┌───────────────────────┼───────────────────────┐
       ▼                       ▼                       ▼
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│  Components  │       │   Reactive   │       │  App Layer   │
│  & Elements  │       │    Engine    │       │              │
├──────────────┤       ├──────────────┤       ├──────────────┤
│ • div, p, ...│       │ • stateOf    │       │ • Router     │
│ • Component  │       │ • computed   │       │ • Middleware │
│ • Lifecycle  │       │ • effect     │       │ • Session    │
│ • Binding    │       │ • listOf     │       │ • Dispatcher │
│ • JetzElement│       │ • loop       │       │ • Plugins    │
│ • disposeBind│       │ • rowOf      │       │              │
└──────┬───────┘       └──────┬───────┘       └──────┬───────┘
       │                      │                      │
       └──────────────────────┼──────────────────────┘
                              ▼
                 ┌─────────────────────────┐
                 │    Direct DOM Render    │
                 │ (No Virtual DOM Diffing)│
                 └─────────────────────────┘
```

---

## API Quick Reference

### State & Reactivity
* [`stateOf(initialValue)`](#3-reactive-state-stateof-rememberof): Create reactive single value.
* [`rememberOf(key, initialValue)`](#3-reactive-state-stateof-rememberof): Reactive value persisted in `localStorage`.
* [`computed(fn)`](#4-computed-state-computed): Auto-tracked derived state.
* [`effect(fn)`](#5-side-effects-effect): Auto-tracked imperative effect (returns `dispose`; a returned function is that run's cleanup).
* [`watch(source, fn, options)`](#14-explicit-watchers-watch-untrack): Watch one source for `(newValue, oldValue)`, with `onCleanup`, `immediate` and `once`.
* [`untrack(fn)`](#14-explicit-watchers-watch-untrack): Read states inside `fn` without subscribing to them.
* [`state.peek()` / `state.getValue()`](#reading-without-subscribing): Untracked read of a single state.
* [`batch(fn)`](#batching-state-updates): Coalesce state notifications and reactive updates until the callback finishes.
* [`listen(callback)`](#11-reactive-listeners-listen): Reactive inline listener attached to element.
* [`css(...)`](#reactive-classes): Class attribute; the function form `css(() => …)` re-evaluates on state change.
* [`style(...)`](#reactive-styles): Style attribute from an object or a `style\`…\`` css block; interpolations stay reactive.
* [`shallowStateOf(object)`](#shallow-row-state-shallowstateof-rowof): Row-level record with one shared version signal.
* [`rowOf(object)`](#shallow-row-state-shallowstateof-rowof): Alias of `shallowStateOf()` tuned for table records.
* [`rawOf(row)`](#untracked-pipeline-reads-rawof): Untracked read of a shallow row's plain data.
* [`touchRow(row)`](#untracked-pipeline-reads-rawof): Manually bump a shallow row's version.
* [`lazy(fn)`](#lazy-signals-lazy): Deferred signal — initializer runs only on first `.value` read.
* [`defer(taskFn, options)`](#13-deferred-tasks-defer): Run a mutation after the next paint, with an optional loading indicator.

### Collections & Reconciliation
* [`listOf(...items)`](#6-reactive-collections-listof-sequenceof): Reactive array with helper mutation methods.
* [`sequenceOf(...items)`](#6-reactive-collections-listof-sequenceof): Reactive list in which equal values stay separate items.
* [`loop(list, keyFn, renderFn)`](#7-keyed-list-reconciliation-loop): Key-reconciled list rendering.
* [`list.transform(fn)`, `replaceAt()`, `updateAt()`](#complete-liststate-api): In-place item swaps that re-render keyed views.
* [`element.disposeBindings()`](#manual-cleanup-disposebindings): Release every reactive binding of an element and its subtree.

### Conditional Rendering
* [`_if(conditionFn)`](#8-conditional-rendering-_if-_elseif-_else-ifelse): Conditional branch render.
* [`_show(conditionFn)`](#8-conditional-rendering-_if-_elseif-_else-ifelse): Alias of `_if`.
* [`_elseif(conditionFn)`](#8-conditional-rendering-_if-_elseif-_else-ifelse): Alternate conditional branch.
* [`_else`](#8-conditional-rendering-_if-_elseif-_else-ifelse): Default branch.
* [`ifElse(cond, trueFn, falseFn)`](#8-conditional-rendering-_if-_elseif-_else-ifelse): Inline two-way conditional.

### Component & Lifecycle
* [`Component`](#2-components-functions--classes): Base class for OOP-style components.
* [`onCreate(fn)`](#9-component-lifecycle): Runs before initial render.
* [`onMount(fn)`](#9-component-lifecycle): Runs after DOM attachment.
* [`onUpdate(fn)`](#9-component-lifecycle): Runs on subsequent state changes.
* [`onDestroy(fn)`](#9-component-lifecycle): Runs on DOM removal.

### Routing & Session
* [`Router`, `route`](#router--link-navigation): Dynamic SPA client routing.
* [`link`, `asLink`, `asBackLink`](#router--link-navigation): Route navigation helpers.
* [`Middleware`, `middleware`](#route-middlewares): Navigation guards.
* [`JetzSession`, `sessionOf`](#session-storage-jetzsession-sessionof): Session store.
* [`Dispatcher`](#dispatcher-pattern): Action dispatcher with subscriptions, ordered fan-out, and `waitFor()` dependencies.
* [`JetzDevtools`](#jetz-devtools): Opt-in Shadow DOM inspector for the element/component tree and runtime errors.

### Application & Utilities
* [`Jetz.mount(App, container)`](#quick-start): Mount application to DOM.
* [`errorBoundary(component, fallback)`](#error-handling--diagnostics): Show a fallback where rendering fails.
* [`Jetz.hydrate(App, container)`](#server-side-rendering--hydration): Take over server-rendered HTML.
* [`defineApp`, `serve`, `createHandler`](#server-side-rendering--hydration): One-file server rendering, from `@daevsoft/jetz/ssr` and `@daevsoft/jetz/ssr/server`.
* [`renderToString`, `renderDocument`, `serialize`](#server-side-rendering--hydration): Server rendering, from `@daevsoft/jetz/server`.
* [`isServer`, `clientOnly`](#browser-only-code): Separate browser-only code.
* [`Jetz.unmount(container)`](#12-dom-utilities--helper-methods): Cleanly teardown mounted elements.
* [`Jetz.style(cssString)`](#quick-start): Inject dynamic `<style>` rules.
* [`Jetz.use(plugin)`](#router--link-navigation): Install plugin (e.g. Router, Session).
* [`Jetz.errorHandler`, `Jetz.reportError(error, info)`](#error-handling--diagnostics): Central sink for the errors Jetz catches.
* [`Jetz.allowUnsafeUrls`](#unsafe-url-blocking): Opt out of blocking `javascript:` / `vbscript:` / `data:text/html` attribute URLs.
* [`Jetz.observeDevtools(listener)`](#error-handling--diagnostics): Subscribe to element and component events; returns an unsubscribe function.
* [`Jetz.liveLifecycles`, `state.subscriberCount`](#error-handling--diagnostics): Read-only teardown diagnostics.
* [`find(selector)`, `findAll(selector)`](#12-dom-utilities--helper-methods): DOM query helpers.
* [`JetzBindingError`](#when-a-binding-fails): Diagnostic error for invalid `bind` targets.
* [`html(content)`, `addScript(src, options)`](#script--raw-html-injection): Wrap raw HTML or load an external script.
* [`on*` attributes](#handlers-are-listeners-never-inline-markup): Functions become listeners; strings are never compiled into inline handlers.
* [`range`, `flatMap`, `createList`](#prototype-extensions--array-helpers): Array construction and flattening helpers.
* [`Array.last()`, `Array.take()`, `Number.range()`, `NodeList.last()`](#prototype-extensions--array-helpers): Convenience prototype helpers.

---

## Testing

The repository has a unit suite and three browser suites:

```bash
# 1. Fast unit suite (Vitest + jsdom)
pnpm test:unit

# 2. Browser smoke suite (Puppeteer / real Chrome & Edge)
pnpm test:smoke

# 3. Built pages assertion suite (Rspack bundle verification)
pnpm test:pages

# The three above together:
pnpm test

# Memory retention (Puppeteer)
pnpm test:memory
```

---

## Development & Build

This repository is organized as a workspace with fast builds powered by [Rspack](https://rspack.dev):

```bash
# Install dependencies
pnpm install

# Watch mode for active development
pnpm watch

# Start local development server
pnpm start

# Create optimized production build
pnpm build
```

---

## Publishing

The shippable npm package is located under `packages/jetz`:

```bash
cd packages/jetz

# Check that the type declarations cover every export
npm run check-exports

# Publish package
npm publish --access public
```

---

## License & Community

Jetz is open-source software licensed under the [ISC License](https://github.com/devarofi/jetz/blob/main/LICENSE).

* **Repository:** [https://github.com/devarofi/jetz](https://github.com/devarofi/jetz)
* **Author:** [@daevsoft](https://github.com/devarofi)
* **Issues & Feedback:** [GitHub Issues](https://github.com/devarofi/jetz/issues)

If you find Jetz helpful, please give the repository a ⭐ on GitHub!
