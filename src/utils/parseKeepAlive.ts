import type { KeepAlive } from '../Def';

/**
 * Resolve the `keepAlive` option into its effective configuration.
 *
 * true enables keep-alive with defaults; false/null/undefined disable it; an
 * object carries the detailed settings (with invalid fields normalised).
 */
export const parseKeepAlive = (keepAlive?: KeepAlive): Exclude<KeepAlive, boolean> | undefined => {
    switch (keepAlive) {
        case true:
            return {};
        case false:
        case null:
        case undefined:
            return undefined;
    }

    let useHiddenClass = '';

    if ('string' === typeof keepAlive.useHiddenClass) {
        useHiddenClass =
            'undefined' === typeof CSS ? keepAlive.useHiddenClass.trim() : CSS.escape(keepAlive.useHiddenClass.trim());
    } else {
        if ('undefined' !== typeof keepAlive.useHiddenClass) {
            console.warn(`useHiddenClass can only be a string, but it's ${typeof keepAlive.useHiddenClass}.`);
        }
        useHiddenClass = '';
    }

    let useHiddenAttribute = keepAlive.useHiddenAttribute;

    if ('boolean' !== typeof useHiddenAttribute && 'undefined' !== typeof useHiddenAttribute) {
        console.warn(`useHiddenAttribute can only be a boolean, but it's ${typeof useHiddenAttribute}.`);
        useHiddenAttribute = false;
    }

    let detachDOM = keepAlive.detachDOM;

    if ('boolean' !== typeof detachDOM && 'undefined' !== typeof detachDOM) {
        console.warn(`detachDOM can only be a boolean, but it's ${typeof detachDOM}.`);
        detachDOM = false;
    }

    return {
        ...keepAlive,
        useHiddenClass,
        useHiddenAttribute,
        detachDOM,
    };
};
