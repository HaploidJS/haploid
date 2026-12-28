import { toArray } from '../toArray';
import { hasOwn } from '../hasOwn';

describe('array and object helpers', () => {
    it('toArray wraps single values and keeps arrays', () => {
        expect(toArray(1)).toEqual([1]);
        expect(toArray('a')).toEqual(['a']);
        expect(toArray([1, 2])).toEqual([1, 2]);
        expect(toArray([])).toEqual([]);
    });

    it('hasOwn detects own properties only', () => {
        const object = Object.create({ inherited: 1 });
        object.own = 2;

        expect(hasOwn(object, 'own')).toBe(true);
        expect(hasOwn(object, 'inherited')).toBe(false);
        expect(hasOwn(object, 'missing')).toBe(false);
        expect(hasOwn({ '0': 'x' }, 0)).toBe(true);
    });
});
