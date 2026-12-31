import { describe, it, expect, beforeEach } from 'vitest';
import { JetzSession, sessionOf } from '../src/lib/jetz-session.js';

beforeEach(() => sessionStorage.clear());

describe('session storage keys', () => {
	it('keeps stores with their own key apart', () => {
		const cart = sessionOf({ items: 0 }, 'cart');
		const prefs = sessionOf({ theme: 'light' }, 'prefs');
		cart.items = 2;
		prefs.theme = 'dark';
		expect(sessionOf({}, 'cart').items).toBe(2);
		expect(sessionOf({}, 'prefs').theme).toBe('dark');
		new JetzSession({}, 'cart').destroy();
		expect(sessionOf({}, 'prefs').theme).toBe('dark');
	});

	it('still uses app_session when no key is given', () => {
		sessionOf({ a: 1 });
		expect(JSON.parse(sessionStorage.getItem('app_session'))).toEqual({ a: 1 });
	});

	it('adds defaults that the stored data does not have yet', () => {
		sessionStorage.setItem('app_session', '{"theme":"dark"}');
		const store = sessionOf({ theme: 'light', density: 'compact' });
		expect(store.theme).toBe('dark');
		expect(store.density).toBe('compact');
	});
});
