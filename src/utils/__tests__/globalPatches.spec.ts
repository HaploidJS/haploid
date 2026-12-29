import {
    getGlobalPatchIds,
    getGlobalPatchKeys,
    registerGlobalPatch,
    restoreAllGlobalPatches,
    restoreGlobalPatch,
} from '../globalPatches';

describe('global patches', () => {
    afterEach(() => {
        restoreAllGlobalPatches();
    });

    it('installs a patch and remembers it', () => {
        const host: Record<string, unknown> = { value: 1 };

        registerGlobalPatch({
            id: 'test.patch',
            globalKey: 'test.key',
            install: (): void => {
                host.value = 2;
            },
            restore: (): void => {
                host.value = 1;
            },
        });

        expect(host.value).toBe(2);
        expect(getGlobalPatchIds()).toContain('test.patch');
        expect(getGlobalPatchKeys()).toContain('test.key');
    });

    it('restores a patch and forgets it', () => {
        const host: Record<string, unknown> = { value: 1 };

        registerGlobalPatch({
            id: 'test.patch',
            install: (): void => {
                host.value = 2;
            },
            restore: (): void => {
                host.value = 1;
            },
        });

        restoreGlobalPatch('test.patch');

        expect(host.value).toBe(1);
        expect(getGlobalPatchIds()).not.toContain('test.patch');
    });

    it('ignores an unknown patch', () => {
        expect(() => restoreGlobalPatch('nope')).not.toThrow();
    });

    it('restores the newest patch first', () => {
        const order: string[] = [];

        registerGlobalPatch({
            id: 'test.first',
            install: (): void => undefined,
            restore: (): void => {
                order.push('first');
            },
        });

        registerGlobalPatch({
            id: 'test.second',
            install: (): void => undefined,
            restore: (): void => {
                order.push('second');
            },
        });

        restoreAllGlobalPatches();

        expect(order).toStrictEqual(['second', 'first']);
        expect(getGlobalPatchIds()).toHaveLength(0);
    });

    it('replaces a patch registered under the same id', () => {
        const order: string[] = [];

        registerGlobalPatch({
            id: 'test.patch',
            install: (): void => undefined,
            restore: (): void => {
                order.push('old');
            },
        });

        registerGlobalPatch({
            id: 'test.patch',
            install: (): void => undefined,
            restore: (): void => {
                order.push('new');
            },
        });

        expect(order).toStrictEqual(['old']);
        expect(getGlobalPatchIds()).toStrictEqual(['test.patch']);
    });
});
