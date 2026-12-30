import { isSharedDependency, loadSharedDependency, resolveExternals } from '../sharedDependencies';

describe('sharedDependencies', () => {
    it('recognises a shared dependency', () => {
        expect(isSharedDependency({ src: 'a.js', global: 'A' })).toBe(true);
        expect(isSharedDependency({ src: 'a.js' })).toBe(false);
        expect(isSharedDependency({ global: 'A' })).toBe(false);
        expect(isSharedDependency(null)).toBe(false);
        expect(isSharedDependency({})).toBe(false);
    });

    it('loads a dependency and reads the global it exposes', async () => {
        const value = (await loadSharedDependency({
            src: 'http://localhost:10810/shared/react.js',
            global: 'React',
        })) as { version: string };

        expect(value.version).toBe('mock-18');
    });

    it('loads the same dependency only once', async () => {
        const dependency = {
            src: 'http://localhost:10810/shared/react.js',
            global: 'React',
        };

        const [first, second] = await Promise.all([loadSharedDependency(dependency), loadSharedDependency(dependency)]);

        expect(first).toBe(second);
    });

    it('rejects when the script does not expose the global', async () => {
        await expect(
            loadSharedDependency({ src: 'http://localhost:10810/shared/react.js', global: 'NotThere' })
        ).rejects.toThrow(/did not expose NotThere/);
    });

    it('resolves a mix of plain values and shared dependencies', async () => {
        const resolved = await resolveExternals({
            plain: { marker: 1 },
            react: { src: 'http://localhost:10810/shared/react.js', global: 'React' },
        });

        expect(resolved.plain).toStrictEqual({ marker: 1 });
        expect(resolved.react).toMatchObject({ version: 'mock-18' });
    });

    it('resolves nothing without externals', async () => {
        await expect(resolveExternals(undefined)).resolves.toStrictEqual({});
    });
});
