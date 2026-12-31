import { link } from "../../lib/jetz-router.js";
import { html, ifElse, isServer } from "../../lib/jetz.js";
import logoUrl from "../../../public/img/logo/small.png";
import { storedTheme, THEME_DARK, THEME_LIGHT } from "../../theme.js";
import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import "./docs.css";
import {
    a, article, aside, button, code, css, details, div, h1, header, href, img, li, main, nav,
    p, pre, span, summary, ul,
} from "../../lib/jetz-ui.js";

const DOC_PAGES = [
    { group: "Documentation", items: [{ path: "/docs", label: "Overview" }] },
    {
        group: "Getting started",
        items: [
            { path: "/docs/quick-start", label: "Quick start" },
            { path: "/docs/elements", label: "Elements & attributes" },
            { path: "/docs/composition", label: "UI composition" },
            { path: "/docs/components", label: "Components" },
        ],
    },
    {
        group: "Reactivity",
        items: [
            { path: "/docs/reactive-state", label: "State & persistence" },
            { path: "/docs/reactivity", label: "Computed & effects" },
            { path: "/docs/collections", label: "Lists & conditionals" },
            { path: "/docs/lifecycle", label: "Binding & lifecycle" },
            { path: "/docs/performance", label: "Large data sets" },
        ],
    },
    {
        group: "Application",
        items: [
            { path: "/docs/routing", label: "Routing & middleware" },
            { path: "/docs/ssr", label: "Server rendering" },
            { path: "/docs/integrations", label: "Sessions & utilities" },
            { path: "/docs/global-state", label: "Global state (Dispatcher)" },
        ],
    },
    {
        group: "Reference",
        items: [
            { path: "/docs/devtools", label: "DevTools & testing" },
            { path: "/docs/api-reference", label: "API reference" },
            { path: "/docs/next-steps", label: "Next steps" },
        ],
    },
    {
        group: "API tutorials",
        items: [
            { path: "/docs/api/state", label: "Reactive state" },
            { path: "/docs/api/collections", label: "Collections & branching" },
            { path: "/docs/api/components", label: "Components & lifecycle" },
            { path: "/docs/api/elements", label: "Elements & utilities" },
            { path: "/docs/api/application", label: "Routing & application" },
        ],
    },
];

function docsLink(path, label, activePath) {
    const active = path === activePath;
    const element = a({
        href: path,
        "aria-current": active ? "page" : null,
    },
        css`block rounded-lg border-l-2 px-3 py-2 text-sm transition ${active
            ? "border-emerald-400 bg-zinc-800 text-emerald-300"
            : "border-transparent text-zinc-400 hover:bg-zinc-900 hover:text-white"} whitespace-nowrap`,
        label
    );
    return link(path, element);
}

function sidebarGroup(title, items, activePath, open = true) {
    return details({
        // the attribute has to be absent, not false, for a closed group
        ...(open && { open: true }),
        class: "jetz-docs-nav-group mb-2",
    },
        summary(css`mb-1 cursor-pointer list-none rounded-lg px-3 py-2 text-[10px] font-bold uppercase tracking-[0.16em] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400`,
            title
        ),
        ul(css`space-y-1 border-l border-zinc-800 ml-3 pl-2`,
            ...items.map(item => li(docsLink(item.path, item.label, activePath)))
        )
    );
}

/** Phones get the same groups behind one button that names the current page. */
function mobileMenu(activePath) {
    const current = DOC_PAGES.flatMap(section => section.items).find(item => item.path === activePath);
    return nav({ "aria-label": "Documentation" }, css`jetz-docs-mobile-nav -mx-5 border-b border-zinc-800 px-5 py-2 md:hidden`,
        details({ class: "jetz-docs-menu" },
            summary(
                span(css`jetz-docs-menu-label`, "☰ Menu"),
                span(css`jetz-docs-menu-current`, current?.label ?? "Documentation")
            ),
            div(css`jetz-docs-menu-panel`,
                ...DOC_PAGES.map(section => sidebarGroup(section.group, section.items, activePath,
                    section.items.some(item => item.path === activePath)))
            )
        )
    );
}

export function codeBlock(source, language = "javascript", filename = "Example.js", badge = null, explanation = null) {
    const highlighted = hljs.getLanguage(language)
        ? hljs.highlight(source, { language }).value
        : hljs.highlightAuto(source).value;
    const panel = div(css`jetz-docs-code min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-[#0d0d10]`,
        div(css`flex items-center justify-between border-b border-zinc-800 px-4 py-3`,
            span(css`text-xs font-semibold uppercase tracking-wider text-zinc-500`, filename),
            span(css`rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400`, badge ?? language.toUpperCase())
        ),
        pre(css`overflow-x-auto p-4 text-[13px] leading-6 text-zinc-300`,
            html(`<code class="hljs language-${language}">${highlighted}</code>`)
        ),
        explanation == null ? null : p(css`border-t border-zinc-800 px-4 py-3 text-sm leading-6 text-zinc-400`, explanation)
    );
    return panel;
}

export function codePanel(source) {
    return codeBlock(source, "javascript", "Example.js", "JAVASCRIPT");
}

export function previewPanel(content, interactive = true) {
    return div(css`jetz-docs-preview min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-[#111114]`,
        div(css`flex items-center justify-between border-b border-zinc-800 px-4 py-3`,
            span(css`text-xs font-semibold uppercase tracking-wider text-zinc-500`, "Live result"),
            interactive ? span(css`flex items-center gap-2 text-[10px] font-medium text-emerald-400`,
                span(css`h-1.5 w-1.5 rounded-full bg-emerald-400`),
                "INTERACTIVE"
            ) : null
        ),
        div(css`flex min-h-56 items-center justify-center p-6`, content)
    );
}

