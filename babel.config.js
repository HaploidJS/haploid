module.exports = {
    presets: [
        '@babel/preset-env',
        // Required by Babel >= 7.29 for `declare` class fields in src/Lifecycle.ts.
        ['@babel/preset-typescript', { allowDeclareFields: true }],
    ],
    plugins: [['@babel/plugin-transform-runtime', { regenerator: true }]],
};
