// client/src/hooks/useLicense.ts
import { useLicenseStore } from '../stores/licenseStore';

export function useLicense() {
  const tier = useLicenseStore((s) => s.tier);
  const features = useLicenseStore((s) => s.features);
  const licensee = useLicenseStore((s) => s.licensee);
  const loading = useLicenseStore((s) => s.loading);

  const isPro = tier === 'pro';
  const hasFeature = (feature: string) => features.includes(feature);
  const canAccessSpaceBattle = hasFeature('space_battle_view');

  return { tier, isPro, hasFeature, canAccessSpaceBattle, licensee, loading, features };
}
