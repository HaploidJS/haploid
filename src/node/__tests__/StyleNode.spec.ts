import { StyleNode } from '../StyleNode';

describe('StyleNode', () => {
    describe('isValid', () => {
        it('accepts a stylesheet link', () => {
            expect(new StyleNode({ owner: 'http://localhost/', href: 'a.css' }).isValid).toBe(true);
        });

        it('accepts an inline style', () => {
            expect(new StyleNode({ owner: 'http://localhost/', content: 'a{}' }).isValid).toBe(true);
        });

        it('rejects a disabled stylesheet', () => {
            expect(new StyleNode({ owner: 'http://localhost/', href: 'a.css', disabled: true }).isValid).toBe(false);
        });

        it('rejects a rel that is not a stylesheet', () => {
            expect(new StyleNode({ owner: 'http://localhost/', href: 'a.css', rel: 'preload' }).isValid).toBe(false);
        });

        it('rejects a node without href and content', () => {
            expect(new StyleNode({ owner: 'http://localhost/' }).isValid).toBe(false);
        });

        it('rejects a type that is not text/css', () => {
            expect(new StyleNode({ owner: 'http://localhost/', href: 'a.css', type: 'text/less' }).isValid).toBe(false);
        });
    });

    describe('toString', () => {
        it('describes an inline style', () => {
            expect(new StyleNode({ owner: 'http://localhost/', content: 'a{}' }).toString()).toBe('<style>a{}</style>');
        });

        it('describes an inline style with a type', () => {
            expect(new StyleNode({ owner: 'http://localhost/', content: 'a{}', type: 'text/css' }).toString()).toBe(
                '<style type=text/css>a{}</style>'
            );
        });

        it('cuts a long inline style', () => {
            const content = 'a'.repeat(60);
            const node = new StyleNode({ owner: 'http://localhost/', content }).toString();

            expect(node).toContain('...');
            expect(node).toContain('</style>');
        });

        it('describes a link', () => {
            const node = new StyleNode({
                owner: 'http://localhost/',
                href: 'a.css',
                rel: 'stylesheet',
                media: 'screen',
                type: 'text/css',
                disabled: true,
                crossOrigin: 'anonymous',
            });

            expect(node.toString()).toBe(
                '<link href="a.css" type=text/css media=screen rel="stylesheet" disabled crossorigin="anonymous"></link>'
            );
        });
    });

    describe('downloadContent', () => {
        it('resolves the inline content', async () => {
            await expect(new StyleNode({ owner: 'http://localhost/', content: 'a{}' }).downloadContent()).resolves.toBe(
                'a{}'
            );
        });

        it('downloads the href', async () => {
            const node = new StyleNode({
                owner: 'http://localhost/',
                href: 'http://localhost:10810/downloader/share.js',
            });

            const content = await node.downloadContent();

            expect(content).toContain('var a');
            expect(node.props.content).toBe(content);
        });

        it('asks for credentials when the cross origin is use-credentials', async () => {
            const node = new StyleNode({
                owner: 'http://localhost/',
                href: 'http://localhost:10810/downloader/share.js',
                crossOrigin: 'use-credentials',
            });

            await expect(node.downloadContent()).resolves.toContain('var a');
        });
    });
});
