import { sessionCookieNames } from '@reservo/web-session';

/** `ra_at` and `ra_rt`. The proxy imports this, so it has no page-only imports. */
export const cookieNames = sessionCookieNames('ra');
export const { access: ACCESS_COOKIE } = cookieNames;
