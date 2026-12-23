import { getRequestConfig } from 'next-intl/server';

// One locale, no URL prefix. A second locale arrives with its own messages file.
export default getRequestConfig(async () => ({
  locale: 'en',
  messages: (await import('../../messages/en.json')).default,
}));
