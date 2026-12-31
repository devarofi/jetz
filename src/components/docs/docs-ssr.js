import { a, code, css, div, h2, li, ol, p, table, tbody, td, th, thead, tr, ul } from "../../lib/jetz-ui.js";
import { codeBlock, lesson } from "./docs-layout.js";

const text = (...lines) => lines.join("\n");

const paragraph = content => p(css`mt-2 max-w-3xl text-sm leading-7 text-zinc-400`, content);

/** A code block labelled with the file it belongs in. */
function file(filename, language, source, explanation = null) {
    return div(css`mt-4`, codeBlock(source, language, filename, language.toUpperCase(), explanation));
}

function section(title, summary, ...content) {
    return div(css`mt-10`,
        h2(css`text-xl font-semibold text-white`, title),
        summary == null ? null : paragraph(summary),
        ...content
    );
}

const list = (tag, style, items) => tag(css`mt-3 max-w-3xl ${style} space-y-2 pl-5 text-sm leading-7 text-zinc-400`,
    ...items.map(item => li(item))
);

function rows(title, summary, columns, data) {
    return section(title, summary,
        div(css`mt-4 max-w-4xl overflow-x-auto`,
            table(css`w-full text-left text-sm leading-6`,
                thead(tr(...columns.map(column => th(css`border-b border-zinc-800 py-2 pr-4 font-semibold text-white`, column)))),
                tbody(...data.map(([name, value]) => tr(
                    td(css`border-b border-zinc-800 py-2 pr-4 align-top`, code(css`text-emerald-300`, name)),
                    td(css`border-b border-zinc-800 py-2 text-zinc-400`, value)
                )))
            )
        )
    );
}

const SCAFFOLDS = [
    ["/downloads/jetz-ssr-simple.zip", "Simple SSR (.zip)",
        "One app.js with ssr: true. Uses Jetz 1.6.0 or newer."],
    ["/downloads/jetz-ssr-manual.zip", "Manual SSR (.zip)",
        "Your own server.js, client.js and esbuild build. Uses Jetz 1.5.0 or newer."]
];

function scaffoldSection() {
    return section("Download a starter", "Unzip, then run npm install and npm start. Or follow the steps below to build one yourself.",
        ...SCAFFOLDS.map(([href, label, summary]) =>
            a({ href, download: "" },
                css`mt-3 block max-w-3xl rounded-xl border border-zinc-800 px-4 py-3 text-sm`,
                div(css`font-semibold text-emerald-300`, label),
                div(css`mt-1 leading-6 text-zinc-400`, summary)
            )
        )
    );
}

const REQUEST_STEPS = [
    "A browser asks for /product/1. The server finds the route that matches.",
    "Its middleware runs, then load() fetches the data.",
    "The component is rendered to HTML, with the title and meta tags from head().",
    "The browser shows that HTML at once, before any JavaScript.",
    "app.js loads in the browser and hydrates: it connects events and state to the HTML already there.",
    "Following a link from then on stays in the browser, and load() runs there."
];

const PROJECT = text(
    "my-shop/",
    "  package.json",
    "  app.js          routes and page settings",
    "  pages.js        your components",
    "  data.js         your data",
    "  public/         files sent as they are",
    "    style.css"
);

const DATA_JS = text(
    "const products = [",
    "    { id: '1', name: 'Apple', price: 3 },",
    "    { id: '2', name: 'Mango', price: 5 }",
    "];",
    "",
    "export const listProducts = () => products;",
    "export const findProduct = id => products.find(item => item.id === id) ?? null;"
);

