import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as Linking from 'expo-linking';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { HomeScreen } from '../features/home/HomeScreen';
import { NavigationScreen } from '../features/navigation/NavigationScreen';
import { ServiceScreen } from '../features/service/ServiceScreen';
import { CommunityScreen } from '../features/community/CommunityScreen';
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

  const [activeTab,   setActiveTab]   = useState<AppTab>('Home');
  const [showReset,   setShowReset]   = useState(false);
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
        <View style={s.splashIcon}>
          <MaterialCommunityIcons name="lightning-bolt" size={36} color={C.green} />
        </View>
        <Text style={s.splashTitle}>EV Navigator</Text>
        <ActivityIndicator color={C.green} style={{ marginTop: 32 }} />
      </View>
    );
  }

  if (showReset) return <ResetPasswordScreen onDone={() => setShowReset(false)} />;

  // Keep AuthScreen visible if profile was set by a race-condition auth event
  // while the sign-up questionnaire (step 2) is still in progress.
  if (!profile || onboardingActive) return <AuthScreen />;

  function renderTab() {
    switch (activeTab) {
      case 'Home':       return <HomeScreen onNavigate={setActiveTab} />;
      case 'Navigation': return <NavigationScreen />;
      case 'Service':    return <ServiceScreen onNavigateToProfile={() => setActiveTab('Profile')} />;
      case 'Community':  return <CommunityScreen />;
      case 'Profile':    return <DashboardScreen />;
    }
  }

  return (
    <View style={s.root}>
      <View style={s.content}>{renderTab()}</View>

      {isConnected === false && <OfflineBanner />}

      <View style={s.tabBar}>
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={s.tabItem}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              <View style={[s.tabIconWrap, active && s.tabIconWrapActive]}>
                <MaterialCommunityIcons
                  name={tab.icon}
                  size={20}
                  color={active ? C.green : C.textMuted}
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

    splash:      { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
    splashIcon:  { width: 80, height: 80, borderRadius: 24, backgroundColor: C.greenDim, borderWidth: 1, borderColor: C.greenMuted, alignItems: 'center', justifyContent: 'center' },
    splashTitle: { fontSize: 28, fontWeight: '800', color: C.text },

    tabBar: {
      flexDirection: 'row',
      backgroundColor: C.card,
      borderTopWidth: 1,
      borderTopColor: C.border,
      paddingBottom: 24,
      paddingTop: 8,
    },
    tabItem:    { flex: 1, alignItems: 'center', gap: 4 },
    tabIconWrap:{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    tabIconWrapActive: { backgroundColor: C.greenDim },
    tabLabel:   { fontSize: 10, fontWeight: '600', color: C.textMuted },
    tabLabelActive: { color: C.green },
  });
}
