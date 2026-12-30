import { transformEsm } from '../transformEsm';

function evaluate(code: string): Record<string, unknown> {
    // The transformed code is a function body that returns the exports.
    // eslint-disable-next-line no-new-func
    return new Function(code)() as Record<string, unknown>;
}

describe('transformEsm', () => {
    it('turns a default export into an export', () => {
        const { code, names } = transformEsm('export default { mount() {} };');

        expect(names).toStrictEqual(['default']);
        expect(evaluate(code).default).toMatchObject({ mount: expect.any(Function) });
    });

    it('turns named declarations into exports', () => {
        const { code, names } = transformEsm('export const a = 1;\nexport function b() {}\nexport class C {}');

        expect(names).toStrictEqual(['a', 'b', 'C']);
        expect(evaluate(code)).toMatchObject({ a: 1, b: expect.any(Function), C: expect.any(Function) });
    });

    it('turns an export list into exports', () => {
        const { code, names } = transformEsm('const a = 1;\nconst b = 2;\nexport { a, b as c };');

        expect(names).toStrictEqual(['a', 'c']);
        expect(evaluate(code)).toStrictEqual({ a: 1, c: 2 });
    });

    it('keeps the code that is not an export', () => {
        const { code } = transformEsm('const x = 1;\nwindow.__RESULT__ = x;');

        evaluate(code);
        expect(Reflect.get(window, '__RESULT__')).toBe(1);
        Reflect.deleteProperty(window, '__RESULT__');
    });

    it('rejects a module with an import', () => {
        expect(() => transformEsm("import a from 'b';\nexport default a;")).toThrow(/import statement/);
    });

    it('rejects a module with a dynamic import', () => {
        expect(() => transformEsm("const m = import('b');\nexport default m;")).toThrow(/dynamic import/);
    });

    it('rejects a module that uses import.meta', () => {
        expect(() => transformEsm('export default import.meta.url;')).toThrow(/import\.meta/);
    });

    it('rejects an export *', () => {
        expect(() => transformEsm("export * from 'b';")).toThrow(/export \*/);
    });

    it('rejects a re-export', () => {
        expect(() => transformEsm("export { a } from 'b';")).toThrow(/re-export/);
    });
});
