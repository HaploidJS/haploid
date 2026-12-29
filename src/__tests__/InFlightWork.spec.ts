import { firstInFlight, secondInFlight, waitOrderFor, type InFlightWork } from '../InFlightWork';
import { AppDirective } from '../AppDirective';

function emptyWork(): InFlightWork {
    return {
        starting: null,
        stopping: null,
        updating: null,
        unloading: null,
    };
}

describe('InFlightWork', () => {
    describe('the order', () => {
        it('is a table, not a coincidence', () => {
            expect(waitOrderFor(AppDirective.START)).toStrictEqual({
                primary: ['updating', 'starting', 'stopping'],
                secondary: [],
            });

            // Stopping waits for the starting work only after it looked at
            // the state of the app.
            expect(waitOrderFor(AppDirective.STOP)).toStrictEqual({
                primary: ['stopping', 'updating'],
                secondary: ['starting'],
            });

            expect(waitOrderFor(AppDirective.UPDATE)).toStrictEqual({
                primary: ['updating', 'starting', 'stopping'],
                secondary: [],
            });

            expect(waitOrderFor(AppDirective.UNLOAD)).toStrictEqual({
                primary: ['unloading', 'updating', 'starting', 'stopping'],
                secondary: [],
            });
        });
    });

    describe('firstInFlight', () => {
        it('is null when nothing is in flight', () => {
            expect(firstInFlight(AppDirective.START, emptyWork())).toBeNull();
            expect(firstInFlight(AppDirective.STOP, emptyWork())).toBeNull();
            expect(firstInFlight(AppDirective.UPDATE, emptyWork())).toBeNull();
            expect(firstInFlight(AppDirective.UNLOAD, emptyWork())).toBeNull();
        });

        it('returns the first work in the order of the directive', () => {
            const stopping = Promise.resolve();
            const updating = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), stopping, updating };

            expect(firstInFlight(AppDirective.START, work)).toBe(updating);
            expect(firstInFlight(AppDirective.STOP, work)).toBe(stopping);
            expect(firstInFlight(AppDirective.UPDATE, work)).toBe(updating);
        });

        it('returns the unloading work first for unload', () => {
            const unloading = Promise.resolve();
            const starting = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), unloading, starting };

            expect(firstInFlight(AppDirective.UNLOAD, work)).toBe(unloading);
        });
    });

    describe('secondInFlight', () => {
        it('is null for the directives without a secondary group', () => {
            const work: InFlightWork = {
                ...emptyWork(),
                starting: Promise.resolve(),
            };

            expect(secondInFlight(AppDirective.START, work)).toBeNull();
            expect(secondInFlight(AppDirective.UPDATE, work)).toBeNull();
            expect(secondInFlight(AppDirective.UNLOAD, work)).toBeNull();
        });

        it('returns the starting work for stop', () => {
            const starting = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), starting };

            expect(secondInFlight(AppDirective.STOP, work)).toBe(starting);
        });
    });
});
