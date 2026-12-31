import { css, div, h2, li, p, ul } from "../../lib/jetz-ui.js";
import { codeBlock, lesson } from "./docs-layout.js";

function tutorialSection(title, summary, source, language, filename, explanation) {
    return div(css`mt-8`,
        h2(css`text-xl font-semibold text-white`, title),
        p(css`mt-2 max-w-3xl text-sm leading-7 text-zinc-400`, summary),
        div(css`mt-4`, codeBlock(source, language, filename, language.toUpperCase(), explanation))
    );
}

const RULES = [
    "Render the same structure on both sides. Where it differs, Jetz creates the rest anew and reports the first difference to onMismatch.",
    "Text and class differences are not reported: the client value wins.",
    "Write HTML the browser will not rewrite: put tr inside tbody, and never put a div inside a p.",
    "Use onMount() for code that touches the DOM or starts timers. It never runs on the server.",
    "isServer is true only while a render is running, so read it inside a component, not at the top of a module.",
    "rememberOf() and sessions use their default values on the server. effect() does run there.",
    "If a module touches document as it is imported, call installDom() first and load the app with await import()."
];

export function DocsSsr() {
    return lesson("/docs/ssr", "Application", "Render on the server, then hydrate",
        "Server rendering turns your components into HTML before any JavaScript runs, so visitors and search engines see the content right away. Hydration then lets the browser take over that HTML instead of building it again. Follow these steps to build a small server-rendered app.",
        tutorialSection(
                "Step 1: Install",
                "The server needs a DOM, which comes from jsdom, an optional peer dependency. This tutorial bundles the client with esbuild. Set \"type\": \"module\" in package.json.",
                "npm install @daevsoft/jetz jsdom\n" +
                "npm install --save-dev esbuild",
                "bash", "Terminal",
                "Server rendering needs Jetz 1.5.0 or newer."
            ),
        tutorialSection(
                "Step 2: Write one app for both sides",
                "The server and the browser import the same file. Create state inside the function so that two requests never share it.",
                "import { clientOnly, listOf, loop, stateOf } from '@daevsoft/jetz';\n" +
                "import { button, div, h1, li, p, ul } from '@daevsoft/jetz/ui';\n" +
                "\n" +
                "export function App(data) {\n" +
                "    // create state inside the function, so two requests never share it\n" +
                "    const count = stateOf(0);\n" +
                "    const items = listOf(...data.items);\n" +
                "\n" +
                "    return div(\n" +
                "        h1(data.title),\n" +
                "        ul(loop(items, item => li(item))),\n" +
                "        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count),\n" +
                "        clientOnly(\n" +
                "            () => p('Window width: ', String(window.innerWidth)),\n" +
                "            () => p('Measuring…')\n" +
                "        )\n" +
                "    );\n" +
                "}",
                "javascript", "app.js",
                "clientOnly() renders the second function on the server and the first one in the browser, so window is only read where it exists."
            ),
        tutorialSection(
                "Step 3: Render on the server",
                "renderToString() returns the HTML of your app and the elements it added to the head. Load your data first, because rendering is synchronous.",
                "import { createServer } from 'node:http';\n" +
                "import { readFile } from 'node:fs/promises';\n" +
                "import { renderToString, serialize } from '@daevsoft/jetz/server';\n" +
                "import { App } from './app.js';\n" +
                "\n" +
                "createServer(async (req, res) => {\n" +
                "    if (req.url === '/client.js') {\n" +
                "        res.setHeader('content-type', 'text/javascript');\n" +
                "        return res.end(await readFile('public/client.js'));\n" +
                "    }\n" +
                "\n" +
                "    const data = { title: 'Fruit', items: ['Apple', 'Mango'] };\n" +
                "    let page;\n" +
                "    try {\n" +
                "        page = renderToString(App, { data, hydratable: true });\n" +
                "    } catch (error) {\n" +
                "        // a component that throws must not crash the server\n" +
                "        console.error(error);\n" +
                "        res.statusCode = 500;\n" +
                "        return res.end('Something went wrong');\n" +
                "    }\n" +
                "    const { html, head } = page;\n" +
                "\n" +
                "    res.setHeader('content-type', 'text/html; charset=utf-8');\n" +
                "    res.end(`<!doctype html>\n" +
                "<html>\n" +
                "<head><meta charset=\"utf-8\">${head}</head>\n" +
                "<body>\n" +
                "<div id=\"app\">${html}</div>\n" +
                "<script type=\"application/json\" id=\"jetz-data\">${serialize(data)}</script>\n" +
                "<script type=\"module\" src=\"/client.js\"></script>\n" +
                "</body>\n" +
                "</html>`);\n" +
                "}).listen(3000, () => console.log('http://localhost:3000'));",
                "javascript", "server.js",
                "Pass hydratable: true so the browser can take over the markup. Embed data with serialize(), which is safe inside a script element, unlike JSON.stringify()."
            ),
        tutorialSection(
                "Step 4: Hydrate in the browser",
                "hydrate() keeps the elements the server sent and attaches events and state to them.",
                "import { Jetz } from '@daevsoft/jetz';\n" +
                "import { App } from './app.js';\n" +
                "\n" +
                "const data = JSON.parse(document.getElementById('jetz-data').textContent);\n" +
                "\n" +
                "Jetz.hydrate(() => App(data), '#app', {\n" +
                "    onMismatch: info => console.warn('hydration mismatch', info)\n" +
                "});",
                "javascript", "client.js",
                "On an empty container hydrate() behaves like mount(). Input a visitor typed before hydration is kept."
            ),
        tutorialSection(
                "Step 5: Build and run",
                "Bundle the client, then start the server and open http://localhost:3000.",
                "npx esbuild client.js --bundle --format=esm --outfile=public/client.js\n" +
                "node server.js",
                "bash", "Terminal",
                "Look at the page source: the list is already in the HTML before any script runs."
            ),
        tutorialSection(
                "Step 6: Add the router",
                "Share the routes between both sides. The server needs a function that returns a new router, because each request gets its own.",
                "// routes.js, imported by both sides\n" +
                "import { Jetz } from '@daevsoft/jetz';\n" +
                "import { Router, route } from '@daevsoft/jetz/router';\n" +
                "import { main, p } from '@daevsoft/jetz/ui';\n" +
                "\n" +
                "export const createRouter = () => new Router(\n" +
                "    route('/', () => p('Home')),\n" +
                "    route('/about', () => p('About'))\n" +
                ");\n" +
                "export const Shell = () => main(Jetz.$route.browser());",
                "javascript", "routes.js",
                "The shell reads Jetz.$route, which the server sets for the duration of a render."
            ),
        tutorialSection(
                "Step 7: Answer with the right status",
                "Give renderToString() the requested URL. It also tells you the status code and any redirect from middleware.",
                "// server\n" +
                "const { html, head, status, redirect } = renderToString(Shell, {\n" +
                "    url: req.url,\n" +
                "    router: createRouter,\n" +
                "    hydratable: true\n" +
                "});\n" +
                "if (redirect) {\n" +
                "    res.writeHead(status, { location: redirect });\n" +
                "    return res.end();\n" +
                "}\n" +
                "res.statusCode = status; // 200, 403 or 404",
                "javascript", "server.js",
                "status is 200, 403 or 404, or 302 together with redirect."
            ),
        tutorialSection(
                "Step 8: Hydrate a routed app",
                "Install the router before hydrating, as you would before mounting.",
                "// client\n" +
                "Jetz.use(createRouter());\n" +
                "Jetz.hydrate(Shell, '#app');",
                "javascript", "client.js",
                "After hydration, navigation happens in the browser as usual."
            ),
        tutorialSection(
                "Prerender static pages",
                "No running server is needed when the content is known at build time. renderDocument() places a render into your built index.html. This documentation site is built this way.",
                "import { mkdir, readFile, writeFile } from 'node:fs/promises';\n" +
                "import { renderDocument, renderToString } from '@daevsoft/jetz/server';\n" +
                "import { Shell, createRouter } from './routes.js';\n" +
                "\n" +
                "const template = await readFile('dist/index.html', 'utf8');\n" +
                "for (const url of ['/', '/about']) {\n" +
                "    const result = renderToString(Shell, { url, router: createRouter, hydratable: true });\n" +
                "    await mkdir(`dist${url}`, { recursive: true });\n" +
                "    await writeFile(`dist${url}/index.html`, renderDocument(template, result));\n" +
                "}",
                "javascript", "prerender.js",
                "Run it after your bundler. A static host then serves dist/about/index.html for /about."
            ),
        div(css`mt-8`,
            h2(css`text-xl font-semibold text-white`, "Keeping hydration clean"),
            ul(css`mt-3 max-w-3xl list-disc space-y-2 pl-5 text-sm leading-7 text-zinc-400`,
                ...RULES.map(rule => li(rule))
            )
        )
    );
}
