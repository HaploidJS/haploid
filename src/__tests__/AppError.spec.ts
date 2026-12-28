import { AppError, createInterruptedError } from '../AppError';

describe('AppError', () => {
    it('marks interrupted errors with the flag and message', () => {
        const error = createInterruptedError('interrupted by stop()');

        expect(error).toBeInstanceOf(AppError);
        expect(error).toBeInstanceOf(Error);
        expect(error.interrupted).toBe(true);
        expect(error.message).toBe('interrupted by stop()');
    });

    it('leaves plain errors unmarked', () => {
        const error = new AppError('plain');

        expect(error.interrupted).toBe(false);
    });
});
