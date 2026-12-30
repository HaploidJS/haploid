import { BaseESEngine } from './BaseESEngine';
import type { ScriptNode } from '../../node';
import { transformEsm } from './transformEsm';

export class ShadowESEngine extends BaseESEngine {
    constructor(...args: ConstructorParameters<typeof BaseESEngine>) {
        super(...args);
    }

    protected override get debugName(): string {
        return 'chrome:ShadowESEngine';
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    protected override execESMScript<T = any>(script: ScriptNode): Promise<T> {
        // `import()` would run the module in the host realm - the isolation
        // this engine exists for. So the module is turned into a classic
        // script, which is evaluated synchronously while the shadow's globals
        // are applied to the window (see `getExecESMHooks`).
        const appliedKeys: PropertyKey[] = [];

        try {
            const transformed = transformEsm(script.content);

            this.debug('Module exports: %O.', transformed.names);

            appliedKeys.push(...this.windowShadow.applyEnvironment(this.windowShadow.shadow));

            const exported = this.scopedEvaluator.evaluateReturning<T>(this.fixSourceURL(transformed.code, script.src));

            return Promise.resolve(exported);
        } catch (error) {
            return Promise.reject(error);
        } finally {
            this.windowShadow.revertEnvironment(appliedKeys);
        }
    }
}
