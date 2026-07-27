import React, { useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Animated, Dimensions, TouchableWithoutFeedback,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../core/store';
import { SCREEN_REGISTRY, Screen } from './screens';
import { CONFIG } from '../core/config';

export type { Screen };

const { width: SCREEN_W } = Dimensions.get('window');
const SIDEBAR_W = Math.min(SCREEN_W * CONFIG.UI.SIDEBAR_WIDTH_RATIO, CONFIG.UI.SIDEBAR_MAX_WIDTH);

interface Props {
  visible: boolean;
  activeScreen: Screen;
  onNavigate: (screen: Screen) => void;
  onClose: () => void;
}

export function Sidebar({ visible, activeScreen, onNavigate, onClose }: Props) {
  const translateX = useRef(new Animated.Value(-SIDEBAR_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = React.useState(visible);

  const profile    = useStore((s) => s.profile);
  const vehicle    = useStore((s) => s.vehicle);
  const batteryPct = useStore((s) => s.batteryPct);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0, useNativeDriver: true,
          tension: 65, friction: 12,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 1, duration: 250, useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: -SIDEBAR_W, useNativeDriver: true,
          tension: 80, friction: 14,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0, duration: 200, useNativeDriver: true,
        }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  if (!mounted) return null;

  const initials = profile?.name
    ? profile.name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
    : '?';

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Dimmed overlay — tap anywhere outside the sidebar to close */}
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        activeOpacity={1}
      >
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]} pointerEvents="none" />
      </TouchableOpacity>

      {/* Sidebar panel */}
      <Animated.View style={[styles.sidebar, { transform: [{ translateX }] }]}>

        {/* Header — user profile */}
        <View style={styles.profileSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName} numberOfLines={1}>
              {profile?.name ?? 'Guest'}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {profile?.email ?? ''}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <MaterialCommunityIcons name="close" size={16} color="#4b4f6a" />
          </TouchableOpacity>
        </View>

        {/* Vehicle badge */}
        {vehicle && (
          <View style={styles.vehicleBadge}>
            <MaterialCommunityIcons name="battery-charging" size={12} color="#3b82f6" />
            <Text style={styles.vehicleName} numberOfLines={1}>
              {vehicle.make} {vehicle.model}
            </Text>
            <View style={styles.batteryBar}>
              <View style={[styles.batteryFill, {
                width: `${batteryPct}%` as any,
                backgroundColor: batteryPct > 50 ? '#22c55e' : batteryPct > 20 ? '#f59e0b' : '#ef4444',
              }]} />
            </View>
            <Text style={styles.batteryPct}>{batteryPct}%</Text>
          </View>
        )}

        <View style={styles.divider} />

        {/* Nav items */}
        <View style={styles.navList}>
          {SCREEN_REGISTRY.map((item) => {
            const isActive = item.key === activeScreen;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.navItem, isActive && styles.navItemActive]}
                onPress={() => { onNavigate(item.key); onClose(); }}
                activeOpacity={0.7}
              >
                <View style={[styles.navIconWrap, isActive && styles.navIconWrapActive]}>
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={18}
                    color={isActive ? '#fff' : '#8b8fa8'}
                  />
                </View>
                <View style={styles.navTextWrap}>
                  <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                    {item.title}
                  </Text>
                  <Text style={styles.navDesc}>{item.description}</Text>
                </View>
                {isActive && (
                  <View style={styles.activeIndicator} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.divider} />

        {/* Sign out */}
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={() => { onClose(); useStore.getState().signOut(); }}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="logout" size={16} color="#ef4444" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>EV Navigator</Text>
          <Text style={styles.footerVersion}>v1.0.0</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000aa',
    zIndex: 50,
  },
  sidebar: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0,
    width: SIDEBAR_W,
    backgroundColor: '#0f1117',
    borderRightWidth: 1,
    borderRightColor: '#1a1d2e',
    paddingTop: 60,
    paddingBottom: 40,
    zIndex: 51,
  },

  // Profile
  profileSection: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingBottom: 20, gap: 12,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#1e2a4a', borderWidth: 2, borderColor: '#3b82f640',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: '#3b82f6', fontSize: 15, fontWeight: '700' },
  profileInfo: { flex: 1 },
  profileName: { color: '#e8eaf0', fontSize: 14, fontWeight: '700' },
  profileEmail: { color: '#4b4f6a', fontSize: 11, marginTop: 2 },
  closeBtn: {
    width: 30, height: 30, borderRadius: 10,
    backgroundColor: '#1a1d2e', alignItems: 'center', justifyContent: 'center',
  },

  // Vehicle badge
  vehicleBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginHorizontal: 20, marginBottom: 16,
    backgroundColor: '#1a1d2e', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: '#252840',
  },
  vehicleName: { flex: 1, color: '#8b8fa8', fontSize: 11, fontWeight: '600' },
  batteryBar: {
    width: 40, height: 4, backgroundColor: '#252840', borderRadius: 2, overflow: 'hidden',
  },
  batteryFill: { height: '100%', borderRadius: 2 },
  batteryPct: { color: '#e8eaf0', fontSize: 11, fontWeight: '700', minWidth: 28, textAlign: 'right' },

  divider: { height: 1, backgroundColor: '#1a1d2e', marginHorizontal: 20, marginVertical: 8 },

  // Nav items
  navList: { flex: 1, paddingHorizontal: 12, gap: 2 },
  navItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 12, paddingVertical: 12, borderRadius: 12,
  },
  navItemActive: { backgroundColor: '#1a1d2e' },
  navIconWrap: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: '#1a1d2e', alignItems: 'center', justifyContent: 'center',
  },
  navIconWrapActive: { backgroundColor: '#3b82f6' },
  navTextWrap: { flex: 1 },
  navLabel: { color: '#8b8fa8', fontSize: 14, fontWeight: '600' },
  navLabelActive: { color: '#e8eaf0' },
  navDesc: { color: '#3a3d52', fontSize: 11, marginTop: 1 },
  activeIndicator: {
    width: 4, height: 20, borderRadius: 2, backgroundColor: '#3b82f6',
  },

  signOutBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 12,
  },
  signOutText: { color: '#ef4444', fontSize: 14, fontWeight: '600' },

  // Footer
  footer: {
    paddingHorizontal: 20, paddingTop: 16,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  footerText: { color: '#252840', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  footerVersion: { color: '#252840', fontSize: 11 },
});
