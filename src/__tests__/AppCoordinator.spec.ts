import { AppError } from '../AppError';
import { admit, assertNotInterrupted, decideAfterWait, planFailure } from '../AppCoordinator';
import { AppDirective } from '../AppDirective';
import { AppState } from '../AppState';

describe('AppCoordinator', () => {
    describe('decideAfterWait', () => {
        it('reenters when the latest directive still allows continuing', () => {
            expect(
                decideAfterWait({
                    latestDirective: AppDirective.UPDATE,
                    continueWith: [AppDirective.START, AppDirective.UPDATE],
                    subject: 'app starting',
                    debug: () => {},
                })
            ).toBe('reenter');
        });

        it('cancels with the directive name in the log when overridden', () => {
            const messages: string[] = [];

            const decision = decideAfterWait({
                latestDirective: AppDirective.UNLOAD,
                continueWith: [AppDirective.START, AppDirective.UPDATE],
                subject: 'app starting',
                debug: message => messages.push(message),
            });

            expect(decision).toBe('cancel');
            expect(messages).toEqual(['app starting cancelled by unload.']);
        });
    });

    describe('assertNotInterrupted', () => {
        it('does nothing while the latest directive is unrelated', () => {
            expect(() =>
                assertNotInterrupted({
                    latestDirective: AppDirective.START,
                    interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                    stage: 'mounting',
                    subject: 'app starting',
                })
            ).not.toThrow();
        });

        it('throws an interrupted error naming the stage', () => {
            let thrown: unknown;

            try {
                assertNotInterrupted({
                    latestDirective: AppDirective.STOP,
                    interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                    stage: 'mounting',
                    subject: 'app starting',
                });
            } catch (error) {
                thrown = error;
            }

            expect(thrown).toBeInstanceOf(AppError);
            expect((thrown as AppError).interrupted).toBe(true);
            expect((thrown as Error).message).toBe('app starting interrupted by stop() before mounting.');
        });
    });
});

describe('admit', () => {
    const base = { startingInFlight: false, waitWhenStop: false, subject: 'app(foo)' };

    describe('start', () => {
        it('rejects in every state a starting promise already covers', () => {
            for (const state of [
                AppState.MOUNTING,
                AppState.LOADING_SOURCE_CODE,
                AppState.BOOTSTRAPPING,
                AppState.UNMOUNTING,
                AppState.UNLOADING,
                AppState.UPDATING,
            ]) {
                expect(admit({ ...base, directive: AppDirective.START, state })).toMatchObject({ kind: 'reject' });
            }
        });

        it('resolves when the app is already mounted', () => {
            expect(admit({ ...base, directive: AppDirective.START, state: AppState.MOUNTED })).toStrictEqual({
                kind: 'resolve',
            });
        });

        it('rejects a broken app', () => {
            expect(
                admit({ ...base, directive: AppDirective.START, state: AppState.SKIP_BECAUSE_BROKEN })
            ).toMatchObject({ kind: 'reject', reason: expect.stringContaining('broken') });
        });

        it('proceeds in the states a start can run from', () => {
            for (const state of [
                AppState.NOT_LOADED,
                AppState.NOT_BOOTSTRAPPED,
                AppState.NOT_MOUNTED,
                AppState.LOAD_ERROR,
            ]) {
                expect(admit({ ...base, directive: AppDirective.START, state })).toStrictEqual({ kind: 'proceed' });
            }
        });
    });

    describe('stop', () => {
        it('rejects in every state a stopping promise already covers', () => {
            for (const state of [AppState.UNLOADING, AppState.UNMOUNTING, AppState.UPDATING]) {
                expect(admit({ ...base, directive: AppDirective.STOP, state })).toMatchObject({ kind: 'reject' });
            }
        });

        it('resolves when there is nothing to stop', () => {
            for (const state of [
                AppState.NOT_LOADED,
                AppState.NOT_BOOTSTRAPPED,
                AppState.NOT_MOUNTED,
                AppState.LOAD_ERROR,
                AppState.SKIP_BECAUSE_BROKEN,
            ]) {
                expect(admit({ ...base, directive: AppDirective.STOP, state })).toStrictEqual({ kind: 'resolve' });
            }
        });

        it('proceeds instead of resolving when a starting is still running', () => {
            expect(
                admit({
                    ...base,
                    directive: AppDirective.STOP,
                    state: AppState.NOT_MOUNTED,
                    startingInFlight: true,
                })
            ).toStrictEqual({ kind: 'proceed' });
        });

        it('waits for loading or bootstrapping only when the app asks to', () => {
            expect(admit({ ...base, directive: AppDirective.STOP, state: AppState.LOADING_SOURCE_CODE })).toStrictEqual(
                { kind: 'resolve' }
            );

            expect(
                admit({
                    ...base,
                    directive: AppDirective.STOP,
                    state: AppState.LOADING_SOURCE_CODE,
                    waitWhenStop: true,
                })
            ).toStrictEqual({ kind: 'proceed' });
        });
    });

    describe('update', () => {
        it('rejects in the states it cannot update from', () => {
            for (const state of [
                AppState.NOT_LOADED,
                AppState.NOT_BOOTSTRAPPED,
                AppState.NOT_MOUNTED,
                AppState.LOAD_ERROR,
                AppState.SKIP_BECAUSE_BROKEN,
            ]) {
                expect(admit({ ...base, directive: AppDirective.UPDATE, state })).toMatchObject({
                    kind: 'reject',
                    reason: expect.stringContaining('cannot update'),
                });
            }
        });

        it('proceeds when the app is mounted', () => {
            expect(admit({ ...base, directive: AppDirective.UPDATE, state: AppState.MOUNTED })).toStrictEqual({
                kind: 'proceed',
            });
        });
    });
});

