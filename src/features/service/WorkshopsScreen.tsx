import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Linking, Alert, ActivityIndicator, Animated, RefreshControl,
} from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNearbyWorkshops } from '../../core/hooks/useNearbyWorkshops';
import { useStore } from '../../core/store';
import { EVWorkshop } from '../../core/types';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

const EV_GREEN = '#22c55e';

// ─── Sub-components ───────────────────────────────────────────────────────────

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const C = useThemeColors();
  return (
    <TouchableOpacity
      style={[chip.wrap, { backgroundColor: C.surface, borderColor: C.border }, active && { backgroundColor: C.accent, borderColor: C.accent }]}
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

function EvCertBadge() {
  return (
    <View style={badge.wrap}>
      <MaterialCommunityIcons name="lightning-bolt" size={9} color={EV_GREEN} />
      <Text style={badge.text}>EV Certified</Text>
    </View>
  );
}
const badge = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#22c55e18', borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 3,
    borderWidth: 1, borderColor: '#22c55e30',
  },
  text: { fontSize: 9, color: EV_GREEN, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
});

function WorkshopCard({ shop, onSelect, selected, onDirections }: {
  shop: EVWorkshop; onSelect: () => void; selected: boolean; onDirections: () => void;
}) {
  const C = useThemeColors();
  const hasPhone = !!shop.phone;

  return (
    <TouchableOpacity
      style={[wc.card, { backgroundColor: C.card, borderColor: C.border }, selected && { borderColor: EV_GREEN }]}
      onPress={onSelect}
      activeOpacity={0.85}
    >
      <View style={wc.headerRow}>
        <View style={[wc.iconWrap, { backgroundColor: C.surface }, shop.isEvCertified && wc.iconWrapEv]}>
          <MaterialCommunityIcons name="tools" size={16} color={shop.isEvCertified ? EV_GREEN : C.textMuted} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[wc.name, { color: C.text }]} numberOfLines={1}>{shop.name}</Text>
          {shop.address ? (
            <Text style={[wc.address, { color: C.textMuted }]} numberOfLines={1}>{shop.address}</Text>
          ) : null}
        </View>
        {shop.distanceKm != null && (
          <Text style={[wc.distance, { color: C.textSub }]}>
            {shop.distanceKm < 1
              ? `${Math.round(shop.distanceKm * 1000)} m`
              : `${shop.distanceKm.toFixed(1)} km`}
          </Text>
        )}
      </View>

      <View style={wc.badgeRow}>
        {shop.isEvCertified && <EvCertBadge />}
        {shop.openingHours && (
          <View style={[wc.tag, { backgroundColor: C.surface }]}>
            <Text style={[wc.tagText, { color: EV_GREEN }]}>{shop.openingHours.split(';')[0]}</Text>
          </View>
        )}
        {shop.brand && (
          <View style={[wc.tag, { backgroundColor: C.surface }]}>
            <Text style={[wc.tagText, { color: C.textMuted }]}>{shop.brand}</Text>
          </View>
        )}
      </View>

      <View style={wc.ctaRow}>
        {hasPhone && (
          <TouchableOpacity
            style={[wc.ctaBtn, { backgroundColor: '#22c55e12', borderColor: '#22c55e25' }]}
            onPress={() => Linking.openURL(`tel:${shop.phone!.replace(/\s+/g, '')}`).catch(() => Alert.alert('Call', shop.phone!))}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="phone" size={13} color={EV_GREEN} />
            <Text style={[wc.ctaBtnText, { color: EV_GREEN }]}>Call</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[wc.ctaBtn, { backgroundColor: '#3b82f612', borderColor: '#3b82f625' }]}
          onPress={onDirections}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="navigation-variant" size={13} color="#3b82f6" />
          <Text style={[wc.ctaBtnText, { color: '#3b82f6' }]}>Directions</Text>
        </TouchableOpacity>
        {!hasPhone && (
          <Text style={[wc.noPhone, { color: C.textMuted }]}>No contact info in map data</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}
const wc = StyleSheet.create({
  card:       { borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, gap: 10 },
  headerRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap:   { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  iconWrapEv: { backgroundColor: '#22c55e18' },
  name:       { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  address:    { fontSize: 11 },
  distance:   { fontSize: 12, fontWeight: '700', minWidth: 44, textAlign: 'right' },
  badgeRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag:        { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  tagText:    { fontSize: 9, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  ctaRow:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  ctaBtn:     { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, borderWidth: 1 },
  ctaBtnText: { fontSize: 12, fontWeight: '700' },
  noPhone:    { fontSize: 10, fontStyle: 'italic' },
});

// ─── Map marker ──────────────────────────────────────────────────────────────

function WorkshopMarker({ shop, selected, onPress, C }: {
  shop: EVWorkshop; selected: boolean; onPress: () => void; C: ColorSet;
}) {
  return (
    <Marker coordinate={shop.coordinates} onPress={onPress} tracksViewChanges={false}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.85}>
        <View style={[
          markerS.pin,
          { backgroundColor: C.card, borderColor: C.border },
          shop.isEvCertified && markerS.pinEv,
          selected && markerS.pinSelected,
        ]}>
          <MaterialCommunityIcons
            name="tools"
            size={12}
            color={selected ? '#fff' : shop.isEvCertified ? EV_GREEN : C.textMuted}
          />
        </View>
        <View style={[markerS.tail, { borderTopColor: selected ? EV_GREEN : shop.isEvCertified ? '#22c55e60' : C.border }]} />
      </TouchableOpacity>
    </Marker>
  );
}
const markerS = StyleSheet.create({
  pin: { width: 34, height: 34, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pinEv:       { borderColor: '#22c55e60' },
  pinSelected: { backgroundColor: EV_GREEN, borderColor: EV_GREEN },
  tail: {
    width: 0, height: 0,
    borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 6,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
    alignSelf: 'center',
  },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

interface WorkshopsScreenProps {
  onNavigate?: () => void;
}

export function WorkshopsScreen({ onNavigate }: WorkshopsScreenProps) {
  const C = useThemeColors();
  const s = useMemo(() => makeStyles(C), [C]);

  const userLocation        = useStore((st) => st.userLocation);
  const setPendingNavTarget = useStore((st) => st.setPendingNavTarget);

  const { workshops, allWorkshops, loading, error, filter, setFilter, refresh } = useNearbyWorkshops();

  const [selectedId, setSelectedId]   = useState<string | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const mapHeight = useRef(new Animated.Value(200)).current;
  const mapRef    = useRef<MapView>(null);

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

  const handleSelect = useCallback((shop: EVWorkshop) => {
    setSelectedId(shop.id);
    mapRef.current?.animateToRegion({
      latitude:       shop.coordinates.latitude,
      longitude:      shop.coordinates.longitude,
      latitudeDelta:  0.02,
      longitudeDelta: 0.02,
    }, 400);
  }, []);

  const handleDirections = useCallback((shop: EVWorkshop) => {
    setPendingNavTarget({ label: shop.name, coordinates: shop.coordinates });
    onNavigate?.();
  }, [setPendingNavTarget, onNavigate]);

  const evCount = allWorkshops.filter((w) => w.isEvCertified).length;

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
          {workshops.map((shop) => (
            <WorkshopMarker
              key={shop.id}
              shop={shop}
              selected={shop.id === selectedId}
              onPress={() => handleSelect(shop)}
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
            <View style={[s.legendDot, { backgroundColor: EV_GREEN }]} />
            <Text style={s.legendText}>EV Certified</Text>
          </View>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: C.textMuted }]} />
            <Text style={s.legendText}>Workshop</Text>
          </View>
        </View>
      </Animated.View>

      {/* ── Filters + count ──────────────────────────────────────────────── */}
      <View style={s.filterRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterScroll}>
          <FilterChip label="All Workshops"    active={filter === 'all'}          onPress={() => setFilter('all')} />
          <FilterChip label="⚡ EV Certified" active={filter === 'ev_certified'}  onPress={() => setFilter('ev_certified')} />
        </ScrollView>
        <Text style={s.countText}>{loading ? '…' : `${workshops.length} found`}</Text>
      </View>

      {/* ── List ─────────────────────────────────────────────────────────── */}
      <ScrollView
        style={s.list}
        contentContainerStyle={s.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={EV_GREEN} />}
      >
        {loading && workshops.length === 0 && (
          <View style={s.loadingWrap}>
            <ActivityIndicator color={EV_GREEN} size="large" />
            <Text style={s.loadingText}>Searching nearby workshops…</Text>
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

        {!loading && !error && workshops.length === 0 && (
          <View style={s.emptyWrap}>
            <MaterialCommunityIcons name="tools" size={36} color={C.border} />
            <Text style={s.emptyTitle}>
              {filter === 'ev_certified' && evCount === 0
                ? 'No EV-certified shops tagged nearby'
                : 'No workshops found nearby'}
            </Text>
            <Text style={s.emptyHint}>
              {filter === 'ev_certified'
                ? `${allWorkshops.length} general workshop${allWorkshops.length !== 1 ? 's' : ''} found — tap "All Workshops" to see them.`
                : 'Pull down to refresh, or widen your search.'}
            </Text>
            {filter === 'ev_certified' && (
              <TouchableOpacity style={s.retryBtn} onPress={() => setFilter('all')}>
                <Text style={s.retryBtnText}>Show all workshops</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {workshops.map((shop) => (
          <WorkshopCard
            key={shop.id}
            shop={shop}
            selected={shop.id === selectedId}
            onSelect={() => handleSelect(shop)}
            onDirections={() => handleDirections(shop)}
          />
        ))}

        {workshops.length > 0 && (
          <Text style={s.sourceNote}>
            Data from OpenStreetMap contributors · EV certification tags are community-maintained · Pull to refresh
          </Text>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    mapWrap:   { width: '100%', overflow: 'hidden', position: 'relative' },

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
