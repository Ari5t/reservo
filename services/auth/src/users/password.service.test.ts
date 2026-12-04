import { normalizeEmail } from './users.service.js';
import { PasswordService } from './password.service.js';

let passwords: PasswordService;

beforeAll(async () => {
  passwords = new PasswordService();
  await passwords.onModuleInit();
});

test('hashes with argon2id and the OWASP parameters, never storing the password', async () => {
  const hash = await passwords.hash('correct-horse-battery');
  expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  expect(hash).not.toContain('correct-horse-battery');
});

test('verifies the right password and rejects a wrong one', async () => {
  const hash = await passwords.hash('correct-horse-battery');
  expect(await passwords.verify(hash, 'correct-horse-battery')).toBe(true);
  expect(await passwords.verify(hash, 'wrong-password')).toBe(false);
});

test('an unknown user still fails after doing the same work', async () => {
  expect(await passwords.verify(undefined, 'dummy-password-for-timing')).toBe(false);
});

test('a malformed stored hash fails instead of throwing', async () => {
  expect(await passwords.verify('not-a-hash', 'anything')).toBe(false);
});

test('emails are trimmed and lowercased', () => {
  expect(normalizeEmail('  Ann@Example.COM ')).toBe('ann@example.com');
});
