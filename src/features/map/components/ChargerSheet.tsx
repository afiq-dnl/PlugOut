import React, { useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Linking, PanResponder, Animated,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EVCharger } from '../../../core/types';
import { StatusBadge } from '../../../core/components/ui/StatusBadge';
import { CONNECTOR_LABELS, STATUS_COLORS } from '../../../core/constants';
import { formatDistance } from '../../../core/utils';
import { useStore } from '../../../core/store';
import { haversineKm } from '../../../core/utils';

interface Props {
  charger: EVCharger;
  onClose: () => void;
  onNavigate: (charger: EVCharger) => void;
}

export function ChargerSheet({ charger, onClose, onNavigate }: Props) {
  const userLocation = useStore((s) => s.userLocation);
  const distance = userLocation
    ? haversineKm(userLocation, charger.coordinates)
    : null;

  const dragY = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (_, g) => g.dy > 0,
      onMoveShouldSetPanResponder:  (_, g) => g.dy > 5,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) dragY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 60 || g.vy > 0.8) {
          onClose();
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  return (
    <Animated.View style={[styles.sheet, { transform: [{ translateY: dragY }] }]}>
      {/* Drag handle with connector preview */}
      <TouchableOpacity
        style={styles.handleArea}
        onPress={onClose}
        {...panResponder.panHandlers}
        activeOpacity={1}
      >
        <View style={styles.handle} />
        <View style={styles.handlePreview}>
          {charger.connectors.slice(0, 3).map((c, i) => (
            <View key={i} style={styles.handleConnector}>
              <View style={[styles.handleConnDot, {
                backgroundColor: c.status === 'available' ? '#22c55e' : c.status === 'occupied' ? '#f59e0b' : '#3a3d52',
              }]} />
              <Text style={styles.handleConnText}>
                {c.powerKw > 0 ? `${c.powerKw}kW` : (CONNECTOR_LABELS[c.type] ?? c.type)}
              </Text>
            </View>
          ))}
          {charger.connectors.length > 3 && (
            <Text style={styles.handleMoreText}>+{charger.connectors.length - 3} more</Text>
          )}
        </View>
      </TouchableOpacity>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.name} numberOfLines={2}>{charger.name}</Text>
          {distance != null && (
            <Text style={styles.distance}>{formatDistance(distance)} away</Text>
          )}
          {charger.address ? (
            <Text style={styles.address} numberOfLines={1}>{charger.address}</Text>
          ) : null}
        </View>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <MaterialCommunityIcons name="close" size={13} color="#8b8fa8" />
        </TouchableOpacity>
      </View>

      <StatusBadge status={charger.status} />

      {charger.operator && (
        <Text style={styles.operator}>Operated by {charger.operator}</Text>
      )}

      {charger.pricing && (
        <View style={styles.pricingRow}>
          <MaterialCommunityIcons name="tag" size={13} color="#22c55e" />
          <Text style={styles.pricingText}>{charger.pricing}</Text>
        </View>
      )}

      {!charger.pricing && (
        <View style={styles.pricingRow}>
          <MaterialCommunityIcons name="tag" size={13} color="#4b4f6a" />
          <Text style={styles.pricingUnknown}>Pricing not available</Text>
        </View>
      )}

      {/* Connectors */}
      <Text style={styles.sectionTitle}>Connectors</Text>
      <View style={styles.connectorGrid}>
        {charger.connectors.map((c) => (
          <View key={c.id} style={styles.connectorCard}>
            <View style={[styles.connDot, { backgroundColor: STATUS_COLORS[c.status] }]} />
            <Text style={styles.connType}>{CONNECTOR_LABELS[c.type] ?? c.type}</Text>
            <Text style={styles.connPower}>
              {c.powerKw > 0 ? `${c.powerKw} kW` : '—'} · ×{c.count}
            </Text>
          </View>
        ))}
      </View>

      {/* Last updated */}
      <Text style={styles.updated}>
        Updated {new Date(charger.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </Text>

      {/* Actions */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.btnPrimary} onPress={() => onNavigate(charger)}>
          <MaterialCommunityIcons name="navigation-variant" size={15} color="#fff" />
          <Text style={styles.btnPrimaryText}>Navigate Here</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.btnSecondary}
          onPress={() =>
            Linking.openURL(
              `https://maps.apple.com/?daddr=${charger.coordinates.latitude},${charger.coordinates.longitude}`
            )
          }
        >
          <MaterialCommunityIcons name="map-marker" size={14} color="#8b8fa8" />
          <Text style={styles.btnSecondaryText}>Open in Maps</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#1a1d2e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
  },
  handleArea: {
    alignItems: 'center', paddingTop: 12, paddingBottom: 8,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: '#3a3d52', marginBottom: 8,
  },
  handlePreview: {
    flexDirection: 'row', gap: 8, alignItems: 'center',
  },
  handleConnector: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#252840', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
  },
  handleConnDot: { width: 6, height: 6, borderRadius: 3 },
  handleConnText: { fontSize: 11, fontWeight: '600', color: '#e8eaf0' },
  handleMoreText: { fontSize: 11, color: '#4b4f6a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  headerLeft: { flex: 1, marginRight: 12 },
  name: { fontSize: 17, fontWeight: '700', color: '#e8eaf0', marginBottom: 2 },
  distance: { fontSize: 13, color: '#3b82f6', fontWeight: '600', marginBottom: 2 },
  address: { fontSize: 12, color: '#8b8fa8' },
  closeBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#252840', alignItems: 'center', justifyContent: 'center',
  },
  operator: { fontSize: 12, color: '#8b8fa8', marginTop: 8 },
  pricingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  pricingText: { fontSize: 13, color: '#22c55e', fontWeight: '600', flex: 1 },
  pricingUnknown: { fontSize: 12, color: '#4b4f6a', flex: 1 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#8b8fa8', marginTop: 16, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.8 },
  connectorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  connectorCard: {
    backgroundColor: '#252840', borderRadius: 8,
    padding: 10, flexDirection: 'row', alignItems: 'center', gap: 7,
  },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  connType: { fontSize: 12, color: '#e8eaf0', fontWeight: '600' },
  connPower: { fontSize: 11, color: '#8b8fa8' },
  updated: { fontSize: 11, color: '#4b4f6a', marginTop: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  btnPrimary: {
    flex: 2, backgroundColor: '#3b82f6', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 7,
  },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnSecondary: {
    flex: 1, backgroundColor: '#252840', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  btnSecondaryText: { color: '#8b8fa8', fontWeight: '600', fontSize: 13 },
});
