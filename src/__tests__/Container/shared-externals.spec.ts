import { ManualContainer } from '../../index';

const SHARED_REACT = { src: 'http://localhost:10810/shared/react.js', global: 'React' };

describe('container externals', () => {
    let container: ManualContainer;

    afterEach(() => container?.destroy());

    it('gives the same externals to every app', () => {
        container = new ManualContainer({
            name: 'root',
            root: '#app',
            externals: { react: SHARED_REACT },
        });

        container.registerApps([
            { name: 'foo', lifecycle: { mount: async () => {}, unmount: async () => {} } },
            { name: 'bar', lifecycle: { mount: async () => {}, unmount: async () => {} } },
        ]);

        for (const app of container.apps) {
            expect(app.options.externals).toStrictEqual({ react: SHARED_REACT });
        }
    });

    it('lets an app override a key', () => {
        const own = { src: 'http://localhost:10810/shared/other.js', global: 'Other' };

        container = new ManualContainer({
            name: 'root',
            root: '#app',
            externals: { react: SHARED_REACT, shared: { marker: 1 } },
        });

        container.registerApps([
            {
                name: 'foo',
                externals: { react: own },
                lifecycle: { mount: async () => {}, unmount: async () => {} },
            },
        ]);

        expect(container.apps[0].options.externals).toStrictEqual({
            react: own,
            shared: { marker: 1 },
        });
    });
});
