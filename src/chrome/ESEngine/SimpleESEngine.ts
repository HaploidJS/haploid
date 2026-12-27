import { BaseESEngine, type ExecHooksPair } from './BaseESEngine';

export class SimpleESEngine extends BaseESEngine {
    protected get debugName(): string {
        return 'chrome:SimpleESEngine';
    }

    protected override getExecNonESMHooks(): ExecHooksPair[] {
        let appliedKeys: PropertyKey[] = [];

        return [
            ...super.getExecNonESMHooks(),
            {
                before: (script, options): void => {
                    const env = {
                        ...this.windowShadow.shadow,
                        ...options?.env,
                    };

                    this.debug('Inject environment variables: %O.', env);

                    appliedKeys = this.windowShadow.applyEnvironment(env);
                },
                after: (): void => {
                    this.debug('Remove environment variables: %O.', appliedKeys);

                    this.windowShadow.revertEnvironment(appliedKeys);
                },
            },
        ];
    }
}
