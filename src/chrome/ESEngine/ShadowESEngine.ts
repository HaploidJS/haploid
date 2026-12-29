import { BaseESEngine } from './BaseESEngine';
import type { ScriptNode } from '../../node';

export class ShadowESEngine extends BaseESEngine {
    constructor(...args: ConstructorParameters<typeof BaseESEngine>) {
        super(...args);
    }

    protected override get debugName(): string {
        return 'chrome:ShadowESEngine';
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    protected override execESMScript<T = any>(script: ScriptNode): Promise<T> {
        console.warn(`ESM cannot be evaluated in sandbox temporarily.`);
        return super.execESMScript(script);
    }
}
