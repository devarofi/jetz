// The only file the server and the browser need.
import { route } from '@daevsoft/jetz/router';
import { defineApp } from '@daevsoft/jetz/ssr';
import { Home, Product, findProduct } from './pages/pages.js';

export default defineApp({
    ssr: true,
    title: 'My shop',
    icon: '/icon.svg',
    meta: { description: 'A small Jetz shop' },
    lang: 'en',
    routes: [
        route('/', Home),
        route('product/:id', {
            component: Product,
            load: ({ params }) => findProduct(params.id)
        })
    ]
});
