import { parseConfig } from './config';

const valid = {
  GATEWAY_URL: 'http://127.0.0.1:3000/',
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_abc',
};

describe('parseConfig', () => {
  it('accepts a test key and trims the trailing slash', () => {
    expect(parseConfig(valid)).toEqual({
      gatewayUrl: 'http://127.0.0.1:3000',
      stripePublishableKey: 'pk_test_abc',
    });
  });

  it('refuses a live publishable key without echoing it', () => {
    const env = { ...valid, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_secretvalue' };
    expect(() => parseConfig(env)).toThrow(/pk_test_/);
    expect(() => parseConfig(env)).not.toThrow(/secretvalue/);
  });

  it('refuses a missing gateway URL', () => {
    expect(() => parseConfig({ NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_abc' })).toThrow(
      /GATEWAY_URL/,
    );
  });

  it('refuses a missing publishable key', () => {
    expect(() => parseConfig({ GATEWAY_URL: valid.GATEWAY_URL })).toThrow(
      /NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/,
    );
  });
});
