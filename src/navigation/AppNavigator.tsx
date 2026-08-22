import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, PanResponder, Image } from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { HomeScreen } from '../features/home/HomeScreen';
import { NavigationScreen } from '../features/navigation/NavigationScreen';
import { ServiceScreen } from '../features/service/ServiceScreen';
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

export type AppTab = 'Home' | 'Navigation' | 'Service' | 'Community' | 'Profile';

const TABS: { key: AppTab; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; label: string }[] = [
  { key: 'Home',       icon: 'home',               label: 'Home'       },
  { key: 'Navigation', icon: 'navigation-variant', label: 'Navigate'   },
  { key: 'Service',    icon: 'tools',              label: 'Service'    },
  { key: 'Community',  icon: 'account-group',      label: 'Community'  },
  { key: 'Profile',    icon: 'account',            label: 'Profile'    },
];

export function AppNavigator() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const [activeTab,   setActiveTab]   = useState<AppTab>('Home');
  const [tabHistory,  setTabHistory]  = useState<AppTab[]>([]);
  const [showReset,   setShowReset]   = useState(false);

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

  const swipeStartX = useRef(0);
  const edgePan = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      swipeStartX.current = evt.nativeEvent.pageX;
      return evt.nativeEvent.pageX < 30 && canGoBack;
    },
    onMoveShouldSetPanResponder: (_, { dx, dy }) =>
      swipeStartX.current < 30 && dx > 10 && Math.abs(dx) > Math.abs(dy) && canGoBack,
    onPanResponderRelease: (_, { dx }) => {
      if (dx > 60) goBack();
    },
  });
  const { isConnected } = useNetworkStatus();

  const profile         = useStore(s => s.profile);
  const profileLoaded   = useStore(s => s.profileLoaded);
  const onboardingActive = useStore(s => s.onboardingActive);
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
      return Object.fromEntries(
        str.split('&').filter(Boolean).map(p => p.split('=').map(decodeURIComponent))
      );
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

    Linking.getInitialURL().then(url => { if (url) handleUrl(url); });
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
        <ActivityIndicator color={C.accent} style={{ marginTop: 32 }} />
      </View>
    );
  }

  if (showReset) return <ResetPasswordScreen onDone={() => setShowReset(false)} />;

  // Keep AuthScreen visible if profile was set by a race-condition auth event
  // while the sign-up questionnaire (step 2) is still in progress.
  if (!profile || onboardingActive) return <AuthScreen />;

  function renderTab() {
    switch (activeTab) {
      case 'Home':       return <HomeScreen onNavigate={navigateTo} />;
      case 'Navigation': return <NavigationScreen switchTab={switchTab} activeTab={activeTab} />;
      case 'Service':    return <ServiceScreen onNavigateToProfile={() => navigateTo('Profile')} switchTab={switchTab} />;
      case 'Community':  return (
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
          <ForumScreen />
        </SafeAreaView>
      );
      case 'Profile':    return <DashboardScreen />;
    }
  }

  return (
    <View style={s.root} {...edgePan.panHandlers}>
      <View style={s.content}>{renderTab()}</View>

      {canGoBack && (
        <TouchableOpacity
          style={[s.backBtn, { top: insets.top + 10 }]}
          onPress={goBack}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="arrow-left" size={16} color={C.text} />
          <Text style={s.backBtnText}>Back</Text>
        </TouchableOpacity>
      )}

      {isConnected === false && <OfflineBanner />}

      <View style={s.tabBar}>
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
                  size={20}
                  color={active ? C.accent : C.textMuted}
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
      paddingBottom: 24,
      paddingTop: S.sm,
    },
    backBtn: {
      position: 'absolute',
      left: S.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.xs,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: R.full,
      paddingHorizontal: S.md,
      paddingVertical: S.sm - 2,
      zIndex: 100,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 4,
      elevation: 4,
    },
    backBtnText: { ...T.label, color: C.text },

    tabItem:           { flex: 1, alignItems: 'center', gap: S.xs },
    tabIconWrap:       { width: 36, height: 36, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    tabIconWrapActive: { backgroundColor: C.accentDim },
    tabLabel:          { ...T.caption, color: C.textMuted },
    tabLabelActive:    { color: C.accent },
  });
}
