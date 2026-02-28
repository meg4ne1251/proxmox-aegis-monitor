// client/src/utils/featureGate.ts
import type { LicenseFeature } from '../types';

export function hasFeature(features: string[], feature: LicenseFeature): boolean {
  return features.includes(feature);
}
