import { createGateway } from '@reservo/web-session/server';
import { getConfig } from '../config';
import { cookieNames } from './session';

export const { callGateway, currentRole } = createGateway({
  cookies: cookieNames,
  gatewayUrl: () => getConfig().gatewayUrl,
});
