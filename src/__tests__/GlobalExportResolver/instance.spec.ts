import { getUniversalGlobalExportResolver } from '../../GlobalExportResolver';

describe('instance', () => {
    it(`toString() is "[object GlobalExportResolver]"`, async () => {
        expect({}.toString.call(getUniversalGlobalExportResolver())).toBe('[object GlobalExportResolver]');
    });
});
