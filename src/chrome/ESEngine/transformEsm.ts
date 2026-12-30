/**
 * What a module turned into.
 */
export type TransformedEsm = {
    /**
     * The module as a classic script: it declares everything the module
     * declared and returns an object holding its exports.
     */
    code: string;
    /**
     * The names the module exports, for the error messages.
     */
    names: string[];
};

/**
 * The forms that cannot be evaluated synchronously.
 *
 * A module that imports another one needs the module loader, and the loader
 * runs the module in the host realm - which is the isolation the sandbox
 * exists for. Those modules are rejected instead of being mis-evaluated.
 */
const UNSUPPORTED: ReadonlyArray<[RegExp, string]> = [
    [/^\s*import\s/m, 'an import statement'],
    [/\bimport\s*\(/, 'a dynamic import()'],
    [/\bimport\.meta\b/, 'import.meta'],
    [/^\s*export\s*\*\s/m, 'an "export *"'],
    [/^\s*export\s*\{[^}]*\}\s*from\s/m, 'a re-export'],
];

/**
 * Turn a module into a classic script.
 *
 * This is deliberately conservative: it handles what a bundled entry looks
 * like - declarations, `export default`, `export <declaration>` and
 * `export { a, b as c }` - and refuses everything else, because guessing
 * would fail at evaluation time with a much worse error.
 */
export function transformEsm(source: string): TransformedEsm {
    for (const [pattern, what] of UNSUPPORTED) {
        if (pattern.test(source)) {
            throw Error(
                `A module with ${what} cannot be evaluated inside the sandbox: ` +
                    'the module loader would run it in the host realm. ' +
                    'Bundle it into a single file without imports, or turn the sandbox off.'
            );
        }
    }

    const pairs: Array<{ name: string; local: string }> = [];
    let code = source;

    // export default <expression>
    if (/^\s*export\s+default\s/m.test(code)) {
        code = code.replace(/^\s*export\s+default\s/m, 'const __default__ = ');
        pairs.push({ name: 'default', local: '__default__' });
    }

    // export const a = 1 / export function f() {} / export class C {}
    code = code.replace(
        /^\s*export\s+((?:const|let|var|function\*?|async\s+function\*?|class)\s+([A-Za-z_$][\w$]*))/gm,
        (_match, declaration: string, name: string) => {
            pairs.push({ name, local: name });
            return declaration;
        }
    );

    // export { a, b as c };
    code = code.replace(/^\s*export\s*\{([^}]*)\}\s*;?/gm, (_match, list: string) => {
        for (const item of list.split(',')) {
            const [local, alias] = item.trim().split(/\s+as\s+/);

            if (local) {
                pairs.push({ name: (alias ?? local).trim(), local: local.trim() });
            }
        }

        return '';
    });

    const exportsObject = `{ ${pairs.map(pair => `${pair.name}: ${pair.local}`).join(', ')} }`;

    return {
        code: `${code}\n;return (${exportsObject});`,
        names: pairs.map(pair => pair.name),
    };
}
