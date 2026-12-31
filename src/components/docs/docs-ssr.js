import { a, css, div, h2, li, p, ul } from "../../lib/jetz-ui.js";
import { codeBlock, lesson } from "./docs-layout.js";

function tutorialSection(title, summary, source, language, filename, explanation) {
    return div(css`mt-8`,
        h2(css`text-xl font-semibold text-white`, title),
        p(css`mt-2 max-w-3xl text-sm leading-7 text-zinc-400`, summary),
        div(css`mt-4`, codeBlock(source, language, filename, language.toUpperCase(), explanation))
    );
}

const OPTIONS = [
    "ssr: render pages on the server. A route can override it.",
    "title: used by pages whose route sets no title.",
    "icon: the favicon address, such as /icon.png in public/.",
    "meta: tags by name, such as description. Keys starting with og: become properties.",
    "lang: the language of the page. The default is en.",
    "shell, notFound: your own frame, and the page for unknown paths."
];

const NOTES = [
    "load() is sent to the browser. Keep secrets and database queries behind an API.",
    "Without your own bundler, the browser only gets the files app.js imports by relative path, plus Jetz. No other npm packages, CSS imports or TypeScript.",
    "Write HTML the browser will not rewrite: put tr inside tbody, never a div inside a p.",
    "Use onMount() for code that touches the DOM. It never runs on the server.",
    "There is no hot reload: restart the server after a change."
];

const SCAFFOLDS = [
    ["/downloads/jetz-ssr-simple.zip", "Simple SSR (.zip)",
        "One app.js with ssr: true. Installs once a Jetz release newer than 1.5.1 is out."],
    ["/downloads/jetz-ssr-manual.zip", "Manual SSR (.zip)",
        "Your own server.js, client.js and esbuild build. Uses Jetz 1.5.0 or newer."]
];

function scaffoldSection() {
    return div(css`mt-8`,
        h2(css`text-xl font-semibold text-white`, "Download a starter"),
        p(css`mt-2 max-w-3xl text-sm leading-7 text-zinc-400`, "Unzip, then run npm install and npm start."),
        ...SCAFFOLDS.map(([href, label, summary]) =>
            a({ href, download: "" },
                css`mt-3 block max-w-3xl rounded-xl border border-zinc-800 px-4 py-3 text-sm`,
                div(css`font-semibold text-emerald-300`, label),
                div(css`mt-1 leading-6 text-zinc-400`, summary)
            )
        )
    );
}

function bulletSection(heading, items) {
    return div(css`mt-8`,
        h2(css`text-xl font-semibold text-white`, heading),
        ul(css`mt-3 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-7 text-zinc-400`,
            ...items.map(item => li(item))
        )
    );
}

export function DocsSsr() {
    return lesson("/docs/ssr", "Application", "Render on the server, then hydrate",
        "Add ssr: true and visitors and search engines see your content before any JavaScript runs.",
        scaffoldSection(),
        tutorialSection(
            "1. Write app.js",
            "One file serves both sides. Set \"type\": \"module\" in package.json.",
            "import { h1 } from '@daevsoft/jetz/ui';\n" +
            "import { route } from '@daevsoft/jetz/router';\n" +
            "import { defineApp } from '@daevsoft/jetz/ssr';\n" +
            "\n" +
            "export default defineApp({\n" +
            "    ssr: true,\n" +
            "    title: 'My shop',\n" +
            "    icon: '/icon.png',\n" +
            "    meta: { description: 'Fresh fruit' },\n" +
            "    lang: 'en',\n" +
            "    routes: [route('/', () => h1('Home'))]\n" +
            "});",
            "javascript", "app.js",
            "Only routes is required. Needs a Jetz release newer than 1.5.1."
        ),
        tutorialSection(
            "2. Run it",
            "No bundler is needed.",
            "npm install @daevsoft/jetz jsdom\n" +
            "npx jetz-ssr app.js --port 3000",
            "bash", "Terminal",
            "Static files are served from the public folder beside app.js."
        ),
        bulletSection("Options", OPTIONS),
        tutorialSection(
            "Load data for a page",
            "load() runs on the server for the first page, and in the browser on navigation.",
            "route('product/:id', {\n" +
            "    component: ({ data }) => h1(data.name),\n" +
            "    load: ({ params }) =>\n" +
            "        fetch('/api/' + params.id)\n" +
            "            .then(res => res.json()),\n" +
            "    head: ({ data }) => title(data.name)\n" +
            "})",
            "javascript", "app.js",
            "Routes, middleware and group() work as in the routing guide."
        ),
        tutorialSection(
            "Your own server",
            "For full control, render and hydrate yourself. load() is not called here, so fetch the data first.",
            "// server\n" +
            "const { html, head } = renderToString(App, {\n" +
            "    data,\n" +
            "    hydratable: true\n" +
            "});\n" +
            "\n" +
            "// client\n" +
            "Jetz.hydrate(() => App(data), '#app');",
            "javascript", "server.js + client.js",
            "Send data to the browser with serialize(). renderDocument() writes static pages at build time. The README has the full walkthrough."
        ),
        bulletSection("Good to know", NOTES)
    );
}