const PAGES_JS = text(
    "import { stateOf } from '@daevsoft/jetz';",
    "import { a, button, div, h1, li, p, ul } from '@daevsoft/jetz/ui';",
    "import { asLink } from '@daevsoft/jetz/router';",
    "",
    "// data holds what the route's load() returned",
    "export const Home = ({ data }) => div(",
    "    h1('Products'),",
    "    ul(data.map(item => li(a(asLink(`product/${item.id}`), item.name)))),",
    "    Counter()",
    ");",
    "",
    "export function Counter() {",
    "    // create state inside a function, so two visitors never share it",
    "    const count = stateOf(0);",
    "    return button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count);",
    "}",
    "",
    "export const Product = ({ data }) => div(",
    "    h1(data?.name ?? 'Unknown product'),",
    "    p(data ? `Price: $${data.price}` : ''),",
    "    p(a(asLink('/'), 'Back'))",
    ");",
    "",
    "export const NotFound = () => div(h1('Page not found'), p(a(asLink('/'), 'Go home')));"
);

const APP_JS = text(
    "import { Jetz } from '@daevsoft/jetz';",
    "import { a, div, link, meta, nav, title } from '@daevsoft/jetz/ui';",
    "import { asLink, route } from '@daevsoft/jetz/router';",
    "import { defineApp } from '@daevsoft/jetz/ssr';",
    "import { findProduct, listProducts } from './data.js';",
    "import { Home, NotFound, Product } from './pages.js';",
    "",
    "// the frame around every page",
    "const Shell = () => div(",
    "    link({ rel: 'stylesheet', href: '/style.css' }),",
    "    nav(a(asLink('/'), 'My shop')),",
    "    Jetz.$route.browser()   // the current page goes here",
    ");",
    "",
    "export default defineApp({",
    "    ssr: true,",
    "    title: 'My shop',",
    "    meta: { description: 'Fresh fruit' },",
    "    shell: Shell,",
    "    notFound: NotFound,",
    "    routes: [",
    "        route('/', { component: Home, load: () => listProducts() }),",
    "        route('product/:id', {",
    "            component: Product,",
    "            load: ({ params }) => findProduct(params.id),",
    "            head: ({ data }) => [",
    "                title(data ? `${data.name} | My shop` : 'Unknown product'),",
    "                meta({ name: 'description', content: data ? `Buy ${data.name}` : 'Not found' })",
    "            ]",
    "        })",
    "    ]",
    "});"
);

const STYLE_CSS = text(
    "body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; }",
    "nav a { font-weight: bold; }"
);

const API_JS = text(
    "// the server cannot complete an address such as '/api': give the full URL",
    "const API = 'https://api.example.com';",
    "",
    "const get = async path => {",
    "    const response = await fetch(API + path);",
    "    if (response.status === 404) return null;",
    "    if (!response.ok) throw new Error(`API answered ${response.status}`);",
    "    return response.json();",
    "};",
    "",
    "export const listProducts = () => get('/products');",
    "export const findProduct = id => get(`/products/${id}`);"
);

const AUTH_SERVER_JS = text(
    "import { createServer } from 'node:http';",
    "import { randomUUID } from 'node:crypto';",
    "import { createHandler } from '@daevsoft/jetz/ssr/server';",
    "",
    "const sessions = new Map();   // use a database in a real app",
    "const pages = await createHandler({ entry: 'app.js' });",
    "",
    "const sessionId = req => /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];",
    "const cookie = (value, extra = '') => `sid=${value}; HttpOnly; Secure; SameSite=Lax; Path=/${extra}`;",
    "",
    "createServer(async (req, res) => {",
    "    if (req.url === '/api/login' && req.method === 'POST') {",
    "        let body = '';",
    "        for await (const chunk of req) body += chunk;",
    "        const { name, password } = JSON.parse(body);",
    "        // check the password your own way",
    "        if (password !== 'secret') return res.writeHead(401).end();",
    "        const sid = randomUUID();",
    "        sessions.set(sid, { name });",
    "        return res.writeHead(204, { 'set-cookie': cookie(sid) }).end();",
    "    }",
    "    if (req.url === '/api/logout' && req.method === 'POST') {",
    "        sessions.delete(sessionId(req));",
    "        return res.writeHead(204, { 'set-cookie': cookie('', '; Max-Age=0') }).end();",
    "    }",
    "    if (req.url === '/api/me') {",
    "        const user = sessions.get(sessionId(req));",
    "        res.writeHead(user ? 200 : 401, { 'content-type': 'application/json' });",
    "        return res.end(JSON.stringify(user ?? null));",
    "    }",
    "    return pages(req, res);",
    "}).listen(process.env.PORT ?? 3000);"
);

