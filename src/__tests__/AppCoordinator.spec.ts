import { AppError } from '../AppError';
import { assertNotInterrupted, decideAfterWait } from '../AppCoordinator';
import { AppDirective } from '../AppDirective';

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