describe('planFailure', () => {
    it('keeps the state of an interrupted start beside mounting', () => {
        expect(
            planFailure({ directive: AppDirective.START, state: AppState.NOT_MOUNTED, interrupted: true })
        ).toStrictEqual({ kind: 'keep' });
    });

    it('unmounts an interrupted mounting back to NOT_MOUNTED', () => {
        expect(
            planFailure({ directive: AppDirective.START, state: AppState.MOUNTING, interrupted: true })
        ).toStrictEqual({ kind: 'unmount', state: AppState.NOT_MOUNTED });
    });

    it('unmounts a failed mounting into SKIP_BECAUSE_BROKEN', () => {
        expect(
            planFailure({ directive: AppDirective.START, state: AppState.MOUNTING, interrupted: false })
        ).toStrictEqual({ kind: 'unmount', state: AppState.SKIP_BECAUSE_BROKEN });
    });

    it('routes a loading failure to the retry hook', () => {
        expect(
            planFailure({ directive: AppDirective.START, state: AppState.LOADING_SOURCE_CODE, interrupted: false })
        ).toStrictEqual({ kind: 'load-failure' });
    });

    it('breaks a failed start elsewhere', () => {
        expect(
            planFailure({ directive: AppDirective.START, state: AppState.NOT_BOOTSTRAPPED, interrupted: false })
        ).toStrictEqual({ kind: 'state', state: AppState.SKIP_BECAUSE_BROKEN });
    });

    it('keeps the state of an interrupted stop', () => {
        expect(
            planFailure({ directive: AppDirective.STOP, state: AppState.UNMOUNTING, interrupted: true })
        ).toStrictEqual({ kind: 'keep' });
    });

    it('breaks a failed stop', () => {
        expect(
            planFailure({ directive: AppDirective.STOP, state: AppState.MOUNTED, interrupted: false })
        ).toStrictEqual({ kind: 'state', state: AppState.SKIP_BECAUSE_BROKEN });
    });

    it('leaves an interrupted update mounted', () => {
        expect(
            planFailure({ directive: AppDirective.UPDATE, state: AppState.UPDATING, interrupted: true })
        ).toStrictEqual({ kind: 'state', state: AppState.MOUNTED });
    });

    it('breaks a failed update', () => {
        expect(
            planFailure({ directive: AppDirective.UPDATE, state: AppState.MOUNTED, interrupted: false })
        ).toStrictEqual({ kind: 'state', state: AppState.SKIP_BECAUSE_BROKEN });
    });
});
