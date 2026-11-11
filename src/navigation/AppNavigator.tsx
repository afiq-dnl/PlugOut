import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, PanResponder, Image, Modal, ScrollView } from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NavigationScreen } from '../features/navigation/NavigationScreen';
import { ForumScreen } from '../features/forum/ForumScreen';
import { DashboardScreen } from '../features/profile/DashboardScreen';
import { AuthScreen } from '../features/auth/AuthScreen';
import { ResetPasswordScreen } from '../features/auth/ResetPasswordScreen';
import { supabase } from '../core/services/supabase';
import { useStore } from '../core/store';
import { useLocation } from '../core/hooks/useLocation';
import { useNearbyChargers } from '../core/hooks/useNearbyChargers';
import { useThemeColors } from '../core/hooks/useThemeColors';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../core/hooks/useNetworkStatus';
import { T, FontFamily } from '../theme/typography';
import { S, R } from '../theme/spacing';
import type { ColorSet } from '../theme/themes';
import { TERMS_AND_CONDITIONS } from '../core/constants/termsAndConditions';
import { acceptTerms } from '../core/services/authService';

export type AppTab = 'Navigation' | 'Community' | 'Profile';

const TABS: { key: AppTab; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; label: string }[] = [
  { key: 'Navigation', icon: 'navigation-variant', label: 'Navigate'   },
  { key: 'Community',  icon: 'account-group',      label: 'Community'  },
  { key: 'Profile',    icon: 'account',            label: 'Profile'    },
];

