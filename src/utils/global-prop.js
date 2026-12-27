// Fork from https://github.com/systemjs/systemjs/blob/main/src/extras/global.js
//
// Differences from upstream:
// 1. The snapshot belongs to a single GlobalExportResolver.resolve() call and
//    is never module-level mutable state shared between concurrent apps.
// 2. Detection compares the whole set of enumerable own properties instead of
//    only the first two / last entries, so a newly added property is found
//    wherever the enumeration order happens to place it (jsdom and real
//    browsers order properties differently).

/* ######################################################################## */

// var global = 'undefined' !== typeof globalThis ? globalThis : window;

// safari unpredictably lists some new globals first or second in object order
export function takeGlobalSnapshot(global) {
    var keys = new Set();

    for (var p in global) {
        // do not check frames cause it could be removed during import
        if (shouldSkipProperty(p, global))
            continue;
        keys.add(p);
    }

    return keys;
}

export function findNewGlobalProp(global, snapshot) {
    var added;

    for (var p in global) {
        // do not check frames cause it could be removed during import
        if (snapshot.has(p) || shouldSkipProperty(p, global))
            continue;
        // Repeated loads of the same entry keep the last export as the winner.
        added = p;
    }

    return added;
}

var isIE11 = typeof navigator !== 'undefined' && navigator.userAgent.indexOf('Trident') !== -1;

function shouldSkipProperty(p, global) {
    return !global.hasOwnProperty(p)
        || ['dispatchEvent', 'addEventListener', 'removeEventListener', 'fetch', 'Request', 'Response', 'Headers'].includes(p) // for JSDOM
        || !isNaN(p) && p < global.length
        || isIE11 && global[p] && typeof window !== 'undefined' && global[p].parent === window;
}
