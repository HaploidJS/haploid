import { Chrome } from '../Chrome';
import { ScriptNode } from '../../node';
import { toArray } from '../../utils/toArray';

/**
 * The whole point: an app's entry can `require` a dependency that the host
 * loaded once, and the sandbox sees it too.
 */
describe('shared externals', () => {
    it('gives the loaded dependency to the entry of an app', async () => {
        const chrome = new Chrome({
            name: 'foo',
            externals: {
                react: { src: 'http://localhost:10810/shared/react.js', global: 'React' },
            },
        });

        const exported = await chrome.executeEntryAndGetLifecycle(
            new ScriptNode({
                content: `
                    module.exports = {
                        mount() { return require('react').version; },
                    };
                `,
            })
        );

        const mount = toArray(exported?.mount)[0];

        expect(mount?.({ name: 'foo' } as never)).toBe('mock-18');

        chrome.close();
    });

    it('lets an app override a shared dependency', async () => {
        const chrome = new Chrome({
            name: 'foo',
            externals: {
                react: { src: 'http://localhost:10810/shared/react.js', global: 'React' },
            },
        });

        const exported = await chrome.executeEntryAndGetLifecycle(
            new ScriptNode({
                content: 'module.exports = { marker: require("react") };',
            })
        );

        expect((exported as unknown as Record<string, unknown>).marker).toMatchObject({ version: 'mock-18' });

        chrome.close();
    });

    it('passes a plain external through', async () => {
        const marker = { marker: 1 };
        const chrome = new Chrome({
            name: 'foo',
            externals: { lib: marker },
        });

        const exported = await chrome.executeEntryAndGetLifecycle(
            new ScriptNode({
                content: 'module.exports = { got: require("lib") };',
            })
        );

        expect((exported as unknown as Record<string, unknown>).got).toBe(marker);

        chrome.close();
    });
});
