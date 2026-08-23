import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Alert, Linking,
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
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import { Avatar, EmptyState, Skeleton } from '../../components/ui';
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
          <Text style={{ fontSize: 18, fontFamily: FontFamily.poppinsBold, color: brandColor, letterSpacing: 2 }}>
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

  const profile           = useStore(st => st.profile);
  const vehicle           = useStore(st => st.vehicle);
  const batteryPct        = useStore(st => st.batteryPct);
  const vehicleBatteries  = useStore(st => st.vehicleBatteries);
  const driverProfile     = useStore(st => st.driverProfile);
  const nearbyChargers       = useStore(st => st.nearbyChargers);
  const userLocation         = useStore(st => st.userLocation);
  const setPendingNavTarget  = useStore(st => st.setPendingNavTarget);
  const setPendingNavFocus   = useStore(st => st.setPendingNavFocus);
  const setPendingNavCharger = useStore(st => st.setPendingNavCharger);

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

  function handleFindCharger() {
    if (nearbyChargers.length > 0 && userLocation) {
      const sorted = [...nearbyChargers].sort((a, b) =>
        haversineKm(userLocation, a.coordinates) - haversineKm(userLocation, b.coordinates)
      );
      setPendingNavTarget({ label: sorted[0].name, coordinates: sorted[0].coordinates });
    }
    onNavigate('Navigation');
  }

  function handlePlanRoute() {
    setPendingNavFocus(true);
    onNavigate('Navigation');
  }

  const QUICK: { label: string; icon: string; color: string; onPress: () => void }[] = [
    { label: 'Find Charger', icon: 'lightning-bolt',    color: C.accent,  onPress: handleFindCharger },
    { label: 'Plan Route',   icon: 'navigation-variant',color: C.blue,    onPress: handlePlanRoute },
    { label: 'Emergency',    icon: 'alert-circle',      color: C.red,     onPress: () => Alert.alert('Emergency', 'Police: 999\nFire / Ambulance: 994\nPLUS Hotline: 1-800-88-0000', [{ text: 'Call 999', onPress: () => Linking.openURL('tel:999') }, { text: 'Close', style: 'cancel' }]) },
    { label: 'Book Service', icon: 'tools',             color: C.yellow,  onPress: () => onNavigate('Service') },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.greeting}>{getGreeting()},</Text>
            <Text style={s.name}>{firstName}</Text>
          </View>
          <TouchableOpacity style={s.bell}>
            <MaterialCommunityIcons name="bell-outline" size={20} color={C.text} />
          </TouchableOpacity>
        </View>

        {/* Vehicle Card */}
        {vehicle ? (
          <View style={s.vehicleCard}>
            <View style={s.vehicleHero}>
              <CarImage make={vehicle.make} model={vehicle.model} style={StyleSheet.absoluteFill} />
              <View style={s.heroOverlay}>
                <Text style={s.vehicleName} numberOfLines={1}>
                  {vehicle.color ? `${vehicle.color} ` : ''}{vehicle.make} {vehicle.model}
                </Text>
                <Text style={s.vehicleYear}>{vehicle.year}</Text>
              </View>
            </View>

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
                <Text style={s.rangeLabel}>{isSmartRange ? 'Smart range' : 'Est. range'}</Text>
                <Text style={s.rangeKm}>{estRangeKm} km</Text>
              </View>
            </View>

            <View style={s.vehicleFooter}>
              {[
                { label: 'Last charged',  icon: 'lightning-bolt' as const, color: C.accent,    val: vehicle.lastChargedAt  ? new Date(vehicle.lastChargedAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' }) : '—' },
                { label: 'Last serviced', icon: 'wrench'         as const, color: C.textMuted, val: vehicle.lastServicedAt ? new Date(vehicle.lastServicedAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' }) : '—' },
                { label: 'Next service',  icon: 'calendar-check' as const, color: C.textMuted, val: vehicle.nextServiceKm  ? `${vehicle.nextServiceKm.toLocaleString()} km` : '—' },
              ].map(item => (
                <View key={item.label} style={s.vehicleStat}>
                  <View style={s.statLabelRow}>
                    <MaterialCommunityIcons name={item.icon} size={10} color={item.color} />
                    <Text style={s.statLabel}>{item.label}</Text>
                  </View>
                  <Text style={s.statVal}>{item.val}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicle} onPress={() => onNavigate('Profile')}>
            <MaterialCommunityIcons name="car-electric" size={20} color={C.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={s.noVehicleTitle}>Set up your vehicle</Text>
              <Text style={s.noVehicleSub}>Tap to add your EV details</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
          </TouchableOpacity>
        )}

        {/* Quick Actions */}
        <View style={s.quickRow}>
          {QUICK.map(a => (
            <TouchableOpacity key={a.label} style={s.quickItem} onPress={a.onPress} activeOpacity={0.75}>
              <View style={[s.quickIcon, { backgroundColor: a.color + '1A', borderColor: a.color + '40' }]}>
                <MaterialCommunityIcons name={a.icon as any} size={22} color={a.color} />
              </View>
              <Text style={s.quickLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Nearby Chargers */}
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
              <View style={[s.chargerIconWrap, { backgroundColor: C.surface }]}>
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
              const availCount = c.connectors.filter(cn => cn.status === 'available').reduce((acc, cn) => acc + cn.count, 0);
              const totalCount = c.connectors.reduce((acc, cn) => acc + cn.count, 0);
              const topConn    = c.connectors[0];
              const typeLabel  = topConn ? `${topConn.type} · ${topConn.powerKw} kW` : c.network ?? 'Charger';
              const distKm     = userLocation ? haversineKm(userLocation, c.coordinates) : null;
              const distLabel  = distKm != null ? (distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`) : null;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[s.chargerRow, i > 0 && { marginTop: S.sm }]}
                  onPress={() => {
                    setPendingNavTarget({ label: c.name, coordinates: c.coordinates });
                    setPendingNavCharger(c);
                    onNavigate('Navigation');
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[s.chargerIconWrap, { backgroundColor: C.accent + '1A' }]}>
                    <MaterialCommunityIcons name="lightning-bolt" size={16} color={C.accent} />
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
                  <MaterialCommunityIcons name="navigation-variant-outline" size={16} color={C.textMuted} />
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* EV News */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={s.sectionTitle}>EV News</Text>
            <TouchableOpacity style={s.viewAllRow} onPress={() => Linking.openURL('https://news.google.com/search?q=EV+Malaysia+electric+car').catch(() => {})}>
              <Text style={s.viewAll}>View All</Text>
              <MaterialCommunityIcons name="chevron-right" size={13} color={C.accent} />
            </TouchableOpacity>
          </View>

          {newsLoading ? (
            <View style={{ gap: S.sm }}>
              {[0, 1].map(i => (
                <View key={i} style={[s.newsCard, { gap: S.md }]}>
                  <Skeleton width={72} height={72} radius={R.md} />
                  <View style={{ flex: 1, gap: S.sm, justifyContent: 'center' }}>
                    <Skeleton width="90%" height={14} />
                    <Skeleton width="60%" height={14} />
                    <Skeleton width="40%" height={11} />
                  </View>
                </View>
              ))}
            </View>
          ) : news.length === 0 ? (
            <View style={s.newsEmpty}>
              <MaterialCommunityIcons name="wifi-off" size={20} color={C.textMuted} />
              <Text style={s.newsEmptyTxt}>No news — add a GNews API key to enable</Text>
            </View>
          ) : (
            news.map((item, i) => (
              <TouchableOpacity
                key={i}
                style={[s.newsCard, i > 0 && { marginTop: S.sm }]}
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

        {/* Community Feed */}
        <View style={{ marginBottom: S.md }}>
          <View style={s.sectionRow}>
            <Text style={s.sectionTitle}>Community Feed</Text>
            <TouchableOpacity onPress={() => onNavigate('Community')} style={s.viewAllRow}>
              <Text style={s.viewAll}>View All</Text>
              <MaterialCommunityIcons name="chevron-right" size={13} color={C.accent} />
            </TouchableOpacity>
          </View>

          {threads.length === 0 ? (
            <EmptyState
              icon="forum-outline"
              title="No posts yet"
              subtitle="Be the first to start a conversation"
              action={() => onNavigate('Community')}
              actionLabel="Open Community"
            />
          ) : (
            threads.map((t, i) => (
              <TouchableOpacity
                key={t.id}
                style={[s.feedCard, i > 0 && { marginTop: S.sm }]}
                activeOpacity={0.8}
                onPress={() => onNavigate('Community')}
              >
                <Avatar name={t.authorName} size={38} />
                <View style={{ flex: 1 }}>
                  <View style={s.feedTop}>
                    <Text style={s.feedAuthor}>{t.authorName}</Text>
                    <Text style={s.feedTime}>{timeAgo(t.createdAt)}</Text>
                  </View>
                  <Text style={s.feedContent} numberOfLines={2}>{t.content}</Text>
                  <View style={s.feedMeta}>
                    <MaterialCommunityIcons name="forum-outline" size={12} color={C.textMuted} />
                    <Text style={s.feedMetaTxt}>{t.replyCount}</Text>
                    <MaterialCommunityIcons name="arrow-up" size={12} color={C.textMuted} style={{ marginLeft: S.md }} />
                    <Text style={s.feedMetaTxt}>{t.upvotes}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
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
    content: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S['4xl'] },

    header:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: S.xl },
    greeting: { ...T.bodyMd, color: C.textSub },
    name:     { ...T.displaySm, color: C.text },
    bell:     { width: 40, height: 40, borderRadius: R.xl, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },

    vehicleCard:  { backgroundColor: C.card, borderRadius: R.xl, marginBottom: S.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    vehicleHero:  { height: 140, position: 'relative', overflow: 'hidden', backgroundColor: C.surface },
    heroOverlay:  { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', padding: S.md, paddingTop: S['3xl'], backgroundColor: 'rgba(10,10,10,0.5)' },
    vehicleName:  { ...T.titleSm, color: '#FFFFFF' },
    vehicleYear:  { ...T.caption, color: 'rgba(255,255,255,0.72)' },

    vehicleBody:  { padding: S.md },
    battRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: S.sm },
    battLbl:      { ...T.caption, color: C.textMuted },
    batteryBig:   { ...T.displayMd, color: C.text },
    bar:          { height: 8, borderRadius: R.sm, backgroundColor: C.border, overflow: 'hidden', marginBottom: S.md },
    barFill:      { height: '100%', borderRadius: R.sm },
    rangeRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rangeLabel:   { ...T.caption, color: C.textMuted },
    rangeKm:      { ...T.titleLg, color: C.text },

    vehicleFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: S.md, paddingHorizontal: S.md },
    vehicleStat:   { flex: 1 },
    statLabelRow:  { flexDirection: 'row', alignItems: 'center', gap: S.xs, marginBottom: S.xs },
    statLabel:     { ...T.caption, color: C.textMuted },
    statVal:       { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text },

    noVehicle:      { backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.lg, borderWidth: 1, borderColor: C.border },
    noVehicleTitle: { ...T.titleSm, color: C.textSub },
    noVehicleSub:   { ...T.caption, color: C.textMuted },

    quickRow:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: S.lg },
    quickItem: { alignItems: 'center', flex: 1 },
    quickIcon: { width: 56, height: 56, borderRadius: R.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: S.sm },
    quickLabel:{ ...T.caption, color: C.textSub, textAlign: 'center' },

    section:     { marginBottom: S.lg },
    sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: S.md },
    sectionTitle:{ ...T.titleSm, color: C.text },
    viewAllRow:  { flexDirection: 'row', alignItems: 'center', gap: 2 },
    viewAll:     { ...T.label, color: C.accent },

    chargerRow:     { backgroundColor: C.card, borderRadius: R.lg, padding: S.md, flexDirection: 'row', alignItems: 'center', gap: S.md, borderWidth: 1, borderColor: C.border },
    chargerIconWrap:{ width: 38, height: 38, borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
    chargerName:    { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text, marginBottom: 2 },
    chargerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    chargerMeta:    { ...T.caption, color: C.textMuted },
    distPill:       { flexDirection: 'row', alignItems: 'center', gap: 2 },
    distTxt:        { ...T.caption, fontFamily: FontFamily.poppinsMedium },
    availPill:      { borderRadius: R.sm, paddingHorizontal: S.sm, paddingVertical: S.xs },
    availTxt:       { ...T.caption, fontFamily: FontFamily.poppinsMedium },

    newsCard:  { backgroundColor: C.card, borderRadius: R.lg, padding: S.md, flexDirection: 'row', borderWidth: 1, borderColor: C.border },
    newsThumb: { width: 72, height: 72, borderRadius: R.md, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    newsBody:  { flex: 1, justifyContent: 'center', marginLeft: S.md },
    newsTitle: { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text, marginBottom: S.xs },
    newsMeta:  { ...T.caption, color: C.textMuted },

    feedCard:      { backgroundColor: C.card, borderRadius: R.lg, padding: S.md, flexDirection: 'row', gap: S.md, borderWidth: 1, borderColor: C.border },
    feedTop:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: S.xs },
    feedAuthor:    { ...T.label, color: C.text },
    feedTime:      { ...T.caption, color: C.textMuted },
    feedContent:   { ...T.bodySm, color: C.textSub, marginBottom: S.sm },
    feedMeta:      { flexDirection: 'row', alignItems: 'center' },
    feedMetaTxt:   { ...T.caption, color: C.textMuted, marginLeft: S.xs },

    newsEmpty:    { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, borderWidth: 1, borderColor: C.border },
    newsEmptyTxt: { flex: 1, ...T.caption, color: C.textMuted },
  });
}
