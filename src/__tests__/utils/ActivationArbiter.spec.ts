import { createActivationArbiter } from '../../utils/ActivationArbiter';

describe('ActivationArbiter', () => {
    it('keeps the first claim latest until a newer one arrives', () => {
        const arbiter = createActivationArbiter<string | null>();

        const first = arbiter.claim('foo');
        expect(arbiter.isLatest(first)).toBe(true);
        expect(arbiter.latestLabel).toBe('foo');

        const second = arbiter.claim('bar');
        expect(arbiter.isLatest(first)).toBe(false);
        expect(arbiter.isLatest(second)).toBe(true);
        expect(arbiter.latestLabel).toBe('bar');
    });

    it('expires a stale token even when both claims target the same app', () => {
        const arbiter = createActivationArbiter<string | null>();

        const first = arbiter.claim('foo');
        const second = arbiter.claim('foo');

        expect(arbiter.isLatest(first)).toBe(false);
        expect(arbiter.isLatest(second)).toBe(true);
    });

    it('reserve reserves without occupying until confirm', () => {
        const arbiter = createActivationArbiter<string | null>();

        const first = arbiter.claim('foo');
        const reserved = arbiter.reserve();

        // Reserving must not steal the generation from an ongoing activation.
        expect(arbiter.isLatest(first)).toBe(true);

        arbiter.confirm(reserved);
        expect(arbiter.isLatest(first)).toBe(false);
        expect(arbiter.isLatest(reserved)).toBe(true);
    });
});
