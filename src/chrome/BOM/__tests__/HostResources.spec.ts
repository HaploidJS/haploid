import { HostResources } from '../HostResources';

describe('HostResources', () => {
    it('releases everything it holds', () => {
        const resources = new HostResources();
        const released: string[] = [];

        resources.track('a', value => released.push(value));
        resources.track('b', value => released.push(value));
        resources.releaseAll();

        expect(released.sort()).toStrictEqual(['a', 'b']);
        expect(resources.size).toBe(0);
    });

    it('stops tracking a resource that finished on its own', () => {
        const resources = new HostResources();
        const release = jest.fn();

        resources.track('a', release);
        resources.forget('a');
        resources.releaseAll();

        expect(release).not.toHaveBeenCalled();
    });

    it('releases the rest when one resource refuses to be released', () => {
        const resources = new HostResources();
        const released: string[] = [];

        resources.track('broken', () => {
            throw Error('cannot release');
        });
        resources.track('fine', value => released.push(value));

        expect(() => resources.releaseAll()).not.toThrow();
        expect(released).toStrictEqual(['fine']);
        expect(resources.size).toBe(0);
    });
});
