import { BaseESEngine } from './BaseESEngine';
import type { ScriptNode } from '../../node';

export class ShadowESEngine extends BaseESEngine {
    constructor(...args: ConstructorParameters<typeof BaseESEngine>) {
        super(...args);
    }

    protected override get debugName(): string {
        return 'chrome:ShadowESEngine';
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
    protected override execESMScript<T = any>(script: ScriptNode): Promise<T> {
        // An ES module is loaded by the host document's module loader, so it
        // would run with the host's globals: the isolation this engine exists
        // for would be lost silently. Fail instead of pretending.
        return Promise.reject(
            Error(`${this} cannot evaluate an ES module in the sandbox: import() runs in the host realm.`)
        );
    }
}
