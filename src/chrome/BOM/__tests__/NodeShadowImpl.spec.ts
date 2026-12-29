import { NodeShadowImpl } from '../NodeShadowImpl';

class TestShadow extends NodeShadowImpl<Record<PropertyKey, unknown>> {
    public get node(): Record<PropertyKey, unknown> {
        return this.shadow as Record<PropertyKey, unknown>;
    }

    protected get debugName(): string {
        return 'test:node-shadow';
    }

    public onDestroy(): void {
        //
    }

    public onLoad(): void {
        //
    }

    public onLoading(): void {
        //
    }
}

describe('NodeShadowImpl', () => {
    it('applies the enumerable environment to the node', () => {
        const shadow = new TestShadow({});
        const env = { a: 1, b: 2 };

        const applied = shadow.applyEnvironment(env);

        expect(applied).toStrictEqual(['a', 'b']);
        expect(shadow.node.a).toBe(1);
    });

    it('skips the properties that the node already has', () => {
        const shadow = new TestShadow({ a: 'original' });

        const applied = shadow.applyEnvironment({ a: 'new', b: 2 });

        expect(applied).toStrictEqual(['b']);
        expect(shadow.node.a).toBe('original');
    });

    it('warns when a property cannot be applied', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        // A frozen node does not accept a new property.
        const shadow = new TestShadow(Object.freeze({}) as Record<PropertyKey, unknown>);

        const applied = shadow.applyEnvironment({ locked: 2 });

        expect(applied).toStrictEqual([]);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Save locked in node failed'), expect.anything());

        warn.mockRestore();
    });

    it('reverts the applied properties', () => {
        const shadow = new TestShadow({});

        shadow.applyEnvironment({ a: 1 });
        shadow.revertEnvironment(['a']);

        expect('a' in shadow.node).toBe(false);
    });

    it('warns when a property cannot be reverted', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const shadow = new TestShadow({});

        Object.defineProperty(shadow.node, 'locked', { value: 1, configurable: false, enumerable: true });

        shadow.revertEnvironment(['locked']);

        expect(warn).toHaveBeenCalledWith('Failed to delete locked from node.');

        warn.mockRestore();
    });
});
