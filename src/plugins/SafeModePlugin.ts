import { createInterruptedError } from '../AppError';
import type { AppPlugin } from '../Plugin';
import { AppDirective } from '../App';
import { SKIP_DEFAULT_LIFECYCLE } from '../Lifecycle';

declare module '../Def' {
    interface AppPluginOptions {
        /** Enable safe mode. */
        safe?: boolean;
    }
}

const PLUGIN_NAME = 'SafeModePlugin';

export function createSafeModePlugin<AdditionalOptions, CustomProps>(): AppPlugin<AdditionalOptions, CustomProps> {
    return ({ app, debug }) => {
        app.hooks.waitForLoadingOrBootstrappingWhenStop.tap(PLUGIN_NAME, () => {
            return {
                wait: !!app.options.safe,
            };
        });

        if (app.options.safe) {
            return;
        }

        app.lifecycle.hooks.mount.tapPromise(PLUGIN_NAME, () => {
            debug('Unsafe but fast mount.');
            return app.lifecycle.fns
                .call('mount', app.lifecycle.customProps, {
                    onEach: (index: number, total: number): void => {
                        if (
                            (app.latestDirective === AppDirective.STOP ||
                                app.latestDirective === AppDirective.UNLOAD) &&
                            index < total - 1
                        ) {
                            throw createInterruptedError(`${app} mounting suspended.`);
                        }
                    },
                })
                .then(() => SKIP_DEFAULT_LIFECYCLE);
        });

        app.lifecycle.hooks.update.tapPromise(PLUGIN_NAME, ({ props: customProps }) => {
            debug('Unsafe but fast update.');
            return app.lifecycle.fns
                .call(
                    'update',
                    { ...app.lifecycle.customProps, ...customProps },
                    {
                        onEach: (index: number, total: number): void => {
                            if (
                                (app.latestDirective === AppDirective.STOP ||
                                    app.latestDirective === AppDirective.UNLOAD) &&
                                index < total - 1
                            ) {
                                throw createInterruptedError(`${app} updating suspended.`);
                            }
                        },
                    }
                )
                .then(() => SKIP_DEFAULT_LIFECYCLE);
        });
    };
}
