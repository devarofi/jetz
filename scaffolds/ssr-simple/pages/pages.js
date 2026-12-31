import { stateOf } from '@daevsoft/jetz';
import { a, button, div, h1, li, p, ul } from '@daevsoft/jetz/ui';
import { asLink } from '@daevsoft/jetz/router';

const products = [{ id: '1', name: 'Apple' }, { id: '2', name: 'Mango' }];

// replace this with a fetch() to your API: it also runs in the browser
export const findProduct = id => products.find(item => item.id === id) ?? null;

export function Home() {
    const count = stateOf(0);
    return div(
        h1('Products'),
        ul(products.map(item => li(a(asLink(`product/${item.id}`), item.name)))),
        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count)
    );
}

export const Product = ({ data }) => div(
    h1(data?.name ?? 'Unknown product'),
    p(a(asLink('/'), 'Back'))
);
