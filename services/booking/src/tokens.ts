/** Injection token for the validated BookingConfig. */
export const CONFIG = Symbol('CONFIG');
/** Injection token for the clock (`() => Date`); tests move the time. */
export const CLOCK = Symbol('CLOCK');

export type Clock = () => Date;
