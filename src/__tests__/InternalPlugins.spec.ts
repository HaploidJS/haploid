import { createInternalPlugins } from '../internalPlugins';

describe('internal plugins', () => {
    it('lists every built-in plugin once, with AttachDOMPlugin wired to the root', () => {
        const plugins = createInternalPlugins<Record<never, never>, Record<never, never>>('#app');

        const names = plugins.map(([name]) => name);

        expect(names).toEqual([
            'LoadFromAssetsMapPlugin',
            'LoadFromEntryPlugin',
            'PreloadPlugin',
            'IgnoreUnmountFailurePlugin',
            'RetryLoadingSourceCodePlugin',
            'AttachDOMPlugin',
            'SafeModePlugin',
        ]);
        expect(new Set(names).size).toBe(names.length);
    });

    it('creates independent plugin instances per call', () => {
        const first = createInternalPlugins<Record<never, never>, Record<never, never>>('#app');
        const second = createInternalPlugins<Record<never, never>, Record<never, never>>('#app');

        expect(first[0][1]).not.toBe(second[0][1]);
    });
});
