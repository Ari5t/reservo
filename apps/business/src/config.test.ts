import { parseConfig } from './config';

const valid = { GATEWAY_URL: 'http://127.0.0.1:3000/', WEB_URL: 'http://localhost:3100' };

describe('parseConfig', () => {
  it('trims the trailing slash of the gateway URL', () => {
    expect(parseConfig(valid)).toEqual({
      gatewayUrl: 'http://127.0.0.1:3000',
      webUrl: 'http://localhost:3100',
    });
  });

  it.each(['GATEWAY_URL', 'WEB_URL'] as const)('refuses a missing %s', (name) => {
    expect(() => parseConfig({ ...valid, [name]: undefined })).toThrow(name);
  });

  it('refuses a script URL without echoing it', () => {
    const env = { ...valid, WEB_URL: 'javascript:secretvalue' };
    expect(() => parseConfig(env)).toThrow(/WEB_URL/);
    expect(() => parseConfig(env)).not.toThrow(/secretvalue/);
  });
});