const AUTH_JS = text(
    "import { a, button, div, form, h1, input, p } from '@daevsoft/jetz/ui';",
    "import { asLink, route } from '@daevsoft/jetz/router';",
    "import { Middleware } from '@daevsoft/jetz/middleware';",
    "",
    "class Auth extends Middleware {",
    "    next() {",
    "        // this.request is set on the server only; in the browser the API decides",
    "        if (!this.request) return true;",
    "        return this.request.cookies.sid ? true : this.redirect('/login');",
    "    }",
    "}",
    "",
    "async function signIn(event) {",
    "    event.preventDefault();",
    "    const body = JSON.stringify(Object.fromEntries(new FormData(event.target)));",
    "    const response = await fetch('/api/login', { method: 'POST', body });",
    "    // a full load, so the server renders the page as this user",
    "    if (response.ok) window.location.href = '/account';",
    "    else alert('Wrong name or password');",
    "}",
    "",
    "const signOut = async () => {",
    "    await fetch('/api/logout', { method: 'POST' });",
    "    window.location.href = '/login';",
    "};",
    "",
    "const Login = () => form({ onsubmit: signIn },",
    "    input({ name: 'name', placeholder: 'Name' }),",
    "    input({ name: 'password', type: 'password', placeholder: 'secret' }),",
    "    button({ type: 'submit' }, 'Sign in')",
    ");",
    "",
    "const Account = ({ data }) => data",
    "    ? div(h1(`Hello ${data.name}`), button({ type: 'button', onclick: signOut }, 'Sign out'))",
    "    : p(a(asLink('login'), 'Please sign in'));",
    "",
    "export const authRoutes = [",
    "    route('login', Login),",
    "    route('account', {",
    "        middlewares: [Auth],",
    "        component: Account,",
    "        load: ({ fetch }) => fetch('/api/me').then(res => res.ok ? res.json() : null)",
    "    })",
    "];"
);

const OWN_SERVER_JS = text(
    "import { createServer } from 'node:http';",
    "import { createHandler } from '@daevsoft/jetz/ssr/server';",
    "",
    "const pages = await createHandler({ entry: 'app.js' });",
    "",
    "createServer((req, res) => {",
    "    // your own endpoints come first",
    "    if (req.url === '/api/health') {",
    "        res.setHeader('content-type', 'application/json');",
    "        return res.end(JSON.stringify({ ok: true }));",
    "    }",
    "    // everything else is your app",
    "    return pages(req, res);",
    "}).listen(process.env.PORT ?? 3000);"
);

const MANUAL_APP_JS = text(
    "// Imported by both the server and the browser.",
    "import { listOf, loop, stateOf } from '@daevsoft/jetz';",
    "import { button, div, h1, li, ul } from '@daevsoft/jetz/ui';",
    "",
    "export function App(data) {",
    "    const count = stateOf(0);",
    "    const items = listOf(...data.items);",
    "",
    "    return div(",
    "        h1(data.title),",
    "        ul(loop(items, item => li(item))),",
    "        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count)",
    "    );",
    "}"
);

