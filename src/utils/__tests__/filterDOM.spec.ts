import { filterDOM } from '../filterDOM';

describe('filterDOM', () => {
    it('does nothing without a root', () => {
        expect(() => filterDOM(null, () => false)).not.toThrow();
    });

    it('removes the nodes that should be skipped', () => {
        const root = document.createElement('div');
        root.innerHTML = '<p class="skip">skip</p><p>keep</p>';

        filterDOM(root, node => node instanceof Element && node.classList.contains('skip'));

        expect(root.innerHTML).toBe('<p>keep</p>');
    });

    it('walks into a template', () => {
        const template = document.createElement('template');
        template.innerHTML = '<p class="skip">skip</p><p>keep</p>';

        filterDOM(template, node => node instanceof Element && node.classList.contains('skip'));

        // The template's content is walked, not its attributes.
        expect(template.innerHTML).toBe('<p>keep</p>');
        expect(template.content.querySelectorAll('p')).toHaveLength(1);
    });
});
