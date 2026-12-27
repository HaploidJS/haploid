import { AppError } from '../AppError';
import { assertNotInterrupted, decideAfterWait } from '../AppCoordinator';

describe('AppCoordinator', () => {
    describe('decideAfterWait', () => {
        it('reenters when the latest directive still allows continuing', () => {
            expect(
                decideAfterWait({
                    latestDirective: 'update',
                    continueWith: ['start', 'update'],
                    subject: 'app starting',
                    debug: () => {},
                })
            ).toBe('reenter');
        });

        it('cancels with the directive name in the log when overridden', () => {
            const messages: string[] = [];

            const decision = decideAfterWait({
                latestDirective: 'unload',
                continueWith: ['start', 'update'],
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
                    latestDirective: 'start',
                    interrupts: ['stop', 'unload'],
                    stage: 'mounting',
                    subject: 'app starting',
                })
            ).not.toThrow();
        });

        it('throws an interrupted error naming the stage', () => {
            let thrown: unknown;

            try {
                assertNotInterrupted({
                    latestDirective: 'stop',
                    interrupts: ['stop', 'unload'],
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
