// scripts/generate-keypair.ts
import { generateKeyPairSync } from 'crypto';
import { writeFileSync, mkdirSync } from 'fs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 4096,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

// ライセンスサーバー用（秘密鍵）
mkdirSync('license-server/keys', { recursive: true });
writeFileSync('license-server/keys/private.pem', privateKey);

// メインサーバー用（公開鍵）
mkdirSync('server/src/license/keys', { recursive: true });
writeFileSync('server/src/license/keys/public.pem', publicKey);

console.log('RSA key pair generated successfully.');
console.log('  Private key: license-server/keys/private.pem');
console.log('  Public key:  server/src/license/keys/public.pem');
