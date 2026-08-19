import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Linking, Alert, ActivityIndicator, Animated,
  RefreshControl,
} from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNearbyTyreShops } from '../../core/hooks/useNearbyTyreShops';
import { useStore } from '../../core/store';
import { TyreShop } from '../../core/types';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

// ─── CTA helpers ─────────────────────────────────────────────────────────────

function callShop(phone: string) {
  const cleaned = phone.replace(/\s+/g, '').replace(/^00/, '+');
  Linking.openURL(`tel:${cleaned}`).catch(() =>
    Alert.alert('Cannot open phone', 'No phone app available on this device.')
  );
}

function whatsappQuote(phone: string, shopName: string) {
  const cleaned = phone.replace(/\D/g, '');
  const msg = encodeURIComponent(
    `Hi ${shopName}, I'd like to request a tyre quote for my electric vehicle. Could you advise on EV-rated options and pricing?`
  );
  Linking.openURL(`https://wa.me/${cleaned}?text=${msg}`).catch(() =>
    Alert.alert('WhatsApp not installed', 'Please install WhatsApp to send a quote request.')
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const C = useThemeColors();
  return (
    <TouchableOpacity
      style={[
        chip.wrap,
        { backgroundColor: C.surface, borderColor: C.border },
        active && { backgroundColor: C.accent, borderColor: C.accent },
      ]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <Text style={[chip.label, { color: C.textMuted }, active && { color: C.onAccent }]}>{label}</Text>
    </TouchableOpacity>
  );
}
const chip = StyleSheet.create({
  wrap:  { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },
  label: { fontSize: 12, fontWeight: '600' },
});

function ServiceTag({ label }: { label: string }) {
  const C = useThemeColors();
  const display: Record<string, string> = {
    tyre_replacement: 'Tyre Replacement',
    wheel_alignment:  'Wheel Alignment',
    wheel_balancing:  'Wheel Balancing',
    oil_change:       'Oil Change',
  };
  return (
    <View style={[tag.wrap, { backgroundColor: C.surface }]}>
      <Text style={[tag.text, { color: C.textMuted }]}>{display[label] ?? label}</Text>
    </View>
  );
}
const tag = StyleSheet.create({
  wrap: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  text: { fontSize: 9, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
});

const EV_ORANGE = '#f97316';

function EvBadge() {
  return (
    <View style={badge.wrap}>
      <MaterialCommunityIcons name="lightning-bolt" size={9} color={EV_ORANGE} />
      <Text style={badge.text}>EV Specialist</Text>
    </View>
  );
}
const badge = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#f9731618', borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 3,
    borderWidth: 1, borderColor: '#f9731630',
  },
  text: { fontSize: 9, color: EV_ORANGE, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
});

function ShopCard({ shop, onSelect, selected, onDirections }: {
  shop: TyreShop; onSelect: () => void; selected: boolean; onDirections: () => void;
}) {
  const C = useThemeColors();
  const hasPhone = !!shop.phone;

  return (
    <TouchableOpacity
      style={[
        sc.card,
        { backgroundColor: C.card, borderColor: C.border },
        selected && { borderColor: EV_ORANGE },
      ]}
      onPress={onSelect}
      activeOpacity={0.85}
    >
      <View style={sc.headerRow}>
        <View style={[
          sc.iconWrap,
          { backgroundColor: C.surface },
          shop.isEvSpecialist && sc.iconWrapEv,
        ]}>
          <MaterialCommunityIcons name="tools" size={16} color={shop.isEvSpecialist ? EV_ORANGE : C.textMuted} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[sc.name, { color: C.text }]} numberOfLines={1}>{shop.name}</Text>
          {shop.address ? (
            <Text style={[sc.address, { color: C.textMuted }]} numberOfLines={1}>{shop.address}</Text>
          ) : null}
        </View>
        {shop.distanceKm != null && (
          <Text style={[sc.distance, { color: C.textSub }]}>{shop.distanceKm < 1
            ? `${Math.round(shop.distanceKm * 1000)} m`
            : `${shop.distanceKm.toFixed(1)} km`}
          </Text>
        )}
      </View>

      <View style={sc.badgeRow}>
        {shop.isEvSpecialist && <EvBadge />}
        {shop.serviceTypes.map((t) => <ServiceTag key={t} label={t} />)}
        {shop.openingHours && (
          <View style={[tag.wrap, { backgroundColor: C.surface }]}>
            <Text style={[tag.text, { color: '#22c55e' }]}>{shop.openingHours.split(';')[0]}</Text>
          </View>
        )}
      </View>

      <View style={sc.ctaRow}>
        {hasPhone && (
          <TouchableOpacity
            style={[sc.ctaBtn, { backgroundColor: '#22c55e12', borderColor: '#22c55e25' }]}
            onPress={() => callShop(shop.phone!)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="phone" size={13} color="#22c55e" />
            <Text style={[sc.ctaBtnText, { color: '#22c55e' }]}>Call Now</Text>
          </TouchableOpacity>
        )}
        {hasPhone && (
          <TouchableOpacity
            style={[sc.ctaBtn, { backgroundColor: '#25D36612', borderColor: '#25D36625' }]}
            onPress={() => whatsappQuote(shop.phone!, shop.name)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="forum" size={13} color="#25D366" />
            <Text style={[sc.ctaBtnText, { color: '#25D366' }]}>Request Quote</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[sc.ctaBtn, { backgroundColor: '#3b82f612', borderColor: '#3b82f625' }]}
          onPress={onDirections}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="navigation-variant" size={13} color="#3b82f6" />
          <Text style={[sc.ctaBtnText, { color: '#3b82f6' }]}>Directions</Text>
        </TouchableOpacity>
        {!hasPhone && (
          <Text style={[sc.noPhone, { color: C.textMuted }]}>No contact info in map data</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}
const sc = StyleSheet.create({
  card:       { borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, gap: 10 },
  headerRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap:   { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  iconWrapEv: { backgroundColor: '#f9731618' },
  name:       { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  address:    { fontSize: 11 },
  distance:   { fontSize: 12, fontWeight: '700', minWidth: 44, textAlign: 'right' },
  badgeRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  ctaRow:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  ctaBtn:     { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, borderWidth: 1 },
  ctaBtnText: { fontSize: 12, fontWeight: '700' },
  noPhone:    { fontSize: 10, fontStyle: 'italic' },
});

// ─── Map marker ──────────────────────────────────────────────────────────────

function TyreMarker({ shop, selected, onPress, C }: { shop: TyreShop; selected: boolean; onPress: () => void; C: ColorSet }) {
  return (
    <Marker
      key={shop.id}
      coordinate={shop.coordinates}
      onPress={onPress}
      tracksViewChanges={false}
    >
      <TouchableOpacity onPress={onPress} activeOpacity={0.85}>
        <View style={[
          markerS.pin,
          { backgroundColor: C.card, borderColor: C.border },
          shop.isEvSpecialist && markerS.pinEv,
          selected && markerS.pinSelected,
        ]}>
          <MaterialCommunityIcons
            name="tools"
            size={12}
            color={selected ? '#fff' : shop.isEvSpecialist ? EV_ORANGE : C.textMuted}
          />
        </View>
        <View style={[markerS.tail, { borderTopColor: selected ? EV_ORANGE : shop.isEvSpecialist ? '#f9731660' : C.border }]} />
      </TouchableOpacity>
    </Marker>
  );
}
const markerS = StyleSheet.create({
  pin: {
    width: 34, height: 34, borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  pinEv:       { borderColor: '#f9731660' },
  pinSelected: { backgroundColor: EV_ORANGE, borderColor: EV_ORANGE },
  tail: {
    width: 0, height: 0,
    borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 6,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
    alignSelf: 'center',
  },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

interface TyreShopsScreenProps {
  onNavigateToMap?: (coords: { latitude: number; longitude: number }, label: string) => void;
}

export function TyreShopsScreen({ onNavigateToMap }: TyreShopsScreenProps) {
  const C = useThemeColors();
  const s = useMemo(() => makeStyles(C), [C]);

  const userLocation      = useStore((state) => state.userLocation);
  const setPendingNavTarget = useStore((state) => state.setPendingNavTarget);
  const { shops, allShops, loading, error, filter, setFilter, refresh } = useNearbyTyreShops();

  const handleDirections = useCallback((shop: TyreShop) => {
    setPendingNavTarget({ label: shop.name, coordinates: shop.coordinates });
    onNavigateToMap?.(shop.coordinates, shop.name);
  }, [setPendingNavTarget, onNavigateToMap]);

  const [selectedId, setSelectedId]   = useState<string | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const mapHeight = useRef(new Animated.Value(200)).current;
  const mapRef    = useRef<MapView>(null);

  const selectedShop = shops.find((sh) => sh.id === selectedId) ?? null;

  const defaultRegion = {
    latitude:       userLocation?.latitude  ?? 3.1390,
    longitude:      userLocation?.longitude ?? 101.6869,
    latitudeDelta:  0.08,
    longitudeDelta: 0.08,
  };

  const toggleMap = useCallback(() => {
    const toValue = mapExpanded ? 200 : 360;
    Animated.spring(mapHeight, { toValue, useNativeDriver: false, tension: 60, friction: 12 }).start();
    setMapExpanded((v) => !v);
  }, [mapExpanded, mapHeight]);

  const handleSelectShop = useCallback((shop: TyreShop) => {
    setSelectedId(shop.id);
    mapRef.current?.animateToRegion({
      latitude:       shop.coordinates.latitude,
      longitude:      shop.coordinates.longitude,
      latitudeDelta:  0.02,
      longitudeDelta: 0.02,
    }, 400);
  }, []);

  const evCount = allShops.filter((sh) => sh.isEvSpecialist).length;

  return (
    <View style={s.container}>

      {/* ── Map ─────────────────────────────────────────────────────────── */}
      <Animated.View style={[s.mapWrap, { height: mapHeight }]}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          provider={PROVIDER_DEFAULT}
          initialRegion={defaultRegion}
          showsUserLocation
          showsMyLocationButton={false}
        >
          {shops.map((shop) => (
            <TyreMarker
              key={shop.id}
              shop={shop}
              selected={shop.id === selectedId}
              onPress={() => handleSelectShop(shop)}
              C={C}
            />
          ))}
        </MapView>

        <TouchableOpacity style={s.expandBtn} onPress={toggleMap}>
          <MaterialCommunityIcons name={mapExpanded ? 'chevron-up' : 'chevron-down'} size={14} color={C.textSub} />
          <Text style={s.expandBtnText}>{mapExpanded ? 'Collapse map' : 'Expand map'}</Text>
        </TouchableOpacity>

        <View style={s.legend}>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: EV_ORANGE }]} />
            <Text style={s.legendText}>EV Specialist</Text>
          </View>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: C.textMuted }]} />
            <Text style={s.legendText}>Tyre Shop</Text>
          </View>
        </View>
      </Animated.View>

      {/* ── Filters + count ──────────────────────────────────────────────── */}
      <View style={s.filterRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterScroll}>
          <FilterChip label="All Shops"        active={filter === 'all'}          onPress={() => setFilter('all')} />
          <FilterChip label="⚡ EV Specialist" active={filter === 'ev_specialist'} onPress={() => setFilter('ev_specialist')} />
        </ScrollView>
        <Text style={s.countText}>
          {loading ? '…' : `${shops.length} found`}
        </Text>
      </View>

      {/* ── Why EV tyres matter banner ────────────────────────────────────── */}
      <View style={s.infoBanner}>
        <MaterialCommunityIcons name="alert-circle" size={13} color={EV_ORANGE} />
        <Text style={s.infoBannerText}>
          EVs are up to 30% heavier due to battery packs and apply instant torque — standard tyres wear up to 20% faster. EV-rated tyres are load-reinforced and low-rolling-resistance optimised.
        </Text>
      </View>

      {/* ── List ─────────────────────────────────────────────────────────── */}
      <ScrollView
        style={s.list}
        contentContainerStyle={s.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={EV_ORANGE} />}
      >
        {loading && shops.length === 0 && (
          <View style={s.loadingWrap}>
            <ActivityIndicator color={EV_ORANGE} size="large" />
            <Text style={s.loadingText}>Searching nearby tyre shops…</Text>
          </View>
        )}

        {error && (
          <View style={s.errorWrap}>
            <MaterialCommunityIcons name="wifi-off" size={28} color="#ef4444" />
            <Text style={s.errorText}>{error}</Text>
            <TouchableOpacity style={s.retryBtn} onPress={refresh}>
              <Text style={s.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && !error && shops.length === 0 && (
          <View style={s.emptyWrap}>
            <MaterialCommunityIcons name="tools" size={36} color={C.border} />
            <Text style={s.emptyTitle}>
              {filter === 'ev_specialist' && evCount === 0
                ? 'No EV specialists tagged nearby'
                : 'No tyre shops found nearby'}
            </Text>
            <Text style={s.emptyHint}>
              {filter === 'ev_specialist'
                ? `${allShops.length} general tyre shop${allShops.length !== 1 ? 's' : ''} found — tap "All Shops" to see them. EV specialist tagging is community-driven via OpenStreetMap.`
                : 'Try pulling down to refresh, or zoom out on the map to widen the search area.'}
            </Text>
            {filter === 'ev_specialist' && (
              <TouchableOpacity style={s.retryBtn} onPress={() => setFilter('all')}>
                <Text style={s.retryBtnText}>Show all tyre shops</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {shops.map((shop) => (
          <ShopCard
            key={shop.id}
            shop={shop}
            selected={shop.id === selectedId}
            onSelect={() => handleSelectShop(shop)}
            onDirections={() => handleDirections(shop)}
          />
        ))}

        {shops.length > 0 && (
          <Text style={s.sourceNote}>
            Data from OpenStreetMap contributors · EV specialist tags are community-maintained · Pull to refresh
          </Text>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },

    mapWrap: { width: '100%', overflow: 'hidden', position: 'relative' },

    expandBtn: {
      position: 'absolute', bottom: 8, right: 8,
      flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: C.card + 'cc', borderRadius: 8,
      paddingHorizontal: 10, paddingVertical: 6,
      borderWidth: 1, borderColor: C.border,
    },
    expandBtnText: { fontSize: 11, color: C.textSub, fontWeight: '600' },

    legend: {
      position: 'absolute', top: 8, right: 8,
      backgroundColor: C.card + 'dd', borderRadius: 8, padding: 8, gap: 4,
      borderWidth: 1, borderColor: C.border,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendDot:  { width: 8, height: 8, borderRadius: 4 },
    legendText: { fontSize: 10, color: C.textSub },

    filterRow: {
      flexDirection: 'row', alignItems: 'center',
      paddingVertical: 10, paddingRight: 16,
      borderBottomWidth: 1, borderBottomColor: C.border,
      backgroundColor: C.bg,
    },
    filterScroll: { paddingHorizontal: 16, gap: 8, flexDirection: 'row' },
    countText: { fontSize: 11, color: C.textMuted, marginLeft: 8, minWidth: 50, textAlign: 'right' },

    infoBanner: {
      flexDirection: 'row', alignItems: 'flex-start', gap: 8,
      backgroundColor: '#f9731608', borderBottomWidth: 1, borderBottomColor: '#f9731618',
      paddingHorizontal: 16, paddingVertical: 10,
    },
    infoBannerText: { flex: 1, fontSize: 11, color: EV_ORANGE + 'aa', lineHeight: 16 },

    list:        { flex: 1 },
    listContent: { padding: 16 },

    loadingWrap: { alignItems: 'center', paddingVertical: 60, gap: 14 },
    loadingText: { fontSize: 13, color: C.textMuted },

    errorWrap: { alignItems: 'center', paddingVertical: 48, gap: 12 },
    errorText: { fontSize: 13, color: '#ef4444', textAlign: 'center', paddingHorizontal: 24 },
    retryBtn:  { backgroundColor: C.surface, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: C.border },
    retryBtnText: { fontSize: 13, color: C.text, fontWeight: '600' },

    emptyWrap:  { alignItems: 'center', paddingVertical: 52, gap: 10 },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: C.textMuted },
    emptyHint:  { fontSize: 12, color: C.textMuted, textAlign: 'center', paddingHorizontal: 24, lineHeight: 18 },

    sourceNote: { fontSize: 10, color: C.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 15 },
  });
}
