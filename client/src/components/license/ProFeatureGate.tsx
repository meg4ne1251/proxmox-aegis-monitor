// client/src/components/license/ProFeatureGate.tsx
import React from 'react';
import { useLicense } from '../../hooks/useLicense';

interface ProFeatureGateProps {
  feature: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export default function ProFeatureGate({ feature, children, fallback }: ProFeatureGateProps) {
  const { hasFeature } = useLicense();

  if (!hasFeature(feature)) {
    return fallback ? <>{fallback}</> : null;
  }

  return <>{children}</>;
}