export function AppNavigator() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const [activeTab,      setActiveTab]   = useState<AppTab>('Navigation');
  const [tabHistory,     setTabHistory]  = useState<AppTab[]>([]);
  const [showReset,      setShowReset]   = useState(false);
  const [tcAccepting,    setTcAccepting] = useState(false);
  const [tcDeclineMsg,   setTcDeclineMsg] = useState('');

  const canGoBack = tabHistory.length > 0;

  function navigateTo(tab: AppTab) {
    setTabHistory(prev => [...prev, activeTab]);
    setActiveTab(tab);
  }

  function switchTab(tab: AppTab) {
    setTabHistory([]);
    setActiveTab(tab);
  }

  function goBack() {
    if (tabHistory.length === 0) return;
    const prev = tabHistory[tabHistory.length - 1];
    setTabHistory(h => h.slice(0, -1));
    setActiveTab(prev);
  }

  const tabHistoryRef = useRef(tabHistory);
  useEffect(() => { tabHistoryRef.current = tabHistory; }, [tabHistory]);

  const goBackRef = useRef<() => void>(() => {});
  useEffect(() => { goBackRef.current = goBack; }, [tabHistory]);

  const swipeStartX = useRef(0);
  const edgePanRef = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => {
        swipeStartX.current = evt.nativeEvent.pageX;
        return evt.nativeEvent.pageX < 30 && tabHistoryRef.current.length > 0;
      },
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        swipeStartX.current < 30 && dx > 10 && Math.abs(dx) > Math.abs(dy) && tabHistoryRef.current.length > 0,
      onPanResponderRelease: (_, { dx }) => {
        if (dx > 60) goBackRef.current();
      },
    })
  );
  const edgePan = edgePanRef.current;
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

  useLocation();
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
        <Image
          source={require('../../assets/plugout-logo.png')}
          style={s.splashIcon}
          resizeMode="cover"
        />
        <Text style={s.splashTitle}>PlugOut</Text>
        <ActivityIndicator color={C.accentFg} style={{ marginTop: 32 }} />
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
    return (
      <View style={s.root}>
        <View style={[s.tcRoot, { paddingTop: Math.max(insets.top + 16, 48), paddingBottom: Math.max(insets.bottom + 16, 40) }]}>
          <Text style={s.tcTitle}>Terms & Conditions</Text>
          <Text style={s.tcSub}>Please read and accept before using PlugOut</Text>
          <ScrollView style={s.tcScroll} contentContainerStyle={{ paddingBottom: 24 }}>
            <Text style={s.tcBody}>{TERMS_AND_CONDITIONS}</Text>
          </ScrollView>
          {tcDeclineMsg ? <Text style={s.tcDeclineMsg}>{tcDeclineMsg}</Text> : null}
          <TouchableOpacity style={[s.tcAcceptBtn, tcAccepting && { opacity: 0.6 }]} onPress={handleAcceptTerms} activeOpacity={0.85} disabled={tcAccepting}>
            {tcAccepting
              ? <ActivityIndicator color={C.onAccent} size="small" />
              : <Text style={s.tcAcceptTxt}>I Accept</Text>
            }
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTcDeclineMsg('You must accept the Terms & Conditions to use PlugOut.')} style={s.tcDeclineBtn} activeOpacity={0.7}>
            <Text style={s.tcDeclineTxt}>Decline</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={s.root} {...edgePan.panHandlers}>
      <View style={s.content}>
        {/* All screens stay mounted so state survives tab switches */}
        {/* Keep NavigationScreen always rendered so Mapbox never reinitializes tiles */}
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents={activeTab === 'Navigation' ? 'box-none' : 'none'}
        >
          <NavigationScreen switchTab={switchTab} activeTab={activeTab} />
        </View>
        <View style={{ flex: 1, display: activeTab === 'Community' ? 'flex' : 'none' }}>
          <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
            <ForumScreen />
          </SafeAreaView>
        </View>
        <View style={{ flex: 1, display: activeTab === 'Profile' ? 'flex' : 'none' }}>
          <DashboardScreen switchTab={switchTab} />
        </View>
      </View>

      {isConnected === false && <OfflineBanner />}

      <View style={[s.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {canGoBack && (
          <TouchableOpacity
            style={s.tabBackBtn}
            onPress={goBack}
            activeOpacity={0.7}
          >
            <View style={s.tabBackIconWrap}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
            </View>
            <Text style={s.tabBackLabel}>Back</Text>
          </TouchableOpacity>
        )}
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={s.tabItem}
              onPress={() => switchTab(tab.key)}
              activeOpacity={0.7}
            >
              <View style={[s.tabIconWrap, active && s.tabIconWrapActive]}>
                <MaterialCommunityIcons
                  name={tab.icon}
                  size={22}
                  color={active ? C.accentFg : C.textMuted}
                />
              </View>
              <Text style={[s.tabLabel, active && s.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: C.bg },
    content: { flex: 1 },

    splash:      { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: S.md },
    splashIcon:  { width: 90, height: 90, borderRadius: R.xl, overflow: 'hidden' },
    splashTitle: { ...T.displayMd, color: C.text },

    tabBar: {
      flexDirection: 'row',
      backgroundColor: C.card,
      borderTopWidth: 1,
      borderTopColor: C.border,
      paddingTop: S.sm,
    },
    tabBackBtn:      { alignItems: 'center', gap: S.xs, paddingHorizontal: S.sm },
    tabBackIconWrap: { width: 36, height: 36, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    tabBackLabel:    { ...T.caption, color: C.textSub },

    tabItem:           { flex: 1, alignItems: 'center', gap: S.xs, paddingVertical: 4 },
    tabIconWrap:       { width: 40, height: 32, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    tabIconWrapActive: { backgroundColor: C.accent + '22' },
    tabLabel:          { ...T.caption, color: C.textMuted },
    tabLabelActive:    { color: C.accentFg, fontWeight: '700' },

    // T&C screen
    tcRoot:       { flex: 1, backgroundColor: C.bg, paddingHorizontal: S.lg },
    tcTitle:      { ...T.displaySm, color: C.text, marginBottom: S.xs },
    tcSub:        { ...T.bodyMd, color: C.textSub, marginBottom: S.md },
    tcScroll:     { flex: 1, backgroundColor: C.surface, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.md, marginBottom: S.md },
    tcBody:       { ...T.bodySm, color: C.textSub, lineHeight: 20 },
    tcDeclineMsg: { ...T.bodySm, color: C.red, textAlign: 'center', marginBottom: S.sm },
    tcAcceptBtn:  { backgroundColor: C.accent, borderRadius: R.lg, paddingVertical: S.md, alignItems: 'center', marginBottom: S.sm },
    tcAcceptTxt:  { ...T.labelLg, color: C.onAccent },
    tcDeclineBtn: { alignItems: 'center', paddingVertical: S.sm },
    tcDeclineTxt: { ...T.bodyMd, color: C.textMuted },
  });
}
