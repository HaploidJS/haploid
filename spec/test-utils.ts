import less from 'less';

export async function compressCSS(input: string): Promise<string> {
    const { css } = await less.render(input, {
        compress: true,
    });

    return css;
}

export function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms)).then(() => undefined);
}

/**
 * Poll until the predicate holds. Replaces brittle fixed delays in racing
 * assertions with a condition, so slow machines do not produce false failures.
 */
export async function waitFor(
    predicate: () => boolean,
    options?: { timeout?: number; interval?: number }
): Promise<void> {
    const { timeout = 2000, interval = 5 } = options ?? {};
    const start = Date.now();

    while (!predicate()) {
        if (Date.now() - start > timeout) {
            throw Error(`waitFor timed out after ${timeout}ms`);
        }

        await delay(interval);
    }
}

export function createRoot(id: string): HTMLDivElement {
    const div = document.createElement('div');
    div.id = id;
    document.body.append(div);
    return div;
}

export function removeRoot(ele: HTMLDivElement): void {
    ele.parentElement?.removeChild(ele);
}

export function uuid(): string {
    return `${((Math.random() * 1e7) | 0).toString(36)}`;
}
