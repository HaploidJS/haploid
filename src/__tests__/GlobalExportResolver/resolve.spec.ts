import { getUniversalGlobalExportResolver } from '../../GlobalExportResolver';
import { uuid } from '../../../spec/test-utils';

describe('resolve', () => {
    it('resolved', async () => {
        const key = uuid();

        const resolvedKey = getUniversalGlobalExportResolver().resolve(() => {
            Reflect.set(window, key, 1);
        }, `${key}.js`);

        expect(resolvedKey).toEqual(key);
    });

    it('resolved failed', async () => {
        const key = uuid();

        expect(() => getUniversalGlobalExportResolver().resolve(() => {}, `${key}.js`)).toThrow(
            /Cannot find global exported object in/
        );
    });

    it('resolved repeatly if src equals', async () => {
        const key = uuid();

        const resolvedKey1 = getUniversalGlobalExportResolver().resolve(() => {
            Reflect.set(window, key, 1);
        }, `${key}.js`);

        const resolvedKey2 = getUniversalGlobalExportResolver().resolve(() => {
            Reflect.set(window, key, 1);
        }, `${key}.js`);

        // from cache
        expect(resolvedKey1).toEqual(resolvedKey2);
    });

    it('resolved repeatly failed if src not equals', async () => {
        const key = uuid();

        getUniversalGlobalExportResolver().resolve(() => {
            Reflect.set(window, key, 1);
        }, `${key}.js`);

        expect(() =>
            getUniversalGlobalExportResolver().resolve(() => {
                Reflect.set(window, key, 1);
            }, `${key}-2.js`)
        ).toThrow(/Cannot find global exported object in/);
    });

    it('resolves isolated windows concurrently without snapshot pollution', () => {
        const resolver = getUniversalGlobalExportResolver();
        const firstWindow: Record<string, unknown> = {};
        const secondWindow: Record<string, unknown> = {};
        const firstKey = uuid();
        const secondKey = uuid();

        // The baseline of each call must come from its own global.
        const resolvedFirst = resolver.resolve(
            () => {
                Reflect.set(firstWindow, firstKey, { mount() {}, unmount() {} });
            },
            `${firstKey}.js`,
            firstWindow as unknown as Window
        );

        const resolvedSecond = resolver.resolve(
            () => {
                Reflect.set(secondWindow, secondKey, { mount() {}, unmount() {} });
            },
            `${secondKey}.js`,
            secondWindow as unknown as Window
        );

        expect(resolvedFirst).toEqual(firstKey);
        expect(resolvedSecond).toEqual(secondKey);
        expect(firstWindow[firstKey]).toBeDefined();
        expect(secondWindow[secondKey]).toBeDefined();
    });
});
