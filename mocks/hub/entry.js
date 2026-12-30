module.exports = {
    mount() {
        globalThis.__HUB_FROM_APP__ = hub;
    },
    unmount() {},
};
