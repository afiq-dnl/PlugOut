import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { calcSmartRange } from '../../core/services/drivingTelemetry';
import { getThreads } from '../../core/services/forumService';
import { ForumThread } from '../../core/types';
import { haversineKm } from '../../core/utils';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { getCarImageUrl, getBrandColor } from '../../core/utils/carImages';
import type { ColorSet } from '../../theme/themes';

export type AppTab = 'Home' | 'Navigation' | 'Service' | 'Community' | 'Profile';

interface Props { onNavigate: (tab: AppTab) => void }

interface NewsItem {
  title: string;
  source: { name: string };
  publishedAt: string;
  image: string | null;
  url: string;
}

function timeAgo(dateStr: string | number): string {
  const diff = Date.now() - (typeof dateStr === 'number' ? dateStr : new Date(dateStr).getTime());
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (h < 1) return 'Just now';
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function CarImage({ make, model, style }: { make: string; model: string; style: any }) {
  const [failed, setFailed] = useState(false);
  const brandColor = getBrandColor(make);
  const uri = getCarImageUrl(make, model);

  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: brandColor + '22' }]}>
      {!failed ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: brandColor, letterSpacing: 2 }}>
            {make.slice(0, 3).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}

export function HomeScreen({ onNavigate }: Props) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const profile           = useStore(s => s.profile);
  const vehicle           = useStore(s => s.vehicle);
  const batteryPct        = useStore(s => s.batteryPct);
  const vehicleBatteries  = useStore(s => s.vehicleBatteries);
  const driverProfile     = useStore(s => s.driverProfile);
  const nearbyChargers    = useStore(s => s.nearbyChargers);
  const userLocation      = useStore(s => s.userLocation);

  const effectiveBatteryPct = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct)
    : batteryPct;

  const [news,        setNews]        = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [threads,     setThreads]     = useState<ForumThread[]>([]);

  const firstName = profile?.name?.split(' ')[0] ?? 'there';

  useEffect(() => {
    const key = process.env.EXPO_PUBLIC_GNEWS_API_KEY;
    if (!key) return;
    setNewsLoading(true);
    fetch(`https://gnews.io/api/v4/search?q=electric+vehicle+malaysia+EV&lang=en&max=5&apikey=${key}`)
      .then(r => r.json())
      .then(j => { if (j.articles?.length) setNews(j.articles.slice(0, 2)); })
      .catch(() => {})
      .finally(() => setNewsLoading(false));
  }, []);

  useEffect(() => {
    getThreads().then(all => {
      const sorted = [...all].sort((a, b) => (b.upvotes + b.replyCount) - (a.upvotes + a.replyCount));
      setThreads(sorted.slice(0, 2));
    }).catch(() => {});
  }, []);

  const estRangeKm = vehicle
    ? driverProfile.tripsRecorded > 0
      ? calcSmartRange(effectiveBatteryPct, vehicle.rangeKm, driverProfile)
      : Math.round(vehicle.rangeKm * effectiveBatteryPct / 100)
    : 0;
  const isSmartRange = vehicle !== null && driverProfile.tripsRecorded > 0;

  const QUICK: { label: string; icon: string; color: string; onPress: () => void }[] = [
    { label: 'Find Charger', icon: 'lightning-bolt',          color: C.accent,   onPress: () => onNavigate('Navigation') },
    { label: 'Plan Route',   icon: 'navigation-variant',   color: C.blue,    onPress: () => onNavigate('Navigation') },
    { label: 'Emergency',    icon: 'alert-circle', color: C.red,     onPress: () => Alert.alert('Emergency Contacts', 'Police: 999\nFire / Ambulance: 994\nPLUS Hotline: 1-800-88-0000', [{ text: 'Call 999', onPress: () => Linking.openURL('tel:999') }, { text: 'Close', style: 'cancel' }]) },
    { label: 'Book Service', icon: 'tools',         color: C.yellow,  onPress: () => onNavigate('Service') },
  ];

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={s.header}>
          <View>
            <Text style={s.greeting}>{getGreeting()},</Text>
            <Text style={s.name}>{firstName}</Text>
          </View>
          <TouchableOpacity style={s.bell}>
            <MaterialCommunityIcons name="bell" size={20} color={C.text} />
          </TouchableOpacity>
        </View>

        {/* ── Vehicle Card ── */}
        {vehicle ? (
          <View style={s.vehicleCard}>
            {/* Hero: full-width car image with name overlaid at bottom */}
            <View style={s.vehicleHero}>
              <CarImage make={vehicle.make} model={vehicle.model} style={StyleSheet.absoluteFill} />
              <View style={s.heroOverlay}>
                <Text style={s.vehicleName} numberOfLines={1}>
                  {vehicle.color ? `${vehicle.color} ` : ''}{vehicle.make} {vehicle.model}
                </Text>
                <Text style={s.vehicleYear}>{vehicle.year}</Text>
              </View>
            </View>

            {/* Battery + Range */}
            <View style={s.vehicleBody}>
              <View style={s.battRow}>
                <Text style={s.battLbl}>Battery</Text>
                <Text style={s.batteryBig}>{effectiveBatteryPct}%</Text>
              </View>
              <View style={s.bar}>
                <View style={[s.barFill, {
                  width: `${effectiveBatteryPct}%` as any,
                  backgroundColor: effectiveBatteryPct > 20 ? C.accent : C.red,
                }]} />
              </View>
              <View style={s.rangeRow}>
                <Text style={s.rangeLabel}>{isSmartRange ? 'Smart range' : 'Estimated range'}</Text>
                <Text style={s.rangeKm}>{estRangeKm} km</Text>
              </View>
            </View>

            {/* Stats footer with icons */}
            <View style={s.vehicleFooter}>
              {[
                { label: 'Last charged',  icon: 'lightning-bolt' as const, color: C.accent,     val: vehicle.lastChargedAt  ? new Date(vehicle.lastChargedAt).toLocaleString('en-MY',  { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—' },
                { label: 'Last serviced', icon: 'wrench'         as const, color: C.textMuted, val: vehicle.lastServicedAt ? new Date(vehicle.lastServicedAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : '—' },
                { label: 'Next service',  icon: 'calendar'       as const, color: C.textMuted, val: vehicle.nextServiceKm  ? `${vehicle.nextServiceKm.toLocaleString()}km` : '—' },
              ].map((item) => (
                <View key={item.label} style={s.vehicleStat}>
                  <View style={s.statLabelRow}>
                    <MaterialCommunityIcons name={item.icon} size={11} color={item.color} />
                    <Text style={s.statLabel}>{item.label}</Text>
                  </View>
                  <Text style={s.statVal}>{item.val}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicle} onPress={() => onNavigate('Profile')}>
            <MaterialCommunityIcons name="battery" size={18} color={C.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={s.noVehicleTitle}>Set up your vehicle</Text>
              <Text style={s.noVehicleSub}>Tap to add your EV details</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
          </TouchableOpacity>
        )}

        {/* ── Quick Actions ── */}
        <View style={s.quickRow}>
          {QUICK.map(a => (
            <TouchableOpacity key={a.label} style={s.quickItem} onPress={a.onPress} activeOpacity={0.75}>
              <View style={[s.quickIcon, { backgroundColor: a.color + '22', borderColor: a.color + '44' }]}>
                <MaterialCommunityIcons name={a.icon as any} size={22} color={a.color} />
              </View>
              <Text style={s.quickLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Nearby Chargers ── */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={s.sectionTitle}>Nearby Chargers</Text>
            <TouchableOpacity onPress={() => onNavigate('Navigation')} style={s.viewAllRow}>
              <Text style={s.viewAll}>View Map</Text>
              <MaterialCommunityIcons name="chevron-right" size={13} color={C.accent} />
            </TouchableOpacity>
          </View>
          {nearbyChargers.length === 0 ? (
            <TouchableOpacity style={s.chargerRow} onPress={() => onNavigate('Navigation')} activeOpacity={0.8}>
              <View style={[s.chargerIconWrap, { backgroundColor: C.textMuted + '22' }]}>
                <MaterialCommunityIcons name="flash-off" size={16} color={C.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.chargerName}>Finding chargers near you…</Text>
                <Text style={s.chargerMeta}>Tap to open the map</Text>
              </View>
            </TouchableOpacity>
          ) : (
            ([...nearbyChargers]
              .sort((a, b) => {
                if (!userLocation) return 0;
                return haversineKm(userLocation, a.coordinates) - haversineKm(userLocation, b.coordinates);
              })
              .slice(0, 3)
            ).map((c, i) => {
              const availCount = c.connectors.filter(cn => cn.status === 'available').reduce((s, cn) => s + cn.count, 0);
              const totalCount = c.connectors.reduce((s, cn) => s + cn.count, 0);
              const topConn    = c.connectors[0];
              const typeLabel  = topConn ? `${topConn.type} · ${topConn.powerKw} kW` : c.network ?? 'Charger';
              const distKm     = userLocation ? haversineKm(userLocation, c.coordinates) : null;
              const distLabel  = distKm != null ? (distKm < 1 ? `${Math.round(distKm * 1000)} m away` : `${distKm.toFixed(1)} km away`) : null;
              const avail  = availCount > 0;
              const color  = avail ? C.accent : c.status === 'offline' ? C.textMuted : C.red;
              const status = avail ? `${availCount}/${totalCount} free` : c.status === 'offline' ? 'Offline' : 'Full';
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[s.chargerRow, i > 0 && { marginTop: 8 }]}
                  onPress={() => onNavigate('Navigation')}
                  activeOpacity={0.8}
                >
                  <View style={[s.chargerIconWrap, { backgroundColor: color + '22' }]}>
                    <MaterialCommunityIcons name="lightning-bolt" size={16} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.chargerName} numberOfLines={1}>{c.name}</Text>
                    <View style={s.chargerMetaRow}>
                      <Text style={s.chargerMeta}>{typeLabel}</Text>
                      {distLabel && (
                        <View style={s.distPill}>
                          <MaterialCommunityIcons name="map-marker" size={10} color={C.accent} />
                          <Text style={[s.distTxt, { color: C.accent }]}>{distLabel}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={[s.availPill, { backgroundColor: color + '22' }]}>
                    <Text style={[s.availTxt, { color }]}>{status}</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* ── EV News ── */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={s.sectionTitle}>EV News</Text>
            <TouchableOpacity style={s.viewAllRow} onPress={() => Linking.openURL('https://news.google.com/search?q=EV+Malaysia+electric+car').catch(() => {})}>
              <Text style={s.viewAll}>View All</Text>
              <MaterialCommunityIcons name="chevron-right" size={13} color={C.accent} />
            </TouchableOpacity>
          </View>
          {newsLoading ? (
            <ActivityIndicator color={C.accent} style={{ paddingVertical: 24 }} />
          ) : news.length === 0 ? (
            <View style={s.newsEmpty}>
              <MaterialCommunityIcons name="wifi-off" size={20} color={C.textMuted} />
              <Text style={s.newsEmptyTxt}>No news available — add a GNews API key to enable</Text>
            </View>
          ) : (
            news.map((item, i) => (
              <TouchableOpacity
                key={i}
                style={[s.newsCard, i > 0 && { marginTop: 8 }]}
                activeOpacity={0.8}
                onPress={() => item.url ? Linking.openURL(item.url).catch(() => {}) : undefined}
              >
                <View style={s.newsThumb}>
                  {item.image
                    ? <Image source={{ uri: item.image }} style={StyleSheet.absoluteFill} />
                    : <MaterialCommunityIcons name="file-document" size={20} color={C.textMuted} />
                  }
                </View>
                <View style={s.newsBody}>
                  <Text style={s.newsTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={s.newsMeta}>{item.source.name} · {timeAgo(item.publishedAt)}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* ── Community Feed ── */}
        <View style={[s.section, { marginBottom: 12 }]}>
          <View style={s.sectionRow}>
            <Text style={s.sectionTitle}>Community Feed</Text>
            <TouchableOpacity onPress={() => onNavigate('Community')} style={s.viewAllRow}>
              <Text style={s.viewAll}>View All</Text>
              <MaterialCommunityIcons name="chevron-right" size={13} color={C.accent} />
            </TouchableOpacity>
          </View>
          {threads.map((t, i) => (
            <TouchableOpacity key={t.id} style={[s.feedCard, i > 0 && { marginTop: 8 }]} activeOpacity={0.8} onPress={() => onNavigate('Community')}>
              <View style={s.feedAvatar}>
                <Text style={s.feedAvatarTxt}>{t.authorName[0]?.toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.feedTop}>
                  <Text style={s.feedAuthor}>{t.authorName}</Text>
                  <Text style={s.feedTime}>{timeAgo(t.createdAt)}</Text>
                </View>
                <Text style={s.feedContent} numberOfLines={2}>{t.content}</Text>
                <View style={s.feedMeta}>
                  <MaterialCommunityIcons name="forum" size={12} color={C.textMuted} />
                  <Text style={s.feedMetaTxt}>{t.replyCount}</Text>
                  <MaterialCommunityIcons name="arrow-up" size={12} color={C.textMuted} style={{ marginLeft: 10 }} />
                  <Text style={s.feedMetaTxt}>{t.upvotes}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
          {threads.length === 0 && (
            <View style={s.emptyFeed}>
              <Text style={s.emptyFeedTxt}>No posts yet — be the first!</Text>
            </View>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:    { flex: 1, backgroundColor: C.bg },
    scroll:  { flex: 1 },
    content: { padding: 16, paddingBottom: 32 },

    header:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
    greeting: { fontSize: 14, color: C.textSub },
    name:     { fontSize: 22, fontWeight: '800', color: C.text },
    bell:     { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', marginTop: 4 },

    vehicleCard:  { backgroundColor: C.card, borderRadius: 18, marginBottom: 16, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },

    vehicleHero:  { height: 140, position: 'relative', overflow: 'hidden', backgroundColor: C.surface },
    heroOverlay:  { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', padding: 12, paddingTop: 28, backgroundColor: 'rgba(13,19,39,0.44)' },
    vehicleName:  { fontSize: 15, fontWeight: '800', color: '#FFFFFF', lineHeight: 21 },
    vehicleYear:  { fontSize: 12, color: 'rgba(255,255,255,0.72)', marginTop: 1 },

    vehicleBody:  { padding: 14 },
    battRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 7 },
    battLbl:      { fontSize: 12, color: C.textMuted, fontWeight: '500' },
    batteryBig:   { fontSize: 28, fontWeight: '800', color: C.text },
    bar:          { height: 8, borderRadius: 4, backgroundColor: C.border, overflow: 'hidden', marginBottom: 14 },
    barFill:      { height: '100%', borderRadius: 4 },
    rangeRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rangeLabel:   { fontSize: 12, color: C.textMuted, fontWeight: '500' },
    rangeKm:      { fontSize: 22, fontWeight: '800', color: C.text },

    vehicleFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: 12, paddingHorizontal: 14 },
    vehicleStat:   { flex: 1 },
    statLabelRow:  { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
    statLabel:     { fontSize: 10, fontWeight: '600', color: C.textMuted },
    statVal:       { fontSize: 12, fontWeight: '600', color: C.text },

    noVehicle:      { backgroundColor: C.card, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16, borderWidth: 1, borderColor: C.border },
    noVehicleTitle: { fontSize: 14, fontWeight: '700', color: C.textSub },
    noVehicleSub:   { fontSize: 12, color: C.textMuted },

    quickRow:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
    quickItem: { alignItems: 'center', flex: 1 },
    quickIcon: { width: 56, height: 56, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    quickLabel:{ fontSize: 10, fontWeight: '600', color: C.textSub, textAlign: 'center' },

    section:     { marginBottom: 16 },
    sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    sectionTitle:{ fontSize: 15, fontWeight: '700', color: C.text },
    viewAllRow:  { flexDirection: 'row', alignItems: 'center', gap: 2 },
    viewAll:     { fontSize: 13, color: C.accent, fontWeight: '600' },

    chargerRow:     { backgroundColor: C.card, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.border },
    chargerIconWrap:{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    chargerName:    { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 3 },
    chargerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    chargerMeta:    { fontSize: 11, color: C.textMuted },
    distPill:       { flexDirection: 'row', alignItems: 'center', gap: 2 },
    distTxt:        { fontSize: 11, fontWeight: '700' },
    availPill:      { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
    availTxt:       { fontSize: 11, fontWeight: '700' },

    newsCard:  { backgroundColor: C.card, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: C.border },
    newsThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    newsBody:  { flex: 1, justifyContent: 'center' },
    newsTitle: { fontSize: 13, fontWeight: '600', color: C.text, lineHeight: 18, marginBottom: 6 },
    newsMeta:  { fontSize: 11, color: C.textMuted },

    feedCard:      { backgroundColor: C.card, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 10, borderWidth: 1, borderColor: C.border },
    feedAvatar:    { width: 38, height: 38, borderRadius: 19, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    feedAvatarTxt: { fontSize: 15, fontWeight: '800', color: C.onAccent },
    feedTop:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    feedAuthor:    { fontSize: 13, fontWeight: '700', color: C.text },
    feedTime:      { fontSize: 11, color: C.textMuted },
    feedContent:   { fontSize: 12, color: C.textSub, lineHeight: 17, marginBottom: 6 },
    feedMeta:      { flexDirection: 'row', alignItems: 'center' },
    feedMetaTxt:   { fontSize: 11, color: C.textMuted, marginLeft: 4 },

    emptyFeed:    { backgroundColor: C.card, borderRadius: 14, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: C.border },
    emptyFeedTxt: { fontSize: 13, color: C.textMuted },

    newsEmpty:    { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border },
    newsEmptyTxt: { flex: 1, fontSize: 12, color: C.textMuted, lineHeight: 17 },
  });
}
