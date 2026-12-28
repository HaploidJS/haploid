import { NavigationHistory } from '../NavigationHistory';
import type { RouterNavigation } from '../types';

function navigation(path: string): RouterNavigation {
    return {
        newUrl: `https://localhost${path}`,
        newState: null,
        oldUrl: 'https://localhost/',
        oldState: null,
    };
}

describe('NavigationHistory', () => {
    it('records navigations and exposes the newest as top', () => {
        const history = new NavigationHistory(navigation('/'));

        history.record(navigation('/a'));
        history.record(navigation('/b'));

        expect(history.top.newUrl).toBe('https://localhost/b');
    });

    it('cancels only when the navigation is at the top', () => {
        const history = new NavigationHistory(navigation('/'));

        const older = navigation('/older');
        const newer = navigation('/newer');
        history.record(older);
        history.record(newer);

        expect(history.cancel(older)).toBe(false);
        expect(history.cancel(newer)).toBe(true);
    });

    it('confirms a navigation so earlier records are dropped', () => {
        const history = new NavigationHistory(navigation('/'));

        const pending = navigation('/pending');
        history.record(pending);
        history.confirm(pending);

        expect(history.top.isCanceled).toBe(false);
        expect(history.current().newUrl).toBe('https://localhost/pending');
    });
});
