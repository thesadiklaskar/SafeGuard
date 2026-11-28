import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaProvider, SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {ActionButton} from './src/components/ActionButton';
import {AnalyticsScreen} from './src/screens/AnalyticsScreen';
import {DnsVpn, VerifyResult} from './src/native/DnsVpn';
import {colors, shadow} from './src/theme';

type Tab = 'home' | 'analytics';

function SafeGuardApp() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [notice, setNotice] = useState('');

  const refreshStatus = useCallback(async () => {
    try {
      setActive(await DnsVpn.isProtectionActive());
    } catch {
      setActive(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([DnsVpn.getOnboardingComplete(), DnsVpn.isProtectionActive()])
      .then(([complete, running]) => {
        if (mounted) {
          setOnboarded(complete);
          setActive(running);
          setReady(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setReady(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (tab === 'home' && onboarded) {
      refreshStatus();
    }
  }, [tab, onboarded, refreshStatus]);

  const completeOnboarding = async () => {
    try {
      await DnsVpn.setOnboardingComplete();
    } catch {
      // The onboarding screen remains usable even if preference storage fails.
    }
    setOnboarded(true);
  };

  const toggleProtection = async () => {
    setBusy(true);
    setVerify(null);
    setNotice('');
    try {
      if (active) {
        await DnsVpn.stopProtection();
        setActive(false);
        setNotice('Protection stopped.');
      } else {
        const accepted = await DnsVpn.startProtection();
        await refreshStatus();
        setNotice(accepted ? 'Protection request completed.' : 'VPN permission was not granted.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to change protection state.');
    } finally {
      setBusy(false);
    }
  };

  const verifyProtection = async () => {
    setBusy(true);
    setVerify(null);
    try {
      const result = await DnsVpn.verifyProtection();
      setVerify(result);
    } catch {
      setVerify({ok: false, message: 'Could not complete the local verification.'});
    } finally {
      setBusy(false);
    }
  };

  const openVpnHelp = async () => {
    try {
      await DnsVpn.openVpnSettings();
    } catch {
      setNotice('Open Android Settings → Network & Internet → VPN manually.');
    }
    setGuideVisible(true);
  };

  if (!ready) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Preparing SafeGuard DNS</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      {!onboarded ? (
        <View style={styles.welcomeScreen}>
          <View style={styles.welcomeMark}>
            <Text style={styles.welcomeShield}>✓</Text>
          </View>
          <Text style={styles.brand}>SafeGuard DNS</Text>
          <Text style={styles.welcomeTitle}>A safer place to browse.</Text>
          <Text style={styles.welcomeBody}>
            1-Tap protection against adult and gambling domains with DNS-only filtering. Regular web traffic is not intentionally routed into the tunnel.
          </Text>
          <View style={styles.welcomePoints}>
            <FeatureLine icon="🛡️" title="Family-friendly DNS" body="Control D Family resolver" />
            <FeatureLine icon="⚡" title="Lightweight tunnel" body="No full-device traffic proxy" />
            <FeatureLine icon="🔒" title="Private analytics" body="Blocked events stay on this device" />
          </View>
          <ActionButton title="Get Started" onPress={completeOnboarding} style={styles.welcomeButton} />
          <Text style={styles.smallDisclaimer}>Filtering applies to system DNS. Custom DNS, encrypted DNS and app-level resolvers may bypass it.</Text>
        </View>
      ) : (
        <>
          <View style={styles.topBar}>
            <View style={styles.brandMark}><Text style={styles.brandMarkText}>S</Text></View>
            <View style={styles.flexFill}>
              <Text style={styles.topTitle}>SafeGuard DNS</Text>
              <Text style={styles.topSubtitle}>PRIVATE FAMILY PROTECTION</Text>
            </View>
            <View style={styles.statusPill}>
              <View style={[styles.statusDot, {backgroundColor: active ? colors.green : colors.amber}]} />
              <Text style={styles.statusPillText}>{active ? 'ACTIVE' : 'OFF'}</Text>
            </View>
          </View>

          <View style={styles.page}>
            {tab === 'home' ? (
              <ScrollView contentContainerStyle={styles.homeContent} showsVerticalScrollIndicator={false}>
                <View style={[styles.statusCard, active ? styles.statusCardActive : styles.statusCardInactive]}>
                  <View style={[styles.bigShield, active ? styles.bigShieldActive : styles.bigShieldInactive]}>
                    <Text style={styles.bigShieldText}>{active ? '✓' : '!'}</Text>
                  </View>
                  <Text style={styles.statusCardEyebrow}>{active ? 'YOUR DEVICE IS PROTECTED' : 'PROTECTION IS PAUSED'}</Text>
                  <Text style={styles.statusCardTitle}>{active ? 'Protection is on' : 'Stay one tap safer'}</Text>
                  <Text style={styles.statusCardCaption}>
                    {active ? 'System DNS requests are sent through the local filter.' : 'Activate the local DNS filter to help block adult and gambling domains.'}
                  </Text>
                  <ActionButton
                    title={active ? 'Deactivate Protection' : 'Activate Protection'}
                    onPress={toggleProtection}
                    busy={busy}
                    secondary={active}
                    style={styles.toggleButton}
                  />
                </View>

                <View style={styles.dnsCard}>
                  <View style={styles.dnsCardTop}>
                    <View>
                      <Text style={styles.cardEyebrow}>ACTIVE DNS PROFILE</Text>
                      <Text style={styles.dnsName}>Control D Family</Text>
                    </View>
                    <View style={styles.familyBadge}><Text style={styles.familyBadgeText}>FAMILY</Text></View>
                  </View>
                  <View style={styles.serverRow}>
                    <View>
                      <Text style={styles.serverAddress}>76.76.2.4</Text>
                      <Text style={styles.serverLabel}>Primary resolver</Text>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => DnsVpn.copyToClipboard('76.76.2.4').then(() => setNotice('Primary DNS address copied.')).catch(() => setNotice('Copy failed.'))}
                      style={styles.copyButton}>
                      <Text style={styles.copyButtonText}>Copy</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.serverDivider} />
                  <View style={styles.serverRow}>
                    <View>
                      <Text style={styles.serverSecondary}>76.76.10.4</Text>
                      <Text style={styles.serverLabel}>Fallback resolver</Text>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => DnsVpn.copyToClipboard('76.76.10.4').then(() => setNotice('Fallback DNS address copied.')).catch(() => setNotice('Copy failed.'))}
                      style={styles.copyButton}>
                      <Text style={styles.copyButtonText}>Copy</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.dnsNote}>The .4 endpoints are the official Family Friendly preset.</Text>
                </View>

                <Text style={styles.sectionTitle}>Protection tools</Text>
                <View style={styles.toolsCard}>
                  <ToolRow icon="🔐" title="Prevent VPN bypass" description="Open Android VPN settings and review Always-on." onPress={openVpnHelp} />
                  <View style={styles.toolDivider} />
                  <ToolRow icon="✓" title="Verify protection" description="Probe the Family resolver and its adult-domain filter." onPress={verifyProtection} />
                </View>

                {verify ? (
                  <View style={[styles.resultCard, verify.ok ? styles.resultCardSuccess : styles.resultCardWarning]}>
                    <Text style={[styles.resultTitle, {color: verify.ok ? colors.green : colors.amber}]}>{verify.ok ? 'Verification passed' : 'Verification needs attention'}</Text>
                    <Text style={styles.resultText}>{verify.message}</Text>
                  </View>
                ) : null}
                {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

                <View style={styles.limitCard}>
                  <Text style={styles.limitTitle}>Know what is protected</Text>
                  <Text style={styles.limitText}>
                    This DNS-only setup routes Android system DNS to a local resolver endpoint. It does not inspect arbitrary port 53 traffic, DoH, DoT, DoQ or in-app DNS. It cannot guarantee zero latency or zero battery use.
                  </Text>
                </View>
              </ScrollView>
            ) : (
              <AnalyticsScreen />
            )}
          </View>

          <View style={[styles.bottomBar, {paddingBottom: Math.max(insets.bottom, 10)}]}>
            <TabButton label="Home" icon="⌂" active={tab === 'home'} onPress={() => setTab('home')} />
            <TabButton label="Analytics" icon="▥" active={tab === 'analytics'} onPress={() => setTab('analytics')} />
          </View>
        </>
      )}

      <Modal visible={guideVisible} transparent animationType="fade" onRequestClose={() => setGuideVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.guideCard}>
            <View style={styles.guideHeader}>
              <Text style={styles.guideTitle}>Android VPN settings</Text>
              <TouchableOpacity onPress={() => setGuideVisible(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
            </View>
            <Text style={styles.guideIntro}>Use Always-on to let Android restart the DNS service. Settings labels can vary by device.</Text>
            <GuideStep number="1" title="Choose SafeGuard DNS" body="Open the VPN list and tap the settings gear beside SafeGuard DNS." />
            <GuideStep number="2" title="Enable Always-on VPN" body="Turn on Always-on VPN so Android can reconnect after restart." />
            <GuideStep number="3" title="Keep lockdown off in DNS-only mode" body="Block connections without VPN can stop normal browsing because this app intentionally does not route all internet traffic through the tunnel." warning />
            <ActionButton title="Got it" onPress={() => setGuideVisible(false)} style={styles.guideButton} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function FeatureLine({icon, title, body}: {icon: string; title: string; body: string}) {
  return (
    <View style={styles.featureLine}>
      <View style={styles.featureIcon}><Text style={styles.featureIconText}>{icon}</Text></View>
      <View style={styles.flexFill}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureBody}>{body}</Text>
      </View>
    </View>
  );
}

function ToolRow({icon, title, description, onPress}: {icon: string; title: string; description: string; onPress: () => void}) {
  return (
    <TouchableOpacity activeOpacity={0.8} style={styles.toolRow} onPress={onPress}>
      <View style={styles.toolIcon}><Text style={styles.toolIconText}>{icon}</Text></View>
      <View style={styles.flexFill}>
        <Text style={styles.toolTitle}>{title}</Text>
        <Text style={styles.toolDescription}>{description}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

function GuideStep({number, title, body, warning}: {number: string; title: string; body: string; warning?: boolean}) {
  return (
    <View style={styles.guideStep}>
      <View style={[styles.stepNumber, warning && styles.stepNumberWarning]}><Text style={[styles.stepNumberText, warning && styles.stepNumberTextWarning]}>{number}</Text></View>
      <View style={styles.flexFill}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepBody}>{body}</Text>
      </View>
    </View>
  );
}

function TabButton({label, icon, active, onPress}: {label: string; icon: string; active: boolean; onPress: () => void}) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.tabButton} accessibilityRole="button" accessibilityState={{selected: active}}>
      <Text style={[styles.tabIcon, active && styles.tabActive]}>{icon}</Text>
      <Text style={[styles.tabLabel, active && styles.tabActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeGuardApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  loadingScreen: {flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 12},
  loadingText: {fontSize: 13, color: colors.muted, fontWeight: '600'},
  welcomeScreen: {flex: 1, paddingHorizontal: 26, paddingTop: 42, paddingBottom: 22, alignItems: 'center', justifyContent: 'center'},
  welcomeMark: {width: 82, height: 82, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', shadowColor: colors.primary, shadowOpacity: 0.2, shadowRadius: 16, elevation: 6},
  welcomeShield: {fontSize: 43, color: '#FFFFFF', fontWeight: '900'},
  brand: {fontSize: 14, color: colors.primary, fontWeight: '800', letterSpacing: 1.2, marginTop: 18},
  welcomeTitle: {fontSize: 29, lineHeight: 35, fontWeight: '900', color: colors.text, textAlign: 'center', marginTop: 16, letterSpacing: -0.8},
  welcomeBody: {fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 21, marginTop: 12},
  welcomePoints: {alignSelf: 'stretch', gap: 15, marginTop: 32, marginBottom: 28},
  featureLine: {flexDirection: 'row', alignItems: 'center', gap: 13},
  featureIcon: {width: 43, height: 43, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadow},
  featureTitle: {fontSize: 14, fontWeight: '800', color: colors.text},
  featureBody: {fontSize: 12, color: colors.muted, marginTop: 3},
  welcomeButton: {alignSelf: 'stretch'},
  smallDisclaimer: {fontSize: 10, color: colors.muted, textAlign: 'center', marginTop: 15, lineHeight: 15},
  topBar: {paddingHorizontal: 20, paddingTop: 10, paddingBottom: 13, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: colors.background},
  brandMark: {width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center'},
  brandMarkText: {color: '#FFFFFF', fontSize: 16, fontWeight: '900'},
  flexFill: {flex: 1},
  bigShieldText: {fontSize: 31},
  featureIconText: {fontSize: 18},
  toolIconText: {fontSize: 19},
  resultCardSuccess: {borderColor: '#BCE8D4'},
  resultCardWarning: {borderColor: '#F1D9A5'},
  guideButton: {marginTop: 12},
  stepNumberWarning: {backgroundColor: colors.amberSoft},
  stepNumberTextWarning: {color: colors.amber},
  topTitle: {fontSize: 17, color: colors.text, fontWeight: '900', letterSpacing: -0.3},
  topSubtitle: {fontSize: 8, color: colors.muted, fontWeight: '800', letterSpacing: 1.1, marginTop: 2},
  statusPill: {borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 11, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 6},
  statusDot: {width: 7, height: 7, borderRadius: 5},
  statusPillText: {fontSize: 9, fontWeight: '900', color: colors.text, letterSpacing: 0.8},
  page: {flex: 1},
  homeContent: {paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26, gap: 16},
  statusCard: {borderRadius: 23, padding: 20, alignItems: 'center', ...shadow},
  statusCardActive: {backgroundColor: '#E8F7F0', borderWidth: 1, borderColor: '#D0EFE0'},
  statusCardInactive: {backgroundColor: '#FFF6E6', borderWidth: 1, borderColor: '#F4E3C1'},
  bigShield: {width: 66, height: 66, borderRadius: 23, alignItems: 'center', justifyContent: 'center'},
  bigShieldActive: {backgroundColor: '#D0F0E0'},
  bigShieldInactive: {backgroundColor: '#FBE8BE'},
  statusCardEyebrow: {fontSize: 9, letterSpacing: 1.4, fontWeight: '900', color: colors.muted, marginTop: 15},
  statusCardTitle: {fontSize: 21, fontWeight: '900', color: colors.text, marginTop: 5},
  statusCardCaption: {fontSize: 12, lineHeight: 18, color: colors.muted, textAlign: 'center', marginTop: 6, maxWidth: 275},
  toggleButton: {alignSelf: 'stretch', marginTop: 17},
  dnsCard: {backgroundColor: colors.surface, padding: 18, borderRadius: 20, ...shadow},
  dnsCardTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 17},
  cardEyebrow: {fontSize: 9, color: colors.muted, letterSpacing: 1.1, fontWeight: '900'},
  dnsName: {fontSize: 17, color: colors.text, fontWeight: '900', marginTop: 5},
  familyBadge: {backgroundColor: colors.greenSoft, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 6},
  familyBadgeText: {fontSize: 9, letterSpacing: 0.7, fontWeight: '900', color: colors.green},
  serverRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  serverAddress: {fontSize: 16, color: colors.text, fontWeight: '900', letterSpacing: 0.4},
  serverSecondary: {fontSize: 14, color: colors.text, fontWeight: '800'},
  serverLabel: {fontSize: 10, color: colors.muted, marginTop: 3},
  copyButton: {paddingVertical: 7, paddingHorizontal: 13, backgroundColor: colors.primarySoft, borderRadius: 10},
  copyButtonText: {fontSize: 11, fontWeight: '800', color: colors.primary},
  serverDivider: {height: 1, backgroundColor: colors.border, marginVertical: 13},
  dnsNote: {fontSize: 10, color: colors.muted, marginTop: 14, lineHeight: 15},
  sectionTitle: {fontSize: 16, color: colors.text, fontWeight: '900', marginBottom: -7},
  toolsCard: {backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 15, ...shadow},
  toolRow: {minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12},
  toolIcon: {width: 41, height: 41, borderRadius: 13, backgroundColor: '#F0F4FA', alignItems: 'center', justifyContent: 'center'},
  toolTitle: {fontSize: 13, fontWeight: '800', color: colors.text},
  toolDescription: {fontSize: 10, color: colors.muted, marginTop: 3, lineHeight: 14},
  chevron: {fontSize: 26, color: '#A4AFBF'},
  toolDivider: {height: 1, backgroundColor: colors.border},
  resultCard: {backgroundColor: colors.surface, borderWidth: 1, padding: 14, borderRadius: 15},
  resultTitle: {fontSize: 13, fontWeight: '900'},
  resultText: {fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 5},
  noticeText: {fontSize: 11, color: colors.primary, textAlign: 'center'},
  limitCard: {backgroundColor: '#EFF3F9', padding: 15, borderRadius: 16},
  limitTitle: {fontSize: 12, fontWeight: '900', color: colors.text},
  limitText: {fontSize: 10, lineHeight: 16, color: colors.muted, marginTop: 5},
  bottomBar: {flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface, paddingTop: 9, paddingHorizontal: 30, justifyContent: 'space-around'},
  tabButton: {alignItems: 'center', justifyContent: 'center', minWidth: 90, gap: 3},
  tabIcon: {fontSize: 21, color: '#9AA6B7'},
  tabLabel: {fontSize: 10, color: '#9AA6B7', fontWeight: '800'},
  tabActive: {color: colors.primary},
  modalBackdrop: {flex: 1, backgroundColor: 'rgba(10,20,35,0.45)', justifyContent: 'center', padding: 22},
  guideCard: {backgroundColor: colors.surface, borderRadius: 23, padding: 20, ...shadow},
  guideHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  guideTitle: {fontSize: 18, fontWeight: '900', color: colors.text},
  closeText: {fontSize: 20, color: colors.muted, padding: 3},
  guideIntro: {fontSize: 12, lineHeight: 18, color: colors.muted, marginTop: 8, marginBottom: 17},
  guideStep: {flexDirection: 'row', gap: 12, marginBottom: 15},
  stepNumber: {width: 28, height: 28, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center'},
  stepNumberText: {fontSize: 12, fontWeight: '900', color: colors.primary},
  stepTitle: {fontSize: 12, fontWeight: '900', color: colors.text},
  stepBody: {fontSize: 10, color: colors.muted, lineHeight: 15, marginTop: 3},
});
