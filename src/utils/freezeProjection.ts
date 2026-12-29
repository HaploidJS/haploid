type Getter<T> = () => T;

/**
 * Build a frozen projection of an object.
 *
 * A projection is the stable surface an object shows to its callers; the
 * object behind it keeps its internal surface (see ADR-0007). Every member is
 * read through a getter, so the projection never goes stale, and it is
 * frozen, so callers cannot replace a member.
 */
export function freezeProjection<Projection extends object>(members: {
    [K in keyof Projection]: Getter<Projection[K]>;
}): Projection {
    const projection = {} as Projection;

    for (const key of Object.keys(members) as Array<keyof Projection>) {
        Object.defineProperty(projection, key, {
            get: members[key] as Getter<unknown>,
            enumerable: true,
        });
    }

    return Object.freeze(projection);
}
