// client/src/stores/licenseStore.ts
import { create } from 'zustand';
import type { LicenseInfo, LicenseStatusResponse } from '../types';
import { STORAGE_KEYS, DEFAULT_FREE_FEATURES } from '../config/constants';

interface ActivationResult {
  success: boolean;
  error?: string;
  message?: string;
}

interface LicenseStore {
  tier: 'free' | 'pro';
  features: string[];
  licensee: string | null;
  activatedAt: string | null;
  loading: boolean;

  // Actions
  setLicenseInfo: (info: LicenseInfo) => void;
  fetchLicenseStatus: () => Promise<void>;
  activateLicense: (key: string) => Promise<ActivationResult>;
  deactivateLicense: () => Promise<ActivationResult>;
}

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(STORAGE_KEYS.token);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export const useLicenseStore = create<LicenseStore>((set) => ({
  tier: 'free',
  features: [...DEFAULT_FREE_FEATURES],
  licensee: null,
  activatedAt: null,
  loading: false,

  setLicenseInfo: (info: LicenseInfo) => {
    set({
      tier: info.tier,
      features: info.features,
    });
  },

  fetchLicenseStatus: async () => {
    set({ loading: true });
    try {
      const res = await fetch('/api/license/status', {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data: LicenseStatusResponse = await res.json();
        set({
          tier: data.tier,
          features: data.features,
          licensee: data.licensee,
          activatedAt: data.activatedAt,
          loading: false,
        });
      } else {
        set({ loading: false });
      }
    } catch {
      set({ loading: false });
    }
  },

  activateLicense: async (key: string): Promise<ActivationResult> => {
    set({ loading: true });
    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ licenseKey: key }),
      });
      const data = await res.json();
      if (data.success) {
        set({
          tier: 'pro',
          features: data.features || [],
          licensee: data.licensee || null,
          loading: false,
        });
        return { success: true };
      } else {
        set({ loading: false });
        return { success: false, error: data.error, message: data.message };
      }
    } catch {
      set({ loading: false });
      return { success: false, error: 'NETWORK_ERROR', message: 'Failed to connect to server' };
    }
  },

  deactivateLicense: async (): Promise<ActivationResult> => {
    set({ loading: true });
    try {
      const res = await fetch('/api/license/deactivate', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        set({
          tier: 'free',
          features: [...DEFAULT_FREE_FEATURES],
          licensee: null,
          activatedAt: null,
          loading: false,
        });
        // Reset view to bridge
        localStorage.setItem(STORAGE_KEYS.view, 'bridge');
        return { success: true };
      }
      set({ loading: false });
      return { success: false, message: data.message };
    } catch {
      set({ loading: false });
      return { success: false, message: 'Failed to connect to server' };
    }
  },
}));
