import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { NavigationScreen } from '../features/navigation/NavigationScreen';
import { ForumScreen } from '../features/forum/ForumScreen';
import { DashboardScreen } from '../features/profile/DashboardScreen';
import { AuthScreen } from '../features/auth/AuthScreen';
import { ResetPasswordScreen } from '../features/auth/ResetPasswordScreen';
import { supabase } from '../core/services/supabase';
import { useStore } from '../core/store';
import { useSaved } from '../core/store/saved';
import { useLocation } from '../core/hooks/useLocation';
import { useNearbyChargers } from '../core/hooks/useNearbyChargers';
import { useThemeColors } from '../core/hooks/useThemeColors';
import { Btn, H1, H3, Icon, Note, Page, Sub, TextLink, TopBar, type IconName } from '../components/ui/kit';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../core/hooks/useNetworkStatus';
import { T, FontFamily } from '../theme/typography';
import type { ColorSet } from '../theme/themes';
import { TERMS_AND_CONDITIONS } from '../core/constants/termsAndConditions';
import { acceptTerms } from '../core/services/authService';

export type AppTab = 'Navigation' | 'Community' | 'Profile';

const TABS: { key: AppTab; icon: IconName; label: string }[] = [
  { key: 'Navigation', icon: 'map-marker', label: 'Map'       },
  { key: 'Community',  icon: 'forum',      label: 'Community' },
  { key: 'Profile',    icon: 'car-side',   label: 'My car'    },
];

const TERMS_POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'lock-outline',         title: 'Your data stays yours',         body: "We don't sell your personal data." },
  { icon: 'ev-station',           title: 'Charger details can be wrong',  body: 'They come from other sources, so a charger may be busy, broken or gone.' },
  { icon: 'steering',             title: 'Set your route before you drive', body: 'Follow the road and the signs first, then the app.' },
];