const MANUAL_SERVER_JS = text(
    "import { createServer } from 'node:http';",
    "import { readFile } from 'node:fs/promises';",
    "import { renderToString, serialize } from '@daevsoft/jetz/server';",
    "import { App } from './app.js';",
    "",
    "const port = process.env.PORT ?? 3000;",
    "",
    "createServer(async (req, res) => {",
    "    try {",
    "        if (req.url === '/client.js') {",
    "            res.setHeader('content-type', 'text/javascript');",
    "            return res.end(await readFile(new URL('public/client.js', import.meta.url)));",
    "        }",
    "        if (req.url !== '/') {",
    "            res.statusCode = 404;",
    "            return res.end('Not found');",
    "        }",
    "",
    "        // 1. load your data first: rendering is synchronous",
    "        const data = { title: 'Fruit', items: ['Apple', 'Mango'] };",
    "        // 2. render the app to HTML",
    "        const { html, head } = renderToString(App, { data, hydratable: true });",
    "",
    "        // 3. send the HTML, the same data, and the client script",
    "        res.setHeader('content-type', 'text/html; charset=utf-8');",
    "        res.end(`<!doctype html>",
    "<html lang=\"en\">",
    "<head><meta charset=\"utf-8\"><title>${data.title}</title>${head}</head>",
    "<body>",
    "<div id=\"app\">${html}</div>",
    "<script type=\"application/json\" id=\"jetz-data\">${serialize(data)}</script>",
    "<script type=\"module\" src=\"/client.js\"></script>",
    "</body>",
    "</html>`);",
    "    } catch (error) {",
    "        console.error(error);",
    "        res.statusCode = 500;",
    "        res.end('Something went wrong');",
    "    }",
    "}).listen(port, () => console.log(`http://localhost:${port}`));"
);

const MANUAL_CLIENT_JS = text(
    "import { Jetz } from '@daevsoft/jetz';",
    "import { App } from './app.js';",
    "",
    "const data = JSON.parse(document.getElementById('jetz-data').textContent);",
    "",
    "// take over the server's HTML instead of building it again",
    "Jetz.hydrate(() => App(data), '#app', {",
    "    onMismatch: info => console.warn('hydration mismatch', info)",
    "});"
);

const OPTIONS = [
    ["routes", "Required. Your pages, written as for the router, including group() and middleware."],
    ["ssr", "Render on the server. false by default; a route's own ssr wins."],
    ["title", "Title of pages whose route sets none."],
    ["icon", "Address of the favicon, such as /icon.png in public/."],
    ["meta", "Tags by name, such as description. Keys starting with og: become properties."],
    ["lang", "The language of the page. The default is en."],
    ["shell", "The frame around the page. Put Jetz.$route.browser() where the page goes."],
    ["notFound", "Shown, with status 404, when no route matches."],
    ["target", "Id of the element the app lives in. The default is app."]
];

const PROBLEMS = [
    ["must export default defineApp", "app.js has to end with export default defineApp({ ... })."],
    ["Cannot find package 'jsdom'", "Run npm install jsdom. The server needs it to render."],
    ["404 for your own file", "Import it by relative path with the .js ending: './pages.js', not './pages'."],
    ["Failed to parse URL", "In load(), use the fetch it receives. Plain fetch() on the server needs a full address."],
    ["hydration mismatch", "The server and the browser built different HTML. Look for dates, random numbers or values read from the browser."],
    ["changes do not show", "There is no hot reload. Stop the server and start it again."]
];

const NOTES = [
    "Everything app.js imports is sent to the browser. Keep secrets and database queries behind an API.",
    "Without your own bundler, the browser only gets the files app.js imports by relative path, plus Jetz. No other npm packages, CSS imports or TypeScript.",
    "Write HTML the browser will not rewrite: put tr inside tbody, never a div inside a p.",
    "Use onMount() for code that touches the DOM. It never runs on the server."
];

