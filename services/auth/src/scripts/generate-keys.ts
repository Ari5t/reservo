// Prints a fresh Ed25519 key pair for local development, as single-line .env entries.
// Usage: pnpm --filter @reservo/auth keys:generate >> ../../.env (then remove old entries).
import { generateKeyPairSync } from 'node:crypto';

export function generateKeyPair(): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  return { privateKey, publicKey };
}

const oneLine = (pem: string) => pem.trim().replace(/\n/g, '\\n');

if (import.meta.url === `file://${process.argv[1]}`) {
  const { privateKey, publicKey } = generateKeyPair();
  console.log(`AUTH_JWT_PRIVATE_KEY="${oneLine(privateKey)}"`);
  console.log(`AUTH_JWT_PUBLIC_KEY="${oneLine(publicKey)}"`);
}
