import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';
import { loadConfig } from '../config.js';

test('keys:generate prints a pair that loads through config and signs verifiable tokens', async () => {
  const script = fileURLToPath(new URL('./generate-keys.ts', import.meta.url));
  const output = execFileSync(process.execPath, [script], { encoding: 'utf8' });
  const env = Object.fromEntries(
    output
      .trim()
      .split('\n')
      .map((line) => {
        const [key, ...rest] = line.split('=');
        return [key, rest.join('=').replace(/^"|"$/g, '')];
      }),
  );
  expect(Object.keys(env)).toEqual(['AUTH_JWT_PRIVATE_KEY', 'AUTH_JWT_PUBLIC_KEY']);

  const config = loadConfig({
    ...env,
    AUTH_DATABASE_URL: 'postgres://a:b@localhost/auth',
    RABBITMQ_URL: 'amqp://localhost',
  });
  const privateKey = await importPKCS8(config.AUTH_JWT_PRIVATE_KEY, 'EdDSA');
  const publicKey = await importSPKI(config.AUTH_JWT_PUBLIC_KEY, 'EdDSA');
  const token = await new SignJWT({ role: 'client' })
    .setProtectedHeader({ alg: 'EdDSA' })
    .setSubject('u1')
    .sign(privateKey);
  const { payload } = await jwtVerify(token, publicKey);
  expect(payload).toMatchObject({ sub: 'u1', role: 'client' });
});
