import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SmartRouteAnalysis } from '../../../core/services/smartRouteService';
import { formatDuration, formatDistance } from '../../../core/utils';

interface Props {
  analysis: SmartRouteAnalysis | null;
  loading: boolean;
  destination: string;
  onAccept: (withStop: boolean) => void;
  onDismiss: () => void;
}

const STATUS_COLOR = { ok: '#22c55e', warning: '#f59e0b', critical: '#ef4444' };
const STATUS_ICON: Record<string, string> = { ok: 'check-circle', warning: 'alert-triangle', critical: 'alert-circle' };

export function SmartRouteCard({ analysis, loading, destination, onAccept, onDismiss }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.handle} />

      {/* Destination row */}
      <View style={styles.destRow}>
        <MaterialCommunityIcons name="map-marker" size={15} color="#3b82f6" />
        <Text style={styles.destLabel} numberOfLines={1}>{destination}</Text>
        <TouchableOpacity onPress={onDismiss} style={styles.closeBtn}>
          <MaterialCommunityIcons name="close" size={13} color="#8b8fa8" />
        </TouchableOpacity>
      </View>

      {loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#3b82f6" />
          <Text style={styles.loadingText}>Analysing your route and battery…</Text>
        </View>
      )}

      {!loading && analysis && (
        <>
          {/* Route stats */}
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statVal}>{formatDistance(analysis.distanceKm)}</Text>
              <Text style={styles.statLabel}>Distance</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statVal}>{formatDuration(analysis.durationMin)}</Text>
              <Text style={styles.statLabel}>Drive time</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={[styles.statVal, { color: STATUS_COLOR[analysis.status] }]}>
                ~{analysis.arrivalBatteryPct}%
              </Text>
              <Text style={styles.statLabel}>On arrival</Text>
            </View>
          </View>

          {/* Analysis message */}
          <View style={[styles.analysisBox, { borderColor: STATUS_COLOR[analysis.status] + '44', backgroundColor: STATUS_COLOR[analysis.status] + '10' }]}>
            <View style={styles.analysisTitleRow}>
              <MaterialCommunityIcons name={STATUS_ICON[analysis.status] as any} size={14} color={STATUS_COLOR[analysis.status]} />
              <Text style={[styles.analysisTitle, { color: STATUS_COLOR[analysis.status] }]}>
                {analysis.message.replace(/^[^\w\s]+\s*/, '')}
              </Text>
            </View>
            <Text style={styles.analysisDetail}>{analysis.detail}</Text>
          </View>

          {/* Charging stop suggestion */}
          {analysis.suggestion && (
            <View style={styles.stopCard}>
              <View style={styles.stopHeader}>
                <MaterialCommunityIcons name="lightning-bolt" size={11} color="#3b82f6" />
                <Text style={styles.stopBadge}>RECOMMENDED STOP</Text>
              </View>
              <Text style={styles.stopName} numberOfLines={1}>{analysis.suggestion.charger.name}</Text>
              <Text style={styles.stopAddress} numberOfLines={1}>{analysis.suggestion.charger.address}</Text>
              <View style={styles.stopStats}>
                <View style={styles.stopStat}>
                  <Text style={styles.stopStatVal}>{analysis.suggestion.chargeFromPct}% → {analysis.suggestion.chargeToPct}%</Text>
                  <Text style={styles.stopStatLabel}>Charge</Text>
                </View>
                <View style={styles.stopStat}>
                  <Text style={styles.stopStatVal}>~{formatDuration(analysis.suggestion.chargingMin)}</Text>
                  <Text style={styles.stopStatLabel}>Charging time</Text>
                </View>
                <View style={styles.stopStat}>
                  <Text style={styles.stopStatVal}>~{analysis.suggestion.arrivalBatteryAfterStop}%</Text>
                  <Text style={styles.stopStatLabel}>Final arrival</Text>
                </View>
              </View>
            </View>
          )}

          {/* Action buttons */}
          <View style={styles.actions}>
            {analysis.suggestion ? (
              <>
                <TouchableOpacity style={styles.btnPrimary} onPress={() => onAccept(true)}>
                  <MaterialCommunityIcons name="lightning-bolt" size={15} color="#fff" />
                  <Text style={styles.btnPrimaryText}>Route with Charging Stop</Text>
                </TouchableOpacity>
                {analysis.status !== 'critical' && (
                  <TouchableOpacity style={styles.btnSecondary} onPress={() => onAccept(false)}>
                    <MaterialCommunityIcons name="navigation-variant" size={14} color="#8b8fa8" />
                    <Text style={styles.btnSecondaryText}>Go Direct (risky)</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => onAccept(false)}>
                <MaterialCommunityIcons name="navigation-variant" size={15} color="#fff" />
                <Text style={styles.btnPrimaryText}>Start Navigation</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1a1d2e',
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingHorizontal: 18, paddingBottom: 36,
    borderTopWidth: 1, borderColor: '#252840',
  },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#3a3d52', alignSelf: 'center', marginVertical: 12 },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  destLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: '#e8eaf0' },
  closeBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#252840', alignItems: 'center', justifyContent: 'center' },

  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 20 },
  loadingText: { color: '#8b8fa8', fontSize: 13 },

  statsRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#252840', borderRadius: 12, paddingVertical: 12, marginBottom: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 17, fontWeight: '800', color: '#e8eaf0', marginBottom: 2 },
  statLabel: { fontSize: 10, color: '#8b8fa8' },
  statDivider: { width: 1, height: 30, backgroundColor: '#3a3d52' },

  analysisBox: { borderRadius: 10, borderWidth: 1, padding: 12, marginBottom: 12 },
  analysisTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  analysisTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  analysisDetail: { fontSize: 12, color: '#8b8fa8', lineHeight: 17 },

  stopCard: { backgroundColor: '#252840', borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#3b82f640' },
  stopHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  stopBadge: { fontSize: 9, fontWeight: '800', color: '#3b82f6', letterSpacing: 0.8 },
  stopName: { fontSize: 14, fontWeight: '700', color: '#e8eaf0', marginBottom: 2 },
  stopAddress: { fontSize: 11, color: '#8b8fa8', marginBottom: 10 },
  stopStats: { flexDirection: 'row' },
  stopStat: { flex: 1, alignItems: 'center' },
  stopStatVal: { fontSize: 13, fontWeight: '700', color: '#60a5fa', marginBottom: 2 },
  stopStatLabel: { fontSize: 9, color: '#8b8fa8' },

  actions: { gap: 8 },
  btnPrimary: { backgroundColor: '#3b82f6', borderRadius: 14, paddingVertical: 15, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  btnSecondary: { backgroundColor: '#252840', borderRadius: 14, paddingVertical: 13, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  btnSecondaryText: { color: '#8b8fa8', fontWeight: '600', fontSize: 13 },
});
