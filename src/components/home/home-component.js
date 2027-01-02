import { link } from "../../lib/jetz-router.js";
import { computed, html, ifElse, listOf, loop, stateOf, _else, _if, isServer } from "../../lib/jetz.js";
import { storedTheme, THEME_DARK, THEME_LIGHT } from "../../theme.js";

import {
    a,
    alt,
    article,
    button,
    code,
    css,
    details,
    div,
    footer,
    h1,
    h2,
    h3,
    header,
    img,
    li,
    main,
    meta as headMeta,
    nav,
    p,
    pre,
    section,
    small,
    span,
    src,
    strong,
    summary,
    table,
    tbody,
    td,
    th,
    thead,
    tr,
    ul,
    width
} from "../../lib/jetz-ui.js";

import { BENCHMARK } from './benchmark-data.js';
import logo from '../../../public/img/logo/small.png';
import '../../../public/css/style.css';

// Prism core plus the JavaScript grammar, shared with every other page through
// `src/prism.js`, which also switches off the automatic document sweep.
import { Prism } from "../../prism.js";


// The theme is shared with every other page through `src/theme.js`: one
// remembered signal behind one class on <html>, applied at import time.


export function Home() {

    const activeTab = stateOf('state');

    // Live state behind the "Learn by doing" split previews. One signal set
    // per tab so every panel has a real widget, not a screenshot: the states
    // live here (not inside the panel builders) so switching tabs never
    // resets the demo the visitor already touched.
    const demoCount = stateOf(0);
    const demoUser = stateOf({ name: 'Daev', email: 'hello@example.com' });
    const demoMessage = stateOf('Ready');
    const demoTasks = listOf('Read the docs', 'Build a demo');
    const demoOnline = stateOf(false);
    const demoRoute = stateOf('/');

    // which benchmark metric the chart is currently showing. The panels read it
    // to decide which one renders, so it is the only state the chart needs.
    const chartMetric = stateOf('select');


    // -------------------------------------------------------------------------
    // Scroll reveal
    //
    // Blocks marked `.jetz-reveal` fade in and slide up as they reach the
    // viewport. The class that actually hides them lives on <html> and is only
    // added once the observer is live, so nothing on the page is ever invisible
    // unless we are certain we can show it again.
    //
    // This deliberately does not use onMount()/onDestroy(). The router resolves
    // a route by calling its component directly and storing the finished
    // element in a State, so a routed component never runs inside a lifecycle
    // context and those hooks are warned about and dropped. The element lands
    // in the document a frame after this body returns, so the setup waits for
    // the node to exist instead of guessing with a timer.
    // -------------------------------------------------------------------------

    const REVEAL_FRAME_BUDGET = 300;

    let revealObserver = null;

    const startReveal = () => {
        const targets = document.querySelectorAll(
            '#welcome-page .jetz-reveal, #welcome-page .jetz-chart-panel'
        );

        // still not in the document: let the caller try again next frame
        if (!targets.length) return false;

        // Without an observer nothing could ever un-hide these blocks, and a
        // visitor who asked for reduced motion did not sign up for a slide.
        // Both cases show the content immediately.
        if (typeof IntersectionObserver === 'undefined'
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            targets.forEach(target => target.classList.add('is-visible'));
            return true;
        }

        document.documentElement.classList.add('jetz-has-reveal');

        // a previous visit to this route leaves its observer behind
        revealObserver?.disconnect();

        revealObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                // the chart panel is not a reveal target, but arriving at it is
                // exactly when its bars should draw themselves in
                entry.target.classList.add(
                    entry.target.classList.contains('jetz-chart-panel')
                        ? 'is-grown'
                        : 'is-visible'
                );
                // one-shot: a block that has already arrived stays put
                revealObserver.unobserve(entry.target);
            });
        }, {
            // trigger slightly before the block is fully on screen, so the
            // movement has finished by the time the visitor starts reading
            rootMargin: '0px 0px -10% 0px',
            threshold: 0.05
        });

        targets.forEach(target => revealObserver.observe(target));

        return true;
    };

    // The budget is a safety net, not a delay: it only matters if this route is
    // somehow never attached, and giving up simply leaves the page unanimated
    // and fully visible.
    const awaitReveal = framesLeft => {
        if (framesLeft <= 0 || startReveal()) return;
        requestAnimationFrame(() => awaitReveal(framesLeft - 1));
    };

    // only a browser has something to reveal; the prerender runs this body too
    if (!isServer) requestAnimationFrame(() => awaitReveal(REVEAL_FRAME_BUDGET));


    // -------------------------------------------------------------------------
    // Code examples
    // -------------------------------------------------------------------------

    const examples = {
        state: {
            label: 'State',
            title: 'Reactive state without ceremony',
            description: 'Create state with one line and update it directly.',
            code:
                `import { stateOf } from "@daevsoft/jetz";
import { button } from "@daevsoft/jetz/ui";

const count = stateOf(0);

button(
    {
        onclick() {
            count.value++;
        }
    },
    "Clicked ",
    count,
    " times"
);`
        },

        components: {
            label: 'Components',
            title: 'Components are just functions',
            description: 'No special class, file format, or template syntax.',
            code:
                `const UserCard = user => div(
    css\`user-card\`,

    strong(user.name),

    span(
        user.email
    )
);

const App = () => div(
    UserCard({
        name: "Daev",
        email: "hello@example.com"
    })
);`
        },

        routing: {
            label: 'Routing',
            title: 'Simple client-side routing',
            description: 'Define pages with familiar JavaScript.',
            code:
                `import { Jetz } from "@daevsoft/jetz";
import { Router, route } from "@daevsoft/jetz/router";

const router = new Router([
    route("/", Home),
    route("/docs", Docs),
    route("/about", About)
]);

Jetz.use(router);`
        },

        events: {
            label: 'Events',
            title: 'Events stay close to your UI',
            description: 'Handle interaction exactly where it happens.',
            code:
                `const message = stateOf("Ready");

button(
    {
        onclick() {
            message.value = "Triggered";
        }
    },
    "Run action"
);

div(
    "Status: ",
    message
);`
        },

        lists: {
            label: 'Lists',
            title: 'Lists that update themselves',
            description: 'Push, remove, or replace items; looped views follow.',
            code:
                `import { listOf, loop } from "@daevsoft/jetz";
import { button, li, ul } from "@daevsoft/jetz/ui";

const tasks = listOf("Read the docs", "Build a demo");

ul(
    loop(tasks, task => li(task))
);

button(
    {
        onclick() {
            tasks.push("Ship it");
        }
    },
    "Add a task"
);`
        },

        conditional: {
            label: 'Conditional',
            title: 'Render only the active branch',
            description: 'Declarative branches without wrapper elements.',
            code:
                `import { _else, _if, stateOf } from "@daevsoft/jetz";
import { button, div, p } from "@daevsoft/jetz/ui";

const online = stateOf(false);

div(
    div(_if(() => online.value), p("You are online")),
    div(_else, p("You are offline"))
);

button(
    {
        onclick() {
            online.value = !online.value;
        }
    },
    "Toggle status"
);`
        }
    };


    // The hero window always shows the same snippet, so it lives next to the
    // explorer examples instead of being keyed by a tab.
    const heroCode =
        `import { Jetz, stateOf } from "@daevsoft/jetz";
import { button, div } from "@daevsoft/jetz/ui";

const count = stateOf(0);

const App = () => div(

    button({
        onclick() {
            count.value++;
        }
    }, "Clicked ", count, " times")

);

Jetz.mount(App, "#app");`;


    // -------------------------------------------------------------------------
    // Syntax highlighting
    //
    // Prism runs at render time: `highlight()` returns the token markup as an
    // HTML string and `html()` injects it into the <code> element. The panels
    // stay static afterwards, so switching tabs never needs a post-mount DOM
    // pass and never re-parses the source.
    // -------------------------------------------------------------------------

    const highlight = source => html(
        Prism.highlight(source, Prism.languages.javascript, 'javascript')
    );


    // -------------------------------------------------------------------------
    // Tab button
    // -------------------------------------------------------------------------

    const tabButton = (key, label) => ifElse(
        () => activeTab.value === key,

        () => button(
            {
                class: 'jetz-code-tab is-active',
                onclick() {
                    activeTab.value = key;
                }
            },
            label
        ),

        () => button(
            {
                class: 'jetz-code-tab',
                onclick() {
                    activeTab.value = key;
                }
            },
            label
        )
    );


    // -------------------------------------------------------------------------
    // Example panel: split IDE view (editor + live widget)
    //
    // Each tab owns one `ifElse()` panel: the panel renders while its tab is
    // active and renders nothing otherwise. A branch callback must return
    // content, never another `ifElse()`, so every tab gets its own panel.
    //
    // The demo states live at the top of Home(), so flipping tabs never
    // resets a demo the visitor already touched.
    // -------------------------------------------------------------------------

    // Filename shown in the editor chrome, one per tab.
    const exampleFile = {
        state: 'Counter.js',
        components: 'UserCard.js',
        routing: 'router.js',
        events: 'Events.js',
        lists: 'Tasks.js',
        conditional: 'Status.js'
    };

    // The call each example pivots on - badged under the code so the
    // fine-grained-signal shape is unmistakable without reading every line.
    const exampleBadge = {
        state: 'stateOf(0) — one signal, zero boilerplate',
        components: 'plain function — no class, no template',
        routing: 'route(path, page) — pages are values',
        events: 'onclick next to the element it handles',
        lists: 'listOf + loop — views follow the data',
        conditional: '_if / _else — no wrapper element'
    };

    // Live widget per tab, each wired to its demo state.
    const exampleDemo = {
        state: () => div(
            css`jetz-live-demo`,
            p(css`jetz-live-readout`, 'Clicked ', demoCount, ' times'),
            button(
                {
                    class: 'jetz-live-btn',
                    onclick() { demoCount.value++; }
                },
                'Click me'
            )
        ),
        components: () => {
            // stateOf({…}) keeps one signal per property: demoUser.name is the
            // reactive value itself, so the card reads and rewrites it directly.
            const rename = () => {
                demoUser.name.value = demoUser.name.value === 'Daev' ? 'Ada' : 'Daev';
            };
            return div(
                css`jetz-live-demo`,
                p(css`jetz-live-readout`, 'Hello, ', demoUser.name, '!'),
                p(css`jetz-live-sub`, demoUser.email),
                button({ class: 'jetz-live-btn', onclick: rename }, 'Rename user')
            );
        },
        routing: () => {
            const pages = {
                '/': 'Home page — welcome!',
                '/docs': 'Docs page — read the guides.',
                '/about': 'About page — hello there.'
            };
            return div(
                css`jetz-live-demo`,
                p(css`jetz-live-readout`, 'Route: ', demoRoute),
                p(css`jetz-live-sub`, computed(() => pages[demoRoute.value] ?? 'Unknown route')),
                div(
                    css`jetz-live-row`,
                    ...Object.keys(pages).map(path => button(
                        {
                            class: 'jetz-live-chip',
                            onclick() { demoRoute.value = path; }
                        },
                        path
                    ))
                )
            );
        },
        events: () => div(
            css`jetz-live-demo`,
            p(css`jetz-live-readout`, 'Status: ', demoMessage),
            button(
                {
                    class: 'jetz-live-btn',
                    onclick() { demoMessage.value = 'Triggered'; }
                },
                'Run action'
            )
        ),
        lists: () => div(
            css`jetz-live-demo`,
            ul(
                css`jetz-live-list`,
                loop(demoTasks, task => li(task))
            ),
            button(
                {
                    class: 'jetz-live-btn',
                    onclick() { demoTasks.push('Ship it'); }
                },
                'Add a task'
            )
        ),
        conditional: () => div(
            css`jetz-live-demo`,
            div(_if(() => demoOnline.value), p(css`jetz-live-readout`, 'You are online')),
            div(_else, p(css`jetz-live-readout`, 'You are offline')),
            button(
                {
                    class: 'jetz-live-btn',
                    onclick() { demoOnline.value = !demoOnline.value; }
                },
                'Toggle status'
            )
        )
    };

    // Line-numbered code: Prism highlights the source once, then the token
    // stream is cut at every newline and each visual line is wrapped in a
    // span whose CSS counter supplies its number - no table layout, no split
    // markup that could drift from the highlighted tokens. The snippets keep
    // every token inside a single line, so cutting on "\n" never splits a
    // Prism span in half.
    const numberedCode = source => pre(
        css`jetz-code jetz-code-numbered`,
        code(
            css`language-javascript`,
            ...Prism
                .highlight(source, Prism.languages.javascript, 'javascript')
                .split('\n')
                .map(line => html(
                    `<span class="jetz-code-line">${line || ' '}</span>`
                ))
        )
    );

    const copyCodeButton = source => button(
        {
            class: 'jetz-code-copy',
            type: 'button',
            onclick(event) {
                const trigger = event.currentTarget;
                const done = () => {
                    trigger.classList.add('is-copied');
                    trigger.textContent = 'Copied';
                    setTimeout(() => {
                        trigger.classList.remove('is-copied');
                        trigger.textContent = 'Copy';
                    }, 1600);
                };
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(source).then(done, done);
                } else {
                    done();
                }
            }
        },
        'Copy'
    );

    const examplePanel = key => ifElse(
        () => activeTab.value === key,

        () => div(
            css`jetz-code-panel`,

            div(
                css`jetz-code-heading`,

                strong(examples[key].title),

                p(examples[key].description)
            ),

            div(
                css`jetz-code-window`,

                div(
                    css`jetz-code-window-bar`,

                    div(
                        css`jetz-window-dots`,

                        span(),

                        span(),

                        span()
                    ),

                    span(
                        css`jetz-code-file`,
                        exampleFile[key]
                    ),

                    link(
                        'playground',

                        a(
                            {
                                class: 'jetz-code-open',
                                href: '/playground'
                            },

                            'Open Playground ↗'
                        )
                    )
                ),

                div(
                    css`jetz-code-split`,

                    div(
                        css`jetz-code-pane`,

                        copyCodeButton(examples[key].code),

                        numberedCode(examples[key].code),

                        span(
                            css`jetz-code-badge`,
                            exampleBadge[key]
                        )
                    ),

                    div(
                        css`jetz-live-pane`,

                        span(
                            css`jetz-live-tag`,

                            span(css`jetz-live-dot`),

                            'LIVE PREVIEW'
                        ),

                        exampleDemo[key](),

                        span(
                            css`jetz-live-note`,
                            '⚡ Fine-grained reactivity — no re-render'
                        )
                    )
                )
            )
        ),

        () => null
    );


    // -------------------------------------------------------------------------
    // Comparison table
    //
    // One builder serves both tables on the page, so the authoring comparison and
    // the benchmark comparison can never drift apart. The column labels are the
    // only thing that differs, hence the optional `labels` argument - callers that
    // omit it render exactly what they always did.
    // -------------------------------------------------------------------------

    const COMPARE_DEFAULT_LABELS = {
        concern: 'Concern',
        jetz: 'Jetz',
        others: 'Other frameworks'
    };

    // the authoring comparison keeps its own third-column wording
    const SPECIAL_LABELS = {
        concern: 'Concern',
        jetz: 'Jetz',
        others: 'JSX and template frameworks'
    };

    const compareHead = (labels = COMPARE_DEFAULT_LABELS) => div(
        css`jetz-compare-row jetz-compare-head`,

        span(labels.concern),

        span(labels.jetz),

        span(labels.others)
    );

    const compareRow = (concern, jetz, others, labels = COMPARE_DEFAULT_LABELS) => div(
        css`jetz-compare-row`,

        strong(
            css`jetz-compare-concern`,
            concern
        ),

        span(
            css`jetz-compare-cell jetz-compare-jetz`,

            small(
                css`jetz-compare-tag`,
                labels.jetz
            ),

            jetz
        ),

        span(
            css`jetz-compare-cell jetz-compare-others`,

            small(
                css`jetz-compare-tag`,
                labels.others
            ),

            others
        )
    );


    // The server rendering example, painted like the other snippets
    const ssrSnippet = `// app.js, for the server and the browser
import { h1 } from '@daevsoft/jetz/ui';
import { route } from '@daevsoft/jetz/router';
import { defineApp } from '@daevsoft/jetz/ssr';

export default defineApp({
    ssr: true,
    title: 'My shop',
    routes: [route('/', () => h1('Hello'))]
});

// then: npx jetz-ssr app.js`;


    // The whole scheduling API in six lines, painted by the same Prism pass as
    // the hero and explorer snippets.
    const deferSnippet = `// How easy it is to write non-blocking UI in Jetz
import { stateOf, defer } from 'jetz';

const currentPage = stateOf(1);
const isPending = stateOf(false);

function nextPage() {
  defer(() => currentPage.value++, { loadingState: isPending });
}`;



    // -------------------------------------------------------------------------
    // Benchmark figures
    //
    // Everything comes from benchmark-data.js, which benchmark/export-landing.mjs
    // writes from a real run. Nothing on this page is typed by hand, and the
    // operations where Jetz is behind are shown with the rest.
    // -------------------------------------------------------------------------

    const { env, ops, gzipKb, heapMb } = BENCHMARK;
    const ARMS = ['jetz', 'react', 'vue', 'vanilla'];
    const ARM_NAMES = { jetz: 'Jetz', react: 'React 19', vue: 'Vue 3', vanilla: 'Raw DOM' };
    const opMs = id => ops.find(op => op.id === id).ms;
    const formatMs = value => `${value < 10 ? value.toFixed(2) : Math.round(value)} ms`;
    const times = (slow, fast) => `${Math.round(slow / fast)}×`;

    // the frameworks Jetz beats on an operation, and those that beat it
    const behind = ops.filter(op => op.ms.jetz > Math.min(op.ms.react, op.ms.vue));


    const JETZ_NAME = ARM_NAMES.jetz;

    // Simple glyphs rather than the vendors' artwork, kept as strings so every
    // render gets a fresh node.
    const FRAMEWORK_MARKS = {
        'Raw DOM': '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" stroke="#64748b" stroke-width="2.1" stroke-linecap="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
        'Vue 3': '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M1.5 3.2h5.2l5.3 9.4 5.3-9.4h5.2L12 21.4z" fill="#41b883"/><path d="M6.6 3.2h5.2l5.3 9.4h-5.2z" fill="#35495e"/></svg>',
        'React 19': '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" stroke="#61dafb" stroke-width="1.5"><circle cx="12" cy="12" r="2" fill="#61dafb" stroke="none"/><ellipse cx="12" cy="12" rx="10" ry="4.1"/><ellipse cx="12" cy="12" rx="10" ry="4.1" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.1" transform="rotate(120 12 12)"/></svg>'
    };

    const barsOf = (values, format) => ARMS
        .map(arm => ({ name: ARM_NAMES[arm], value: values[arm], display: format(values[arm]), jetz: arm === 'jetz' }))
        .sort((a, b) => a.value - b.value);

    const CHART_METRICS = {
        select: { tab: 'Select a row', title: 'Select one row of 10,000', bars: barsOf(opMs('select10k'), formatMs) },
        update: { tab: 'Update rows', title: 'Update every 10th row of 10,000', bars: barsOf(opMs('partial10k'), formatMs) },
        create: { tab: 'Create rows', title: 'Create 10,000 rows', bars: barsOf(opMs('create10k'), formatMs) },
        size: { tab: 'Bundle size', title: 'Benchmark app, minified and gzipped', bars: barsOf(gzipKb, value => `${value} kB`) },
        memory: { tab: 'Memory', title: 'JS heap holding 10,000 rows', bars: barsOf(heapMb, value => `${value} MB`) }
    };

    const CHART_HIGHLIGHTS = [
        {
            icon: '⚡',
            value: formatMs(opMs('select10k').jetz),
            note: `to select a row among 10,000 (React 19: ${formatMs(opMs('select10k').react)})`
        },
        {
            icon: '🔁',
            value: `${times(opMs('partial10k').react, opMs('partial10k').jetz)} faster updates`,
            note: 'than React 19 when every 10th row changes'
        },
        {
            icon: '📦',
            value: `${gzipKb.jetz} kB gzipped`,
            note: `React 19: ${gzipKb.react} kB, Vue 3: ${gzipKb.vue} kB`
        }
    ];

    const chartHighlight = ({ icon, value, note }) => div(
        css`jetz-chart-highlight`,

        span(
            css`jetz-chart-highlight-icon`,
            icon
        ),

        div(
            css`jetz-chart-highlight-body`,

            strong(value),

            small(note)
        )
    );


    // A real 1.60 ms against 12.50 ms still draws a short bar, but a genuine
    // one - and the printed figures are what separate the frameworks. The fill
    // floor below only guards the pathological zero case, so the bar can never
    // vanish entirely. The note under the chart discloses this.
    const CHART_MIN_FILL = 4;

    const chartFill = bars => {
        const slowest = Math.max(...bars.map(bar => bar.value));
        return bar => Math.max(CHART_MIN_FILL, (bar.value / slowest) * 100);
    };


    // -------------------------------------------------------------------------
    // One bar row
    //
    // Mark, name, badge and value share a flex head above a full-width track, so
    // the printed figure always sits at the right edge of the row and never
    // competes with a short bar for space.
    //
    // The fill carries its final width inline and is grown by `transform` from
    // the stylesheet (see `.jetz-chart-panel.is-grown`). Scaling rather than
    // animating `width` keeps the real percentage readable on the element and
    // lets the browser composite the animation off the main thread.
    // -------------------------------------------------------------------------

    const chartBar = (bar, fill, index) => div(
        css`jetz-chart-bar${bar.jetz ? ' jetz-chart-bar-jetz' : ''}`,

        div(
            css`jetz-chart-bar-head`,

            span(
                css`jetz-chart-logo`,

                // Jetz keeps its real mark; the others get the geometric glyph
                bar.jetz
                    ? img(
                        src(logo),
                        alt`Jetz Framework logo`,
                        width`18`,
                        css`w-full object-contain`
                    )
                    : html(FRAMEWORK_MARKS[bar.name])
            ),

            strong(
                css`jetz-chart-name`,
                bar.name
            ),

            // the badge is what makes the highlighted row readable as "yours"
            ifElse(
                () => bar.jetz,

                () => small(
                    css`jetz-chart-badge`,
                    'JETZ'
                ),

                () => null
            ),

            span(
                css`jetz-chart-value`,
                bar.display
            )
        ),

        div(
            css`jetz-chart-track`,

            div(
                css`jetz-chart-fill`,

                {
                    style: {
                        // the final width, floor included (see CHART_MIN_FILL)
                        width: `${fill(bar)}%`,
                        // rows arrive one after another instead of as one block
                        transitionDelay: `${index * 90}ms`
                    }
                }
            )
        )
    );


    // -------------------------------------------------------------------------
    // Chart tabs and panels
    //
    // The tab list and the panels are declared from the same array, so a metric
    // can never get a tab without a panel. Only the active panel renders, which
    // is also why the bar widths can be plain values: an inactive panel is torn
    // down and rebuilt with its own metric.
    // -------------------------------------------------------------------------

    const CHART_TABS = Object.entries(CHART_METRICS).map(([key, metric]) => ({ key, label: metric.tab }));

    // Switching tabs builds a brand new panel, so the growth has to be re-triggered
    // for it. The panel is swapped in place by `ifElse()`, so one frame is enough
    // to find the replacement and let it draw itself in.
    const selectMetric = key => {
        chartMetric.value = key;
        requestAnimationFrame(() => {
            document
                .querySelector('#benchmark .jetz-chart-panel')
                ?.classList.add('is-grown');
        });
    };

    const chartTab = (key, label) => ifElse(
        () => chartMetric.value === key,

        () => button(
            {
                class: 'jetz-chart-tab is-active',
                type: 'button',
                role: 'tab',
                'aria-selected': 'true',
                onclick() {
                    selectMetric(key);
                }
            },
            label
        ),

        () => button(
            {
                class: 'jetz-chart-tab',
                type: 'button',
                role: 'tab',
                'aria-selected': 'false',
                onclick() {
                    selectMetric(key);
                }
            },
            label
        )
    );

    const chartPanel = key => ifElse(
        () => chartMetric.value === key,

        () => {
            const metric = CHART_METRICS[key];
            const fill = chartFill(metric.bars);

            return div(
                {
                    class: 'jetz-chart-panel',
                    role: 'tabpanel'
                },

                div(
                    css`jetz-chart-axis`,

                    strong(metric.title),

                    // every metric here is a cost, so the axis says which
                    // direction wins rather than leaving it to be guessed
                    span('Lower is better')
                ),

                ...metric.bars.map((bar, index) => chartBar(bar, fill, index))
            );
        },

        () => null
    );


    // -------------------------------------------------------------------------
    // Page
    // -------------------------------------------------------------------------

    return main(
        {
            id: 'welcome-page'
        },


        // =====================================================================
        // NAVBAR
        // =====================================================================

        header(
            css`jetz-header`,

            div(
                {
                    class: 'container jetz-header-inner'
                },

                a(
                    {
                        class: 'jetz-brand',
                        href: '/'
                    },

                    img(
                        src(logo),
                        alt`Jetz`,
                        width`38`
                    ),

                    div(
                        css`jetz-brand-text`,

                        strong('jetz'),

                        small('JavaScript UI framework')
                    )
                ),


                nav(
                    css`jetz-nav`,

                    // — Docs (route link) —
                    link(
                        '/docs',
                        a(
                            {
                                href: '/docs',
                                class: 'jetz-nav-link'
                            },
                            'Docs'
                        )
                    ),

                    // — Playground (route link) —
                    link(
                        'playground',

                        a(
                            {
                                href: '/playground',
                                class: 'jetz-nav-link'
                            },
                            'Playground'
                        )
                    ),

                    details(
                        {
                            class: 'jetz-nav-dropdown'
                        },

                        summary(
                            {
                                class: 'jetz-nav-dropdown-trigger'
                            },
                            'Explore',
                            span(
                                {
                                    class: 'jetz-nav-chevron'
                                },
                                '▾'
                            )
                        ),

                        div(
                            {
                                class: 'jetz-nav-dropdown-menu'
                            },

                            ...[
                                { href: '#ssr', label: 'Server rendering' },
                                { href: '#why', label: 'Core primitives' },
                                { href: '#examples', label: 'Examples' },
                                { href: '#special', label: 'Compare' },
                                { href: '#benchmark', label: 'Benchmark' },
                                { href: '#start', label: 'Get started' }
                            ].map(item => a(
                                {
                                    href: item.href,
                                    class: 'jetz-nav-dropdown-item',
                                    onclick(e) {
                                        e.currentTarget.closest('details').open = false;
                                    }
                                },
                                item.label
                            ))
                        )
                    ),

                    button(
                        {
                            class: 'jetz-theme-toggle',
                            // callbacks, not values: the label has to follow the
                            // toggle. Read through `.value` on purpose - `.getValue()`
                            // is the untracked read, so the computed behind these
                            // attributes would never re-run.
                            'aria-label': () => storedTheme.value === THEME_DARK
                                ? 'Beralih ke tema terang'
                                : 'Beralih ke tema gelap',
                            title: () => storedTheme.value === THEME_DARK
                                ? 'Tema terang'
                                : 'Tema gelap',
                            onclick() {
                                // an event handler is not a tracked context, so the
                                // cheap untracked read is the right one here
                                storedTheme.setState(
                                    storedTheme.getValue() === THEME_DARK ? THEME_LIGHT : THEME_DARK
                                );
                            }
                        },

                        // one branch is rendered at a time, so `ifElse()` swaps the
                        // glyph instead of stacking both
                        ifElse(
                            () => storedTheme.getValue() === THEME_DARK,

                            () => span('☀'),

                            () => span('☾')
                        )
                    ),

                    a(
                        {
                            class: 'jetz-nav-github',
                            href: 'https://github.com/devarofi/jetz',
                            target: '_blank',
                            rel: 'noreferrer'
                        },
                        'GitHub',
                        span('↗')
                    )
                )
            )
        ),


        // =====================================================================
        // HERO
        // =====================================================================

        section(
            {
                class: 'jetz-hero'
            },

            div(
                {
                    class: 'container'
                },

                div(
                    css`jetz-hero-grid`,

                    // Hero copy
                    div(
                        css`jetz-hero-col jetz-reveal`,

                        div(
                            css`jetz-hero-copy`,

                            div(
                                css`jetz-eyebrow`,

                                span(
                                    css`jetz-eyebrow-dot`
                                ),

                                'A small JavaScript UI framework'
                            ),

                            h1(
                                'Build interfaces.',

                                span(
                                    css`jetz-gradient-text`,
                                    'Stay in JavaScript.'
                                )
                            ),

                            p(
                                css`jetz-tagline`,

                                'Javascript, Compose.'
                            ),

                            p(
                                css`jetz-hero-description`,

                                'Reactive state, components, routing and server rendering in plain JavaScript. No JSX, no template language.'
                            ),

                            div(
                                css`jetz-hero-actions`,

                                link(
                                    'playground',

                                    a(
                                        {
                                            class: 'jetz-btn-primary',
                                            href: '/playground'
                                        },

                                        'Try Jetz',

                                        span('→')
                                    )
                                ),

                                a(
                                    {
                                        class: 'jetz-btn-secondary',
                                        href: 'https://github.com/devarofi/jetz',
                                        target: '_blank',
                                        rel: 'noreferrer'
                                    },

                                    'View on GitHub'
                                )
                            ),

                            div(
                                css`jetz-hero-points`,

                                span(
                                    '✓',
                                    ' No JSX'
                                ),

                                span(
                                    '✓',
                                    ' Reactive state'
                                ),

                                span(
                                    '✓',
                                    ' Plain JavaScript'
                                ),

                                span(
                                    '✓',
                                    ' SSR with one flag'
                                )
                            )
                        )
                    ),


                    // Hero code window
                    div(
                        css`jetz-hero-col jetz-reveal`,

                        div(
                            css`jetz-hero-code`,

                            div(
                                css`jetz-window`,

                                div(
                                    css`jetz-window-bar`,

                                    div(
                                        css`jetz-window-dots`,

                                        span(),
                                        span(),
                                        span()
                                    ),

                                    small(
                                        'hello-jetz.js'
                                    ),

                                    span(
                                        css`jetz-live-badge`,
                                        'LIVE'
                                    )
                                ),

                                pre(
                                    css`jetz-hero-code-content`,

                                    code(
                                        css`language-javascript`,

                                        highlight(heroCode)
                                    )
                                ),

                                div(
                                    css`jetz-window-status`,

                                    span(
                                        css`jetz-status-dot`
                                    ),

                                    'Reactive by design'
                                )
                            )
                        )
                    )
                ),


                // Hero bottom note
                div(
                    css`jetz-hero-note`,

                    span('Built with familiar JavaScript primitives.'),

                    span(css`jetz-note-arrow`, '↓')
                )
            )
        ),


        // =====================================================================
        // SERVER RENDERING
        // =====================================================================

        section(
            { id: 'ssr', class: 'jetz-section jetz-section-white' },

            div({ class: 'container' },
                div(css`jetz-split-grid`,
                    div(css`jetz-split-col jetz-reveal`,
                        span(css`jetz-label`, 'NEW: SERVER RENDERING'),
                        h2('Add ssr: true. Ship real HTML.'),
                        p(css`jetz-section-lead`,
                            'One file runs on the server and in the browser. Visitors and search engines see your content before any JavaScript runs, then the page comes alive.'
                        ),
                        ul(css`jetz-concept-list`,
                            li(strong('No bundler'), span('The browser loads your ES modules directly.')),
                            li(strong('Data'), span('A route with load() fetches on the server, then in the browser.')),
                            li(strong('SEO'), span('Set title, icon, meta and lang in the same place.'))
                        ),
                        div(css`jetz-cta-actions jetz-ssr-actions`,
                            link('/docs/ssr', a({ class: 'jetz-btn-primary', href: '/docs/ssr' }, 'Read the guide', span('→'))),
                            a({ class: 'jetz-btn-secondary', href: '/downloads/jetz-ssr-simple.zip', download: '' }, 'Download starter')
                        ),
                        p(css`jetz-ssr-note`, 'defineApp() needs Jetz 1.6.0 or newer.')
                    ),
                    div(css`jetz-split-col jetz-reveal`,
                        div(css`jetz-window jetz-snippet-window`,
                            div(css`jetz-window-bar`,
                                div(css`jetz-window-dots`, span(), span(), span()),
                                small('app.js')
                            ),
                            pre(css`jetz-hero-code-content`, code(css`language-javascript`, highlight(ssrSnippet)))
                        )
                    )
                )
            )
        ),


        // =====================================================================
        // CORE PRIMITIVES (WHY JETZ + CORE CONCEPTS merged into one section)
        // =====================================================================

        section(
            {
                id: 'why',
                class: 'jetz-section jetz-section-soft'
            },

            div(
                {
                    class: 'container'
                },

                div(
                    css`jetz-split-grid`,

                    div(
                        css`jetz-split-col`,

                        span(
                            css`jetz-label`,
                            'CORE PRIMITIVES'
                        ),

                        h2(
                            'Everything starts with a few simple ideas.'
                        ),

                        p(
                            css`jetz-section-lead`,

                            'Instead of learning dozens of APIs, learn a small set of primitives and combine them to build your application.'
                        ),

                        ul(
                            css`jetz-concept-list`,

                            li(
                                strong('State'),
                                span('Keep values reactive with stateOf() and rememberOf().')
                            ),

                            li(
                                strong('Components'),
                                span('Compose UI with ordinary JavaScript functions.')
                            ),

                            li(
                                strong('Events'),
                                span('Connect user actions directly to application logic.')
                            ),

                            li(
                                strong('Lists'),
                                span('Render reactive collections with listOf() and loop().')
                            ),

                            li(
                                strong('Conditional'),
                                span('Show the active branch with _if(), _else, and ifElse().')
                            ),

                            li(
                                strong('Routing'),
                                span('Create application pages without unnecessary complexity.')
                            )
                        )
                    ),


                    div(
                        css`jetz-split-col`,

                        div(
                            css`jetz-concept-visual`,

                            div(
                                css`jetz-concept-window`,

                                div(
                                    css`jetz-concept-window-top`,

                                    span('jetz.js'),

                                    span(
                                        css`jetz-mini-badge`,
                                        'CORE'
                                    )
                                ),

                                div(
                                    css`jetz-concept-flow`,

                                    div(
                                        css`jetz-flow-item jetz-flow-state`,

                                        strong('stateOf()'),

                                        span('Store state')
                                    ),

                                    div(
                                        css`jetz-flow-arrow`,
                                        '↓'
                                    ),

                                    div(
                                        css`jetz-flow-item`,

                                        strong('Component'),

                                        span('Compose UI')
                                    ),

                                    div(
                                        css`jetz-flow-arrow`,
                                        '↓'
                                    ),

                                    div(
                                        css`jetz-flow-item jetz-flow-result`,

                                        strong('DOM'),

                                        span('Reactive output')
                                    )
                                )
                            )
                        )
                    )
                )
            )
        ),


        // =====================================================================
        // CODE EXPLORER
        // =====================================================================

        section(
            {
                id: 'examples',
                class: 'jetz-section jetz-section-white'
            },

            div(
                {
                    class: 'container'
                },

                div(
                    css`jetz-section-heading jetz-reveal`,

                    span(
                        css`jetz-label`,
                        'LEARN BY DOING'
                    ),

                    h2(
                        'See how little code you need.'
                    ),

                    p(
                        'Explore the basic building blocks and get a feel for the programming model before reading the documentation.'
                    )
                ),


                div(
                    css`jetz-code-promo`,

                    div(
                        css`jetz-code-promo-copy`,

                        strong('Run this pattern live.'),

                        span(
                            'Every tab pairs its snippet with a live widget you can click. Run the same pattern yourself when you are ready.'
                        )
                    ),

                    link(
                        'playground',

                        a(
                            {
                                class: 'jetz-code-run-link',
                                href: '/playground'
                            },

                            'Open Playground →'
                        )
                    )
                ),


                div(
                    css`jetz-code-explorer`,

                    div(
                        css`jetz-code-tabs`,

                        tabButton('state', 'State'),

                        tabButton('components', 'Components'),

                        tabButton('routing', 'Routing'),

                        tabButton('events', 'Events'),

                        tabButton('lists', 'Lists'),

                        tabButton('conditional', 'Conditional')
                    ),

                    div(
                        css`jetz-code-content`,

                        examplePanel('state'),

                        examplePanel('components'),

                        examplePanel('routing'),

                        examplePanel('events'),

                        examplePanel('lists'),

                        examplePanel('conditional')
                    )
                )
            )
        ),


        // =====================================================================
        // SPECIAL BY DESIGN
        // =====================================================================

        section(
            {
                id: 'special',
                class: 'jetz-section jetz-section-white'
            },

            div(
                {
                    class: 'container'
                },

                div(
                    css`jetz-section-heading text-center jetz-reveal`,

                    span(
                        css`jetz-label`,
                        'SPECIAL BY DESIGN'
                    )
                ),


                div(
                    css`jetz-compare jetz-reveal`,

                    compareHead(SPECIAL_LABELS),

                    compareRow(
                        'Authoring',
                        'Plain JavaScript functions: div(), button(), p()',
                        'JSX, .vue or .svelte files that must be compiled first'
                    ),

                    compareRow(
                        'Build step',
                        'Nothing extra for syntax - standard ES modules',
                        'Babel, SWC or a TypeScript JSX transform'
                    ),

                    compareRow(
                        'Rendering',
                        'State updates the exact bound text node or attribute',
                        'Virtual-DOM diffing on every state change'
                    ),

                    compareRow(
                        'Reactivity',
                        'stateOf(), computed() and effect() track dependencies automatically',
                        'Manual dependency arrays and memoization rules'
                    ),

                    compareRow(
                        'Lists',
                        'loop(list, keyFn, renderFn) recycles keyed elements',
                        'Framework-specific key props and helper components'
                    ),

                    compareRow(
                        'Server rendering',
                        'One file with ssr: true renders on the server, then hydrates',
                        'Usually a separate meta-framework and build setup'
                    ),

                    compareRow(
                        'App features',
                        'Router, route guards, session state and dispatcher included',
                        'Assembled from separate ecosystem packages'
                    )
                ),


                div(
                    css`jetz-fit-grid jetz-reveal`,

                    div(
                        css`jetz-fit-card`,

                        strong(
                            'Use Jetz when you want...'
                        ),

                        ul(
                            li(
                                'Interactive web applications and SPAs with routing and lifecycle.'
                            ),

                            li(
                                'Dashboards and internal tools without a heavy toolchain.'
                            ),

                            li(
                                'JavaScript-first frontends built from small composable functions.'
                            ),

                            li(
                                'Small interactive interfaces where direct DOM updates matter.'
                            )
                        )
                    ),

                    div(
                        css`jetz-fit-card jetz-fit-card-alt`,

                        strong(
                            'Reach for something else when...'
                        ),

                        ul(
                            li(
                                'Your team is required to write JSX or TSX.'
                            ),

                            li(
                                'You are shipping a content-heavy static site with no interactivity, where plain HTML or a static site generator is enough.'
                            )
                        )
                    )
                )
            )
        ),


        // =====================================================================
        // BENCHMARK
        // =====================================================================

        section(
            { id: 'benchmark', class: 'jetz-section jetz-section-soft' },

            div({ class: 'container' },
                div(css`jetz-section-heading text-center jetz-reveal`,
                    div(css`jetz-eyebrow`, span(css`jetz-eyebrow-dot`), 'MEASURED, NOT PROMISED'),
                    h2('Fast at ', span(css`jetz-gradient-text`, 'updates')),
                    p('State writes straight to the DOM node it is bound to. There is no virtual DOM to re-render and compare.')
                ),

                div(css`jetz-chart-highlights`, ...CHART_HIGHLIGHTS.map(chartHighlight)),

                div({ class: 'jetz-chart-tabs jetz-reveal', role: 'tablist' },
                    ...CHART_TABS.map(tab => chartTab(tab.key, tab.label))
                ),

                ...CHART_TABS.map(tab => chartPanel(tab.key)),

                div(css`jetz-results jetz-reveal`,
                    table(
                        thead(tr(th('Operation'), ...ARMS.map(arm => th(ARM_NAMES[arm])))),
                        tbody(...ops.map(op => tr(
                            th(op.label),
                            ...ARMS.map(arm => td(
                                // the quickest of the three frameworks on this row
                                op.ms[arm] === Math.min(op.ms.jetz, op.ms.react, op.ms.vue) && arm !== 'vanilla'
                                    ? css`is-best` : css``,
                                formatMs(op.ms[arm])
                            ))
                        )))
                    )
                ),

                div(css`jetz-bench-tradeoff jetz-reveal`,
                    strong('Where Jetz is behind'),
                    p(`Building rows costs more than the best of React and Vue on ${behind.map(op => op.label.split(' · ')[0].toLowerCase()).join(', ')}. `
                        + (heapMb.jetz > Math.min(heapMb.react, heapMb.vue)
                            ? `Holding 10,000 rows takes ${heapMb.jetz} MB of heap, against ${heapMb.react} MB for React and ${heapMb.vue} MB for Vue: fine-grained updates keep state per row.`
                            : ''))
                ),

                p(css`jetz-bench-source`,
                    `Median of ${env.samples} runs per operation on ${env.date}: Jetz ${env.jetz} (${env.commit}), ${env.cpu}, ${env.browser}, headless. `
                    + 'React and Vue use plain render functions, without memo or compiled templates, which would narrow the update gaps. Times end at the last DOM change and exclude layout and paint. Run it yourself: npm run bench:cli in benchmark/.'
                ),

                div(css`jetz-cta-actions jetz-reveal`,
                    a({ class: 'jetz-btn-primary', href: '/stress.html' }, 'Try the Stress Test Demo', span('→')),
                    a({
                        class: 'jetz-btn-secondary',
                        href: 'https://github.com/devarofi/jetz/tree/main/benchmark',
                        target: '_blank',
                        rel: 'noreferrer'
                    }, 'See the benchmark code', span('↗'))
                )
            )
        ),


        // =====================================================================
        // PAINT-AWARE SCHEDULING
        // =====================================================================

        section(
            { id: 'defer', class: 'jetz-section jetz-section-white' },

            div({ class: 'container' },
                div(css`jetz-section-heading text-center jetz-reveal`,
                    div(css`jetz-eyebrow`, span(css`jetz-eyebrow-dot`), 'PAINT-AWARE SCHEDULING'),
                    p('defer() lets the loading indicator paint before a heavy update starts.')
                ),
                div(css`jetz-reveal`,
                    div(css`jetz-window jetz-snippet-window`,
                        div(css`jetz-window-bar`,
                            div(css`jetz-window-dots`, span(), span(), span()),
                            small('defer.js')
                        ),
                        pre(css`jetz-hero-code-content`, code(css`language-javascript`, highlight(deferSnippet)))
                    )
                )
            )
        ),


        // =====================================================================
        // CTA
        // =====================================================================

        section(
            {
                id: 'start',
                class: 'jetz-cta'
            },

            div(
                {
                    class: 'container'
                },

                div(
                    css`jetz-cta-inner jetz-reveal`,

                    div(
                        css`jetz-cta-logo`,

                        img(
                            src(logo),
                            alt`Jetz`,
                            width`54`
                        )
                    ),

                    span(
                        css`jetz-label jetz-label-light`,
                        'READY TO BUILD?'
                    ),

                    h2(
                        'Your next frontend can start here.'
                    ),

                    p(
                        'Install Jetz, write a few lines of JavaScript, and see where it takes you. Or skip setup and run working code now.'
                    ),

                    div(
                        css`jetz-cta-actions jetz-reveal`,

                        link(
                            'playground',

                            a(
                                {
                                    class: 'jetz-btn-primary jetz-btn-light',
                                    href: '/playground'
                                },

                                'Try Jetz',

                                span('→')
                            )
                        ),

                        a(
                            {
                                class: 'jetz-cta-link',
                                href: 'https://github.com/devarofi/jetz',
                                target: '_blank',
                                rel: 'noreferrer'
                            },

                            'Explore the source ↗'
                        )
                    )
                )
            )
        ),


        // =====================================================================
        // FOOTER
        // =====================================================================

        footer(
            css`jetz-footer`,

            div(
                {
                    class:
                        'container jetz-footer-inner'
                },

                div(
                    css`jetz-footer-brand`,

                    img(
                        src(logo),
                        alt`Jetz`,
                        width`24`
                    ),

                    strong('jetz')
                ),

                span(
                    'Javascript, Compose.'
                ),

                div(
                    css`jetz-footer-examples`,

                    link(
                        'open-todo',

                        a(
                            {
                                href: '/open-todo',
                                class: 'welcome-example-link'
                            },

                            'Task List'
                        )
                    ),

                    link(
                        'calculator',

                        a(
                            {
                                href: '/calculator',
                                class: 'welcome-example-link'
                            },

                            'Calculator'
                        )
                    )
                ),

                a(
                    {
                        href: 'https://github.com/devarofi/jetz',
                        target: '_blank',
                        rel: 'noreferrer'
                    },

                    'GitHub ↗'
                )
            )
        )
    );
}
