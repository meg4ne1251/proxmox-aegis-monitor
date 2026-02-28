// client/src/components/license/LicenseBadge.tsx
import React from 'react';
import { useLicense } from '../../hooks/useLicense';
import { COLORS } from '../../config/constants';

interface LicenseBadgeProps {
  onClick?: () => void;
}

export default function LicenseBadge({ onClick }: LicenseBadgeProps) {
  const { isPro } = useLicense();

  return (
    <button
      className={`license-badge ${isPro ? 'pro' : 'free'}`}
      onClick={onClick}
      style={{
        color: isPro ? COLORS.licensePro : COLORS.licenseFree,
        borderColor: isPro ? COLORS.licensePro : COLORS.licenseFree,
      }}
    >
      {isPro ? 'PRO' : 'COMMUNITY'}
    </button>
  );
}
