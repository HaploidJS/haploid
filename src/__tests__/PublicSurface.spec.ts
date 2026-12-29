import {
    AppDirective,
    AppError,
    AppState,
    RerouteDescriptor,
    type AppAPI,
    type AppEntry,
    type IgnoreAsset,
    type RerouteConsumer,
    type RouterNavigation,
} from '../index';

/**
 * The public interface must be self-contained: every type name that appears
 * in an exported signature has to be reachable from the package entry, so a
 * plugin author (or an agent reading the docs) can name what they see.
 *
 * Value exports are asserted at runtime; type-only exports are pinned by
 * using them in annotated positions, which fails the compile step when the
 * name is not exported.
 */
describe('public surface', () => {
    it('exports the values the public interface refers to', () => {
        expect(AppDirective.UNLOAD).toBe('unload');
        expect(AppState.MOUNTED).toBe('MOUNTED');
        expect(new AppError('boom')).toBeInstanceOf(Error);
        expect(typeof RerouteDescriptor).toBe('function');
    });

    it('exports the types the public interface refers to', () => {
        const navigation: RouterNavigation = {
            newUrl: '/next',
            newState: null,
            oldUrl: '/',
            oldState: null,
        };

        const consumer: RerouteConsumer = {
            accept: async (): Promise<unknown> => undefined,
        };

        const api: Pick<AppAPI<Record<never, never>, Record<never, never>>, 'state'> = {
            state: AppState.NOT_LOADED,
        };

        const entry: AppEntry = { url: 'http://example.com/entry.js' };
        const ignore: IgnoreAsset = /ignored/;

        expect(navigation.newUrl).toBe('/next');
        expect(typeof consumer.accept).toBe('function');
        expect(api.state).toBe(AppState.NOT_LOADED);
        expect(entry.url).toBe('http://example.com/entry.js');
        expect(ignore.test('ignored')).toBe(true);
    });
});
