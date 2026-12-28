import path from 'path';
import fs from 'fs';
import url from 'url';
import { pathsToModuleNameMapper } from 'ts-jest';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

const { compilerOptions } = JSON.parse(
    fs.readFileSync(path.join(__dirname, './tsconfig.common.json'), { encoding: 'utf8' }).toString()
);

/** @type {import('ts-jest/dist/types').JestConfigWithTsJest} */
const exports = {
    preset: 'ts-jest/presets/js-with-babel',
    testEnvironment: 'jsdom',
    coverageProvider: 'v8',
    coveragePathIgnorePatterns: ['\\.js$', '__tests__'],
    // Guard against silent coverage regressions; the prebuild step runs with
    // --collectCoverage, so a drop below these numbers fails CI.
    coverageThreshold: {
        global: {
            statements: 60,
            branches: 80,
            functions: 55,
            lines: 60,
        },
    },
    testEnvironmentOptions: {
        url: 'http://localhost/test/',
        runScripts: 'dangerously',
        resources: 'usable',
        html: `<!DOCTYPE html>
        <html lang="en">
            <head></head><body><div id="app"></div></body>
        </html>
        `,
    },
    globals: {
        'ts-jest': {
            babelConfig: path.join(__dirname, 'babel.config.js'),
        },
    },
    moduleNameMapper: {
        'http://localhost:(\\d+)/(.*)': '<rootDir>/mocks/$2',
        ...pathsToModuleNameMapper(compilerOptions.paths, { prefix: '<rootDir>/' }),
    },
    setupFiles: ['<rootDir>/spec/test-setup.ts'],
    testMatch: ['<rootDir>/src/**/__tests__/**/*.spec.ts'],
    // Cypress specs run under the Cypress runner, and helper modules are not suites.
    testPathIgnorePatterns: ['/node_modules/', '<rootDir>/cypress/', '__tests__/utils\\.ts$'],
};

export default exports;
