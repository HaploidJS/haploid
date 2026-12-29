import { createClaimArbiter, createReserveArbiter } from '../../utils/ActivationArbiter';

describe('ActivationArbiter', () => {
    describe('claim style', () => {
        it('keeps the first claim latest until a newer one arrives', () => {
            const arbiter = createClaimArbiter<string | null>();

            const first = arbiter.claim('foo');
            expect(arbiter.isLatest(first)).toBe(true);
            expect(arbiter.latestLabel).toBe('foo');

            const second = arbiter.claim('bar');
            expect(arbiter.isLatest(first)).toBe(false);
            expect(arbiter.isLatest(second)).toBe(true);
            expect(arbiter.latestLabel).toBe('bar');
        });

        it('expires a stale token even when both claims target the same app', () => {
            const arbiter = createClaimArbiter<string | null>();

            const first = arbiter.claim('foo');
            const second = arbiter.claim('foo');

            expect(arbiter.isLatest(first)).toBe(false);
            expect(arbiter.isLatest(second)).toBe(true);
        });
    });

    describe('reserve style', () => {
        it('reserves without occupying until confirm', () => {
            const arbiter = createReserveArbiter();

            const first = arbiter.reserve();
            arbiter.confirm(first);

            const second = arbiter.reserve();

            // Reserving must not steal the generation from an ongoing attempt.
            expect(arbiter.isLatest(first)).toBe(true);

            arbiter.confirm(second);
            expect(arbiter.isLatest(first)).toBe(false);
            expect(arbiter.isLatest(second)).toBe(true);
        });

        it('leaves the previous generation alone when a reserved one is dropped', () => {
            const arbiter = createReserveArbiter();

            const first = arbiter.reserve();
            arbiter.confirm(first);

            // A navigation that gets vetoed never confirms.
            arbiter.reserve();

            expect(arbiter.isLatest(first)).toBe(true);
        });
    });
});