export function AppNavigator() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const [activeTab,      setActiveTab]   = useState<AppTab>('Navigation');
  const [driving,        setDriving]     = useState(false);
  const [readTerms,      setReadTerms]   = useState(false);
  const [showReset,      setShowReset]   = useState(false);
  const [tcAccepting,    setTcAccepting] = useState(false);
  const [tcDeclineMsg,   setTcDeclineMsg] = useState('');

  const switchTab = setActiveTab;

  const { isConnected } = useNetworkStatus();

  const profile           = useStore(s => s.profile);
  const profileLoaded     = useStore(s => s.profileLoaded);
  const onboardingActive  = useStore(s => s.onboardingActive);
  const termsAcceptedAt   = useStore(s => s.termsAcceptedAt);
  const setTermsAccepted  = useStore(s => s.setTermsAccepted);
  const loadProfile              = useStore(s => s.loadProfile);
  const loadBatteryPct           = useStore(s => s.loadBatteryPct);
  const loadThemePref            = useStore(s => s.loadThemePref);
  const loadDriverProfileFromStorage = useStore(s => s.loadDriverProfileFromStorage);

  // Saved places belong to the account: load them when someone signs in, send unsent ones once online.
  const userId = profile?.id ?? null;
  useEffect(() => { useSaved.getState().start(userId); }, [userId]);
  useEffect(() => { if (isConnected) useSaved.getState().refresh(); }, [isConnected]);

  const { access: locationAccess, ask: askLocation } = useLocation();
  useNearbyChargers();

  useEffect(() => {
    loadProfile();
    loadBatteryPct();
    loadThemePref();
    loadDriverProfileFromStorage();
  }, []);

  useEffect(() => {
    function parseParams(str: string): Record<string, string> {
      try {
        return Object.fromEntries(
          str.split('&').filter(Boolean).map(p => {
            const eqIdx = p.indexOf('=');
            if (eqIdx === -1) return null;
            return [decodeURIComponent(p.slice(0, eqIdx)), decodeURIComponent(p.slice(eqIdx + 1))];
          }).filter((entry): entry is [string, string] => entry !== null)
        );
      } catch (e) {
        if (e instanceof URIError) return {};
        throw e;
      }
    }

    async function handleUrl(url: string) {
      const isReset   = url.includes('reset-password');
      const isConfirm = url.includes('confirm-email');
      if (!isReset && !isConfirm) return;

      const qp = parseParams(url.split('?')[1]?.split('#')[0] ?? '');
      const hp = parseParams(url.split('#')[1] ?? '');

      // PKCE flow: code in query string
      if (qp.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(url);
        if (!error && isReset) setShowReset(true);
        return;
      }

      // Implicit flow: tokens in hash
      if (hp.access_token) {
        const { error } = await supabase.auth.setSession({
          access_token: hp.access_token,
          refresh_token: hp.refresh_token ?? '',
        });
        if (!error && hp.type === 'recovery') setShowReset(true);
      }
    }

    Linking.getInitialURL().then(url => { if (url) handleUrl(url); }).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  if (!profileLoaded) {
    return (
      <View style={s.splash}>
        <Image source={require('../../assets/plugout-logo.png')} style={s.splashIcon} />
        <ActivityIndicator color={C.accentFg} accessibilityLabel="Loading" />
      </View>
    );
  }

  if (showReset) return <ResetPasswordScreen onDone={() => setShowReset(false)} />;

  // Keep AuthScreen visible if profile was set by a race-condition auth event
  // while the sign-up questionnaire (step 2) is still in progress.
  if (!profile || onboardingActive) return <AuthScreen />;

  async function handleAcceptTerms() {
    if (!profile?.id) return;
    setTcAccepting(true);
    try {
      await acceptTerms(profile.id);
      setTermsAccepted(new Date().toISOString());
      setTcDeclineMsg('');
    } catch {
      setTcDeclineMsg('Could not save acceptance. Please check your connection and try again.');
    } finally {
      setTcAccepting(false);
    }
  }

  if (termsAcceptedAt === null) {
    if (readTerms) return (
      <Page key="full" onBack={() => setReadTerms(false)}>
        <TopBar onBack={() => setReadTerms(false)} />
        <Text style={[T.bodyMd, { color: C.textSub }]}>{TERMS_AND_CONDITIONS}</Text>
      </Page>
    );
    return (
      <Page key="terms" footer={<>
        {tcDeclineMsg ? <Note text={tcDeclineMsg} style={{ marginTop: 0 }} /> : null}
        <Btn label="Agree and continue" loading={tcAccepting} onPress={handleAcceptTerms} />
        <Btn label="Not now" kind="quiet" onPress={() => setTcDeclineMsg('You need to agree to the terms to use PlugOut.')} />
      </>}>
        <H1 style={{ marginTop: 40, marginBottom: 26 }}>Before you start</H1>
        <View style={{ gap: 24 }}>
          {TERMS_POINTS.map(p => (
            <View key={p.title} style={{ flexDirection: 'row', gap: 16 }}>
              <Icon name={p.icon} size={28} />
              <View style={{ flex: 1 }}>
                <H3>{p.title}</H3>
                <Sub>{p.body}</Sub>
              </View>
            </View>
          ))}
        </View>
        <TextLink label="Read the full terms" style={{ marginTop: 26, alignSelf: 'flex-start' }} onPress={() => setReadTerms(true)} />
      </Page>
    );
  }

  // Say why before the system asks. "Continue" always leads to the system's own question.
  if (locationAccess === 'ask') return (
    <Page key="location" footer={<Btn label="Continue" onPress={askLocation} />}>
      <Icon name="map-marker-radius" size={64} color={C.accentFg} style={{ marginTop: 90, marginBottom: 24 }} />
      <H1>See chargers near you</H1>
      <Sub lead style={{ marginTop: 8 }}>PlugOut uses your location to show how far each charger is and to guide you there.</Sub>
    </Page>
  );

  const mapActive = activeTab === 'Navigation';
  const hideTabs = driving && mapActive;

  return (
    <View style={s.root}>
      <View style={s.content}>
        {/* All screens stay mounted so state survives tab switches, and Mapbox never reloads its
            tiles. The map is hidden from VoiceOver while another tab covers it. */}
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents={mapActive ? 'box-none' : 'none'}
          accessibilityElementsHidden={!mapActive}
          importantForAccessibility={mapActive ? 'auto' : 'no-hide-descendants'}
        >
          <NavigationScreen switchTab={switchTab} activeTab={activeTab} onDrivingChange={setDriving} locationOff={locationAccess === 'denied'} />
        </View>
        <View style={{ flex: 1, display: activeTab === 'Community' ? 'flex' : 'none' }}>
          <ForumScreen />
        </View>
        <View style={{ flex: 1, display: activeTab === 'Profile' ? 'flex' : 'none' }}>
          <DashboardScreen switchTab={switchTab} />
        </View>
      </View>

      {isConnected === false && <OfflineBanner />}

      {!hideTabs && (
        <View style={[s.tabBar, { paddingBottom: Math.max(insets.bottom - 6, 10) }]} accessibilityRole="tablist">
          {TABS.map(tab => {
            const active = activeTab === tab.key;
            const color = active ? C.accentFg : C.textMuted;
            return (
              <TouchableOpacity key={tab.key} style={s.tabItem} onPress={() => switchTab(tab.key)} activeOpacity={0.7}
                accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: active }}>
                <Icon name={tab.icon} size={27} color={color} />
                <Text style={[T.caption, { color, fontFamily: active ? FontFamily.interSemiBold : FontFamily.interRegular }]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:       { flex: 1, backgroundColor: C.bg },
    content:    { flex: 1 },
    splash:     { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 28 },
    splashIcon: { width: 96, height: 96, borderRadius: 24 },
    tabBar:     { flexDirection: 'row', backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 9 },
    tabItem:    { flex: 1, alignItems: 'center', gap: 2, minHeight: 48 },
  });
}
