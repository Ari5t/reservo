/** Injection token for the validated PaymentsConfig. */
export const CONFIG = Symbol('CONFIG');
/** Injection token for the clock (`() => Date`); tests move the time. */
export const CLOCK = Symbol('CLOCK');
/** Injection token for the Stripe client. */
export const STRIPE = Symbol('STRIPE');

export type Clock = () => Date;
