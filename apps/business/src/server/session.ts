import { sessionCookieNames } from '@reservo/web-session';

/** `rb_at` and `rb_rt`. The proxy imports this, so it has no page-only imports. */
export const cookieNames = sessionCookieNames('rb');
export const { access: ACCESS_COOKIE } = cookieNames;
