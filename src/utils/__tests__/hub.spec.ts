import { createHub } from '../hub';

describe('hub', () => {
    it('delivers a message to the other apps', () => {
        const hub = createHub();
        const received = jest.fn();

        hub.as('b').on('changed', received);
        hub.as('a').send('changed', { id: 1 });

        expect(received).toHaveBeenCalledWith({ from: 'a', payload: { id: 1 } });
    });

    it('does not deliver a message to its sender', () => {
        const hub = createHub();
        const received = jest.fn();

        hub.as('a').on('changed', received);
        hub.as('a').send('changed', { id: 1 });

        expect(received).not.toHaveBeenCalled();
    });

    it('does not deliver a message of another channel', () => {
        const hub = createHub();
        const received = jest.fn();

        hub.as('b').on('changed', received);
        hub.as('a').send('other', { id: 1 });

        expect(received).not.toHaveBeenCalled();
    });

    it('stops listening when the returned function is called', () => {
        const hub = createHub();
        const received = jest.fn();

        const stop = hub.as('b').on('changed', received);
        stop();
        hub.as('a').send('changed', { id: 1 });

        expect(received).not.toHaveBeenCalled();
    });

    it('stops listening when the app is released', () => {
        const hub = createHub();
        const received = jest.fn();

        hub.as('b').on('changed', received);
        hub.release('b');
        hub.as('a').send('changed', { id: 1 });

        expect(received).not.toHaveBeenCalled();
    });

    it('gives the same view to the same app', () => {
        const hub = createHub();

        expect(hub.as('a')).toBe(hub.as('a'));
    });

    it('does not let a throwing listener break the others', () => {
        const hub = createHub();
        const broken = jest.fn(() => {
            throw Error('mock listener error');
        });
        const received = jest.fn();

        hub.as('b').on('changed', broken);
        hub.as('c').on('changed', received);
        hub.as('a').send('changed', { id: 1 });

        expect(broken).toHaveBeenCalled();
        expect(received).toHaveBeenCalled();
    });
});
