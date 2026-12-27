import { RawWindowNode } from '../../BOM/RawWindow';

describe('shadow environment injection', () => {
    it('applies enumerable entries onto the node and reverts them afterwards', () => {
        const node = new RawWindowNode({});

        const applied = node.applyEnvironment({ first: 1, second: 'two' });

        expect(applied.sort()).toEqual(['first', 'second']);
        expect((node.node as unknown as Record<string, unknown>).first).toBe(1);
        expect((node.node as unknown as Record<string, unknown>).second).toBe('two');

        node.revertEnvironment(applied);

        expect(Reflect.has(node.node, 'first')).toBe(false);
        expect(Reflect.has(node.node, 'second')).toBe(false);
    });

    it('skips non-enumerable entries and keys already present on the node', () => {
        const node = new RawWindowNode({});
        Reflect.defineProperty(node.node, 'existing', {
            value: 'keep',
            enumerable: false,
            configurable: true,
        });

        const env: Record<PropertyKey, unknown> = { existing: 'override', added: 3 };
        Object.defineProperty(env, 'hidden', { value: 4, enumerable: false });

        const applied = node.applyEnvironment(env);

        expect(applied).toEqual(['added']);
        expect((node.node as unknown as Record<string, unknown>).existing).toBe('keep');
        expect((node.node as unknown as Record<string, unknown>).added).toBe(3);

        node.revertEnvironment(applied);

        expect(Reflect.has(node.node, 'added')).toBe(false);
        expect(Reflect.has(node.node, 'existing')).toBe(true);
    });
});
