import { sessionCookieNames } from '@reservo/web-session';

/** `rs_at` and `rs_rt`. The proxy imports this, so it has no page-only imports. */
export const cookieNames = sessionCookieNames('rs');
export const { access: ACCESS_COOKIE, refresh: REFRESH_COOKIE } = cookieNames;
