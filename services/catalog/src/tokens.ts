/** Injection token for the validated CatalogConfig. */
export const CONFIG = Symbol('CONFIG');
/** Injection token for the clock (`() => Date`); tests pin the time. */
export const CLOCK = Symbol('CLOCK');
/** Injection token for the ioredis client. */
export const REDIS = Symbol('REDIS');

export type Clock = () => Date;
