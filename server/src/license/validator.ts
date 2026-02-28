// server/src/license/validator.ts
import { createVerify } from 'crypto';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { LicensePayload } from '@shared/types';

let PUBLIC_KEY: string | null = null;

function loadPublicKey(): string | null {
  const keyPath = join(__dirname, 'keys', 'public.pem');
  if (existsSync(keyPath)) {
    return readFileSync(keyPath, 'utf-8');
  }
  return null;
}

export interface ValidationResult {
  valid: boolean;
  payload?: LicensePayload;
  error?: 'INVALID_FORMAT' | 'SIGNATURE_INVALID' | 'DECODE_ERROR' | 'NO_PUBLIC_KEY';
}

export function validateLicenseKey(licenseKey: string): ValidationResult {
  if (!PUBLIC_KEY) {
    PUBLIC_KEY = loadPublicKey();
  }

  if (!PUBLIC_KEY) {
    return { valid: false, error: 'NO_PUBLIC_KEY' };
  }

  // 1. Strip prefix
  const stripped = licenseKey.replace(/^SG3D-PRO-/, '');

  // 2. Separate payload and signature
  const lastDot = stripped.lastIndexOf('.');
  if (lastDot === -1) {
    return { valid: false, error: 'INVALID_FORMAT' };
  }
  const payloadB64 = stripped.substring(0, lastDot);
  const signatureB64 = stripped.substring(lastDot + 1);

  // 3. Decode payload
  let payloadJson: string;
  let payload: LicensePayload;
  try {
    payloadJson = Buffer.from(payloadB64, 'base64').toString('utf-8');
    payload = JSON.parse(payloadJson);
  } catch {
    return { valid: false, error: 'DECODE_ERROR' };
  }

  // 4. RSA-SHA256 signature verification (using raw JSON string)
  const verify = createVerify('RSA-SHA256');
  verify.update(payloadJson);
  const isValid = verify.verify(PUBLIC_KEY, signatureB64, 'base64');

  if (!isValid) {
    return { valid: false, error: 'SIGNATURE_INVALID' };
  }

  // 5. Payload structure validation
  if (
    typeof payload.id !== 'string' ||
    payload.type !== 'pro' ||
    !Array.isArray(payload.features) ||
    typeof payload.licensee?.email !== 'string' ||
    payload.version !== 1
  ) {
    return { valid: false, error: 'INVALID_FORMAT' };
  }

  return { valid: true, payload };
}
