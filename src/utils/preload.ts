export type PreloadSetting =
    | boolean
    | 'auto'
    | {
          expire?: number;
          max?: number;
          /** Weight convergence coefficient; smaller converges faster. */
          factor?: number;
          top?: number;
          onExceed?: (key: string) => void;
      };

/**
 * Container-level preload strategy: `'auto'` and an LRU configuration object both
 * enable automatic preloading of frequently visited apps.
 */
export function isAutoPreload(value?: PreloadSetting): boolean {
    return value === 'auto' || typeof value === 'object';
}

/**
 * Parse the `<haploid-container preload>` attribute. `null` yields undefined so
 * the option stays untouched.
 */
export function parsePreloadAttribute(value: string | null): boolean | 'auto' | undefined {
    switch (value) {
        case 'true':
            return true;
        case 'false':
            return false;
        case 'auto':
            return 'auto';
        default:
            if (null !== value) {
                console.warn(value, 'is not a valid value for preload attribute');
            }

            return undefined;
    }
}