export function DocsSsr() {
    return lesson("/docs/ssr", "Application", "Render on the server, then hydrate",
        "Build a small shop whose pages arrive as real HTML, so visitors and search engines see the content before any JavaScript runs. No bundler is needed.",
        scaffoldSection(),

        section("Before you start", "You need Node 22.15 or newer and Jetz 1.6.0 or newer. Check Node with node --version. You will make these files:",
            file("Folder", "plaintext", PROJECT)
        ),
        section("Step 1: Create the project", "Run these in a terminal, one line at a time. The fourth line lets Node read import statements.",
            file("Terminal", "bash", text(
                "mkdir my-shop",
                "cd my-shop",
                "npm init -y",
                "npm pkg set type=module",
                "npm install @daevsoft/jetz jsdom"
            ), "jsdom is the DOM the server renders into.")
        ),
        section("Step 2: Add some data", "Start with a plain array. You can swap it for an API later without touching your pages.",
            file("data.js", "javascript", DATA_JS)
        ),
        section("Step 3: Write the pages", "A page is a function that returns elements. It runs on the server for the first view and in the browser afterwards.",
            file("pages.js", "javascript", PAGES_JS, "asLink() makes a link that changes page without reloading.")
        ),
        section("Step 4: Connect them in app.js", "The server and the browser both start from this file.",
            file("app.js", "javascript", APP_JS, "load() fetches a page's data, and head() sets its title and meta tags. Both run on the server, so search engines see them.")
        ),
        section("Step 5: Add a stylesheet", "Anything in public/ is served as it is: CSS, images, fonts.",
            file("public/style.css", "css", STYLE_CSS)
        ),
        section("Step 6: Run it", "Then open http://localhost:3000.",
            file("Terminal", "bash", "npx jetz-ssr app.js --port 3000",
                "To check that the server rendered the page, use View Page Source: the product names are already in the HTML.")
        ),

        section("What happens on a request", null, list(ol, "list-decimal", REQUEST_STEPS)),
        section("Load from an API", "Change only data.js. load() may return a promise. If it throws, the server answers with status 500.",
            file("data.js", "javascript", API_JS)
        ),
        section("Pages behind a login", "Keep the session in an HttpOnly cookie, not in localStorage: the server can read it, and scripts cannot. The fetch that load() receives sends that cookie from the server too, so a private page is rendered with the visitor's own data. Needs Jetz 1.7.0 or newer.",
            file("auth.js", "javascript", AUTH_JS, "In app.js, import authRoutes and add ...authRoutes to routes."),
            file("server.js", "javascript", AUTH_SERVER_JS, "Start it with node server.js. Sign in with any name and the password secret."),
            list(ul, "list-disc", [
                "Protect the data in your API. Middleware only decides what is shown.",
                "Never put a token or API key in what load() returns: it is written into the HTML.",
                "A page rendered for a request with cookies is sent with cache-control: private, no-store.",
                "load() relative addresses reach this server. For an API elsewhere, set origin on createHandler(), or ORIGIN for jetz-ssr. The cookie is sent to that origin only, so use it for an API you trust with the session.",
                "Behind HTTPS in Node itself, set origin to your own https address."
            ])
        ),
        section("Add your own endpoints", "createHandler() gives you a request handler, so your app can share a server with your API.",
            file("server.js", "javascript", OWN_SERVER_JS, "Start it with node server.js instead of jetz-ssr.")
        ),
        section("Put it online", "Use any host that runs a Node process. Add a start script; the host runs npm start and sets PORT.",
            file("Terminal", "bash", "npm pkg set scripts.start=\"jetz-ssr app.js\"\nnpm start")
        ),

        rows("Options", "Everything defineApp() accepts.", ["Option", "What it does"], OPTIONS),
        rows("If something goes wrong", null, ["You see", "What to do"], PROBLEMS),
        section("Good to know", null, list(ul, "list-disc", NOTES)),

        section("The manual way", "Use this when you want your own server and bundler. defineApp() and load() are not involved: you fetch the data, render it and hydrate it yourself. Create a project as in step 1, then install a bundler with npm install --save-dev esbuild.",
            file("app.js", "javascript", MANUAL_APP_JS, "The component, shared by both sides."),
            file("server.js", "javascript", MANUAL_SERVER_JS),
            file("client.js", "javascript", MANUAL_CLIENT_JS),
            file("Terminal", "bash", text(
                "npx esbuild client.js --bundle --format=esm --outfile=public/client.js",
                "node server.js"
            ), "Build again after changing app.js or client.js. renderDocument() can write static pages at build time.")
        )
    );
}
