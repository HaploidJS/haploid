import { validateLifecycleFn } from '../../utils/validateLifecycleFn';

describe.only('validateLifecycleFn', () => {
    describe('bootstrap', () => {
        it('bootstrap can be undefined', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).not.toThrow();
        });

        it('bootstrap cannot be null', async () => {
            expect(() =>
                validateLifecycleFn({
                    bootstrap: null,
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('bootstrap cannot be empty array', async () => {
            expect(() =>
                validateLifecycleFn({
                    bootstrap: [],
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('bootstrap cannot be an array includes non-function', async () => {
            expect(() =>
                validateLifecycleFn({
                    bootstrap: [jest.fn(), 3],
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });
    });

    describe('update', () => {
        it('update can be undefined', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).not.toThrow();
        });

        it('update cannot be null', async () => {
            expect(() =>
                validateLifecycleFn({
                    update: null,
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('update cannot be empty array', async () => {
            expect(() =>
                validateLifecycleFn({
                    update: [],
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('update cannot be an array includes non-function', async () => {
            expect(() =>
                validateLifecycleFn({
                    update: [jest.fn(), 3],
                    mount: jest.fn(),
                    unmount: jest.fn(),
                })
            ).toThrow();
        });
    });

    describe('mount', () => {
        it('mount cannot be empty array', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: [],
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('mount cannot be nullish', async () => {
            expect(() =>
                validateLifecycleFn({
                    unmount: jest.fn(),
                })
            ).toThrow();

            expect(() =>
                validateLifecycleFn({
                    mount: null,
                    unmount: jest.fn(),
                })
            ).toThrow();
        });

        it('mount cannot be an array includes non-function', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: [jest.fn(), 3],
                    unmount: jest.fn(),
                })
            ).toThrow();
        });
    });

    describe('unmount', () => {
        it('unmount cannot be empty array', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                    unmount: [],
                })
            ).toThrow();
        });

        it('unmount cannot be nullish', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                })
            ).toThrow();

            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                    unmount: null,
                })
            ).toThrow();
        });

        it('unmount cannot be an array includes non-function', async () => {
            expect(() =>
                validateLifecycleFn({
                    mount: jest.fn(),
                    unmount: [jest.fn(), 3],
                })
            ).toThrow();
        });
    });
});
