import { firstInFlight, secondInFlight, waitOrderFor, type InFlightWork } from '../InFlightWork';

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
            expect(waitOrderFor('start')).toStrictEqual({
                primary: ['updating', 'starting', 'stopping'],
                secondary: [],
            });

            // Stopping waits for the starting work only after it looked at
            // the state of the app.
            expect(waitOrderFor('stop')).toStrictEqual({
                primary: ['stopping', 'updating'],
                secondary: ['starting'],
            });

            expect(waitOrderFor('update')).toStrictEqual({
                primary: ['updating', 'starting', 'stopping'],
                secondary: [],
            });

            expect(waitOrderFor('unload')).toStrictEqual({
                primary: ['unloading', 'updating', 'starting', 'stopping'],
                secondary: [],
            });
        });
    });

    describe('firstInFlight', () => {
        it('is null when nothing is in flight', () => {
            expect(firstInFlight('start', emptyWork())).toBeNull();
            expect(firstInFlight('stop', emptyWork())).toBeNull();
            expect(firstInFlight('update', emptyWork())).toBeNull();
            expect(firstInFlight('unload', emptyWork())).toBeNull();
        });

        it('returns the first work in the order of the directive', () => {
            const stopping = Promise.resolve();
            const updating = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), stopping, updating };

            expect(firstInFlight('start', work)).toBe(updating);
            expect(firstInFlight('stop', work)).toBe(stopping);
            expect(firstInFlight('update', work)).toBe(updating);
        });

        it('returns the unloading work first for unload', () => {
            const unloading = Promise.resolve();
            const starting = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), unloading, starting };

            expect(firstInFlight('unload', work)).toBe(unloading);
        });
    });

    describe('secondInFlight', () => {
        it('is null for the directives without a secondary group', () => {
            const work: InFlightWork = {
                ...emptyWork(),
                starting: Promise.resolve(),
            };

            expect(secondInFlight('start', work)).toBeNull();
            expect(secondInFlight('update', work)).toBeNull();
            expect(secondInFlight('unload', work)).toBeNull();
        });

        it('returns the starting work for stop', () => {
            const starting = Promise.resolve();

            const work: InFlightWork = { ...emptyWork(), starting };

            expect(secondInFlight('stop', work)).toBe(starting);
        });
    });
});
