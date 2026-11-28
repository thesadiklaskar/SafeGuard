import {NativeModules} from 'react-native';

export type BlockedEvent = {
  domain: string;
  category: 'adult' | 'gambling' | 'restricted';
  timestamp: number;
};

export type AnalyticsPayload = {
  events: BlockedEvent[];
};

export type VerifyResult = {
  ok: boolean;
  message: string;
};

type SafeGuardVpnNative = {
  startProtection(): Promise<boolean>;
  stopProtection(): Promise<boolean>;
  isProtectionActive(): Promise<boolean>;
  verifyProtection(): Promise<VerifyResult>;
  getAnalytics(rangeHours: number): Promise<AnalyticsPayload>;
  copyToClipboard(value: string): Promise<boolean>;
  openVpnSettings(): Promise<boolean>;
  getOnboardingComplete(): Promise<boolean>;
  setOnboardingComplete(): Promise<boolean>;
};

const nativeModule = NativeModules.SafeGuardVpn as SafeGuardVpnNative | undefined;

function requireNative(): SafeGuardVpnNative {
  if (!nativeModule) {
    throw new Error('SafeGuardVpn native module is unavailable. Build and install the Android app.');
  }
  return nativeModule;
}

export const DnsVpn = {
  startProtection: () => requireNative().startProtection(),
  stopProtection: () => requireNative().stopProtection(),
  isProtectionActive: () => requireNative().isProtectionActive(),
  verifyProtection: () => requireNative().verifyProtection(),
  getAnalytics: (rangeHours: number) => requireNative().getAnalytics(rangeHours),
  copyToClipboard: (value: string) => requireNative().copyToClipboard(value),
  openVpnSettings: () => requireNative().openVpnSettings(),
  getOnboardingComplete: () => requireNative().getOnboardingComplete(),
  setOnboardingComplete: () => requireNative().setOnboardingComplete(),
};