export function lessonExample(source, result, explanation, interactive = true) {
    return div(css`grid min-w-0 gap-4 xl:grid-cols-2`,
        codeBlock(source, "javascript", "Example.js", "JAVASCRIPT", explanation),
        previewPanel(result, interactive)
    );
}

export function lesson(activePath, eyebrow, title, explanation, ...content) {
    return docsLayout(activePath,
        article(css`mx-auto max-w-6xl`,
            div(css`py-10 sm:py-12`,
                p(css`mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-400`, eyebrow),
                // Lesson headings and examples are separate from the shared
                // navigation so each topic can live in its own module.
                ...lessonContent(title, explanation, content)
            ),
            pager(activePath)
        )
    );
}

function pager(activePath) {
    const pages = DOC_PAGES.flatMap(section => section.items);
    const index = pages.findIndex(page => page.path === activePath);
    const step = (page, label, side) => {
        if (page == null) return span();
        const element = a({ href: page.path },
            css`block rounded-xl border border-zinc-800 px-4 py-3 text-sm transition hover:border-emerald-400/60 ${side}`,
            span(css`block text-xs text-zinc-500`, label),
            span(css`font-semibold text-white`, page.label)
        );
        return link(page.path, element);
    };
    return nav({ "aria-label": "Previous and next page" }, css`jetz-docs-pager grid grid-cols-2 gap-3 pb-6`,
        step(pages[index - 1], "Previous", ""),
        step(pages[index + 1], "Next", "text-right")
    );
}

function lessonContent(title, explanation, content) {
    return [
        div({ class: "mb-8" },
            h1(css`max-w-4xl text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl`, title),
            p(css`mt-4 max-w-3xl text-sm leading-7 text-zinc-400 sm:text-base`, explanation)
        ),
        ...content,
    ];
}

// every page builds its own sidebar, so where the reader had scrolled it to is
// kept here and put back before the next paint
let sidebarScroll = 0;

function docsSidebar(activePath) {
    const sidebar = aside(css`jetz-docs-sidebar sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 overflow-y-auto border-r border-zinc-800 px-4 py-7 md:block lg:w-64`,
        { onscroll(event) { sidebarScroll = event.target.scrollTop; } },
        ...DOC_PAGES.map(section => sidebarGroup(section.group, section.items, activePath))
    );
    if (!isServer && typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
            const node = sidebar.getElement();
            if (!node?.isConnected) return;
            node.scrollTop = sidebarScroll;
            // arriving from the pager or a link, the current page may be out of sight
            const current = node.querySelector('[aria-current="page"]');
            if (current == null) return;
            const box = node.getBoundingClientRect();
            const item = current.getBoundingClientRect();
            if (item.top < box.top) node.scrollTop -= box.top - item.top + 16;
            else if (item.bottom > box.bottom) node.scrollTop += item.bottom - box.bottom + 16;
        });
    }
    return sidebar;
}

export function docsLayout(activePath, content) {
    return div({ id: "jetz-docs" }, css`min-h-screen bg-[#09090b] text-zinc-200`,
        header(css`jetz-docs-topbar sticky top-0 z-30 h-16 border-b border-zinc-800 bg-[#09090b]/95 backdrop-blur`,
            div(css`flex h-full items-center justify-between px-5 sm:px-7`,
                link("/", a(href`/`, css`flex items-center gap-3 text-white`,
                    img({ src: logoUrl, alt: "Jetz", width: "32", height: "32" }, css`h-8 w-8 object-contain rounded-lg`),
                    span(css`text-base font-bold tracking-wide`, "JETZ"),
                    span(css`hidden rounded border border-zinc-700 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-zinc-400 sm:inline`, "DOCS")
                )),
                div(css`flex items-center gap-3`,
                    span(css`hidden text-xs text-zinc-500 sm:inline`, "v1.7.0"),
                    link("/", a(href`/`,
                        css`jetz-docs-home-link rounded-md px-2 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 hover:text-white`,
                        "Home"
                    )),
                    a({
                        href: "https://github.com/devarofi/jetz",
                        target: "_blank",
                        rel: "noreferrer",
                    }, css`rounded-md border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white`, "GitHub"),
                    button({
                        class: "jetz-docs-theme-toggle",
                        type: "button",
                        "aria-label": () => storedTheme.value === THEME_DARK
                            ? "Switch to light theme"
                            : "Switch to dark theme",
                        title: () => storedTheme.value === THEME_DARK
                            ? "Switch to light theme"
                            : "Switch to dark theme",
                        "aria-pressed": () => storedTheme.value === THEME_DARK ? "true" : "false",
                        onclick() {
                            storedTheme.setState(
                                storedTheme.getValue() === THEME_DARK ? THEME_LIGHT : THEME_DARK
                            );
                        }
                    },
                        ifElse(
                            () => storedTheme.getValue() === THEME_DARK,
                            () => span("☀"),
                            () => span("☾")
                        )
                    )
                )
            )
        ),
        div(css`mx-auto flex max-w-[1600px]`,
            docsSidebar(activePath),
            main(css`min-w-0 flex-1 px-5 pb-20 sm:px-8 lg:px-12`,
                mobileMenu(activePath),
                content
            )
        )
    );
}
