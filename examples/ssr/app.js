// Run with: node packages/jetz/src/jetz-ssr-cli.js examples/ssr/app.js
import { stateOf } from '@daevsoft/jetz';
import { a, button, div, h1, li, p, title, ul } from '@daevsoft/jetz/ui';
import { asLink, route } from '@daevsoft/jetz/router';
import { defineApp } from '@daevsoft/jetz/ssr';

const products = [{ id: '1', name: 'Apple' }, { id: '2', name: 'Mango' }];

function Home({ data }) {
    const count = stateOf(0);
    return div(
        h1('Products'),
        ul(data.map(item => li(a(asLink(`product/${item.id}`), item.name)))),
        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count)
    );
}

const Product = ({ data }) => div(h1(data?.name ?? 'Unknown product'), p(a(asLink('/'), 'Back')));

export default defineApp({
    ssr: true,
    routes: [
        route('/', { component: Home, load: () => products, head: () => title('Products') }),
        route('product/:id', {
            component: Product,
            load: ({ params }) => products.find(item => item.id === params.id) ?? null,
            head: ({ data }) => title(data?.name ?? 'Unknown product')
        })
    ]
});
