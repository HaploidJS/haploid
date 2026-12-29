import { getAvaliableCustomElementName } from '../utils/getAvaliableCustomElementName';
import { registerGlobalPatch } from '../utils/globalPatches';
import { toAbsolutePath } from '../utils/url';

class HaploidScriptElement extends HTMLElement {}
class HaploidLinkElement extends HTMLElement {}

export const HAPLOID_SCRIPT_TAG_NAME = getAvaliableCustomElementName('haploid-script');
export const HAPLOID_LINK_TAG_NAME = getAvaliableCustomElementName('haploid-link');

window.customElements.define(HAPLOID_SCRIPT_TAG_NAME, HaploidScriptElement);
window.customElements.define(HAPLOID_LINK_TAG_NAME, HaploidLinkElement);

// A custom element cannot be undefined, so these are recorded but never
// restored.
for (const tagName of [HAPLOID_SCRIPT_TAG_NAME, HAPLOID_LINK_TAG_NAME]) {
    registerGlobalPatch({
        id: `custom-element:${tagName}`,
        globalKey: tagName,
        irreversible: true,
        install: (): void => {
            // Already defined by the module above.
        },
        restore: (): void => {
            // Irreversible.
        },
    });
}

/**
 * The part of a pretending element's prototype that does not depend on what
 * it pretends to be: the constructor, the tag name and the node name.
 */
function createPretendingPrototype(elementClass: { new (): HTMLElement }, tagName: string): PropertyDescriptorMap {
    return {
        constructor: { value: elementClass, writable: true, enumerable: false, configurable: true },
        tagName: {
            get(): string {
                return tagName;
            },
            enumerable: true,
            configurable: true,
        },
        nodeName: {
            get(): string {
                return tagName;
            },
            enumerable: true,
            configurable: true,
        },
    };
}

/**
 * A property that is stored on the element and reflected to an attribute of
 * the same name.
 */
type ReflectedProperty = {
    /**
     * The name of the property on the element.
     */
    property: string;
    /**
     * The value it holds before anything is assigned to it.
     */
    initial: unknown;
};

/**
 * Build the descriptors of the properties an element reflects.
 *
 * The browser may normalise a value (`async`, `crossOrigin`, ...), so the
 * value is read back from a helper element of the same kind, and the
 * attribute is taken from that helper as well.
 */
function reflectProperties(
    element: HTMLElement,
    tag: 'script' | 'link',
    properties: ReadonlyArray<ReflectedProperty>,
    values: Record<string, unknown>
): PropertyDescriptorMap {
    const descriptors: PropertyDescriptorMap = {};

    for (const { property, initial } of properties) {
        values[property] = initial;

        descriptors[property] = {
            get(): unknown {
                return values[property];
            },
            set(value: unknown): void {
                // Correct it.
                const helper = document.createElement(tag) as unknown as HTMLElement & Record<string, unknown>;
                helper[property] = value;
                values[property] = helper[property];

                const attribute = helper.getAttribute(property);

                if (null !== attribute) {
                    element.setAttribute(property, attribute);
                } else {
                    element.removeAttribute(property);
                }
            },
            enumerable: true,
            configurable: true,
        };
    }

    return descriptors;
}

/**
 * The properties a pretending <script> reflects.
 */
const SCRIPT_REFLECTED_PROPERTIES: ReadonlyArray<ReflectedProperty> = [
    { property: 'async', initial: false },
    { property: 'charset', initial: '' },
    { property: 'crossOrigin', initial: null },
    { property: 'defer', initial: false },
    { property: 'integrity', initial: '' },
    { property: 'noModule', initial: false },
    { property: 'referrerPolicy', initial: '' },
    { property: 'type', initial: '' },
];

/**
 * The properties a pretending <link> reflects.
 */
const LINK_REFLECTED_PROPERTIES: ReadonlyArray<ReflectedProperty> = [
    { property: 'crossOrigin', initial: null },
    { property: 'rel', initial: '' },
    { property: 'as', initial: '' },
    { property: 'media', initial: '' },
    { property: 'disabled', initial: false },
    { property: 'integrity', initial: '' },
    { property: 'referrerPolicy', initial: '' },
    { property: 'type', initial: '' },
];

export function createPseudoScriptElement(props?: PropertyDescriptorMap): HTMLScriptElement {
    const script = document.createElement(HAPLOID_SCRIPT_TAG_NAME);

    script.hidden = true;

    let src: string | undefined = undefined;
    let event = '';
    let htmlFor = '';

    const values: Record<string, unknown> = {};

    Reflect.setPrototypeOf(
        script,
        Object.create(
            HaploidScriptElement.prototype,
            Object.assign(createPretendingPrototype(HTMLScriptElement, 'SCRIPT'), {
                src: {
                    get(): string | undefined {
                        if ('undefined' === typeof src) return '';
                        return toAbsolutePath(src, script.baseURI);
                    },
                    set(val: string): void {
                        script.setAttribute('src', (src = String(val)));
                    },
                    enumerable: true,
                    configurable: true,
                },
                event: {
                    get(): string {
                        return event;
                    },
                    set(val: string): void {
                        event = String(val);
                        script.setAttribute('event', event);
                    },
                    enumerable: true,
                    configurable: true,
                },
                htmlFor: {
                    get(): string {
                        return htmlFor;
                    },
                    set(val: string): void {
                        htmlFor = String(val);
                        script.setAttribute('htmlFor', htmlFor);
                    },
                    enumerable: true,
                    configurable: true,
                },
                text: {
                    get(): string {
                        return Array.from(script.childNodes)
                            .filter(no => no.nodeType === Node.TEXT_NODE)
                            .map(no => no.textContent)
                            .join('');
                    },
                    set(te: string): void {
                        // Correct it.
                        const sc = document.createElement('script');
                        sc.text = te;
                        const t = document.createTextNode(sc.text);
                        script.appendChild(t);
                    },
                    enumerable: true,
                    configurable: true,
                },
                ...reflectProperties(script, 'script', SCRIPT_REFLECTED_PROPERTIES, values),
                ...(props ?? {}),
            })
        )
    );

    return script as HTMLScriptElement;
}

export function createPseudoLinkElement(props?: PropertyDescriptorMap): HTMLLinkElement {
    const link = document.createElement(HAPLOID_LINK_TAG_NAME);

    link.hidden = true;

    let href: string | undefined = undefined;

    const values: Record<string, unknown> = {};

    Reflect.setPrototypeOf(
        link,
        Object.create(
            HaploidLinkElement.prototype,
            Object.assign(createPretendingPrototype(HTMLLinkElement, 'LINK'), {
                href: {
                    get(): string | undefined {
                        if ('undefined' === typeof href) return '';
                        return toAbsolutePath(href, link.baseURI);
                    },
                    set(val: string): void {
                        link.setAttribute('href', (href = String(val)));
                    },
                    enumerable: true,
                    configurable: true,
                },
                ...reflectProperties(link, 'link', LINK_REFLECTED_PROPERTIES, values),
                ...(props ?? {}),
            })
        )
    );

    return link as HTMLLinkElement;
}
