import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { renderToString, serialize } from '@daevsoft/jetz/server';
import { App } from './app.js';

const port = process.env.PORT ?? 3000;

createServer(async (req, res) => {
    try {
        if (req.url === '/client.js') {
            res.setHeader('content-type', 'text/javascript');
            return res.end(await readFile(new URL('public/client.js', import.meta.url)));
        }
        if (req.url !== '/') {
            res.statusCode = 404;
            return res.end('Not found');
        }

        // load your data here: rendering is synchronous
        const data = { title: 'Fruit', items: ['Apple', 'Mango'] };
        const { html, head } = renderToString(App, { data, hydratable: true });

        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${data.title}</title>${head}</head>
<body>
<div id="app">${html}</div>
<script type="application/json" id="jetz-data">${serialize(data)}</script>
<script type="module" src="/client.js"></script>
</body>
</html>`);
    } catch (error) {
        console.error(error);
        res.statusCode = 500;
        res.end('Something went wrong');
    }
}).listen(port, () => console.log(`http://localhost:${port}`));
