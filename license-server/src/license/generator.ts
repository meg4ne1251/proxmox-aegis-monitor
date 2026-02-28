// license-server/src/license/generator.ts
import { createSign, randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

const PRIVATE_KEY = readFileSync(
  join(process.cwd(), 'keys', 'private.pem'),
  'utf-8',
);

export interface LicensePayload {
  id: string;
  type: 'pro';
  licensee: {
    email: string;
    name?: string;
  };
  features: string[];
  issuedAt: string;
  version: 1;
}

export interface GeneratedLicense {
  id: string;
  licenseKey: string;
  payload: LicensePayload;
  stripePaymentIntentId: string | null;
  stripeCustomerId: string | null;
}

export interface GenerateInput {
  email: string;
  name?: string;
  stripePaymentIntentId?: string | null;
  stripeCustomerId?: string | null;
}

export function generateLicenseKey(input: GenerateInput): GeneratedLicense {
  const payload: LicensePayload = {
    id: randomUUID(),
    type: 'pro',
    licensee: {
      email: input.email,
      name: input.name,
    },
    features: ['space_battle_view', '3d_models', 'post_processing'],
    issuedAt: new Date().toISOString(),
    version: 1,
  };

  // JSON → Base64
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson).toString('base64');

  // RSA-SHA256 署名
  const sign = createSign('RSA-SHA256');
  sign.update(payloadJson);
  const signatureB64 = sign.sign(PRIVATE_KEY, 'base64');

  // ライセンスキー組み立て
  const licenseKey = `SG3D-PRO-${payloadB64}.${signatureB64}`;

  return {
    id: payload.id,
    licenseKey,
    payload,
    stripePaymentIntentId: input.stripePaymentIntentId ?? null,
    stripeCustomerId: input.stripeCustomerId ?? null,
  };
}
