import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { MapScreen } from '../features/map/MapScreen';
import { TripPlannerScreen } from '../features/trip_planner/TripPlannerScreen';
import { VehicleScreen } from '../features/car_selector/VehicleScreen';
import { DashboardScreen } from '../features/profile/DashboardScreen';
import { AnalyticsScreen } from '../features/analytics/AnalyticsScreen';
import { TyreShopsScreen } from '../features/tyre_shops/TyreShopsScreen';
import { ForumScreen } from '../features/forum/ForumScreen';
import { AuthScreen } from '../features/auth/AuthScreen';
import { Sidebar } from './Sidebar';
import { SCREEN_REGISTRY, Screen } from './screens';
import { useStore } from '../core/store';

// Map each screen key to its component. Adding a new screen = add one line here + one entry in screens.ts
function renderScreen(screen: Screen, setActiveScreen: (s: Screen) => void) {
  switch (screen) {
    case 'Trip Planner': return <TripPlannerScreen />;
    case 'Vehicle':      return <VehicleScreen />;
    case 'Analytics':    return <AnalyticsScreen />;
    case 'Tyre Shops':   return <TyreShopsScreen onNavigateToMap={() => setActiveScreen('Map')} />;
    case 'Forum':        return <ForumScreen />;
    case 'Dashboard':    return <DashboardScreen />;
    default:             return null;
  }
}

export function AppNavigator() {
  const [activeScreen, setActiveScreen] = useState<Screen>('Map');
  const [sidebarOpen, setSidebarOpen]   = useState(false);

  const profile       = useStore((s) => s.profile);
  const profileLoaded = useStore((s) => s.profileLoaded);
  const loadProfile   = useStore((s) => s.loadProfile);

  useEffect(() => { loadProfile(); }, []);

  const isMap = activeScreen === 'Map';
  const meta  = SCREEN_REGISTRY.find((s) => s.key === activeScreen)!;

  // Splash — checking session
  if (!profileLoaded) {
    return (
      <View style={styles.splash}>
        <View style={styles.splashIcon}>
          <Feather name="zap" size={36} color="#3b82f6" />
        </View>
        <Text style={styles.splashTitle}>EV Navigator</Text>
        <ActivityIndicator color="#3b82f6" style={{ marginTop: 32 }} />
      </View>
    );
  }

  // Not logged in — show auth
  if (!profile) return <AuthScreen />;

  return (
    <View style={styles.container}>
      {!isMap ? (
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.headerInner}>
            <TouchableOpacity style={styles.menuBtn} onPress={() => setSidebarOpen(true)}>
              <Feather name="menu" size={20} color="#e8eaf0" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>{meta.title}</Text>
            <View style={styles.headerRight} />
          </View>
          <View style={styles.screenContainer}>
            {renderScreen(activeScreen, setActiveScreen)}
          </View>
        </SafeAreaView>
      ) : (
        <View style={styles.screenContainer}>
          <MapScreen />
        </View>
      )}

      {isMap && (
        <TouchableOpacity style={styles.mapMenuBtn} onPress={() => setSidebarOpen(true)}>
          <Feather name="menu" size={20} color="#e8eaf0" />
        </TouchableOpacity>
      )}

      <Sidebar
        visible={sidebarOpen}
        activeScreen={activeScreen}
        onNavigate={(screen) => { setActiveScreen(screen); setSidebarOpen(false); }}
        onClose={() => setSidebarOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: '#0f1117' },
  safeArea:       { flex: 1, backgroundColor: '#0f1117' },
  screenContainer:{ flex: 1 },

  splash:      { flex: 1, backgroundColor: '#0a0c14', alignItems: 'center', justifyContent: 'center', gap: 12 },
  splashIcon:  { width: 80, height: 80, borderRadius: 24, backgroundColor: '#3b82f618', borderWidth: 1, borderColor: '#3b82f640', alignItems: 'center', justifyContent: 'center' },
  splashTitle: { fontSize: 28, fontWeight: '800', color: '#e8eaf0' },

  headerInner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0f1117f8',
    borderBottomWidth: 1, borderBottomColor: '#1a1d2e',
    paddingHorizontal: 16, paddingVertical: 12, gap: 12,
  },
  menuBtn: {
    width: 38, height: 38, borderRadius: 11,
    backgroundColor: '#1a1d2e',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { flex: 1, color: '#e8eaf0', fontSize: 17, fontWeight: '700' },
  headerRight: { width: 38 },

  mapMenuBtn: {
    position: 'absolute', top: 56, left: 16,
    width: 42, height: 42, borderRadius: 13,
    backgroundColor: '#1a1d2ef8',
    borderWidth: 1, borderColor: '#3b82f640',
    alignItems: 'center', justifyContent: 'center',
    zIndex: 20,
  },
});
