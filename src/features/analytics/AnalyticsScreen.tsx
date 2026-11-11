import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

// ─── Constants with sources ───────────────────────────────────────────────────

const RON95_RM_PER_LITRE = 2.05;
const ICE_LITRES_PER_100KM = 8.0;
const MY_GRID_CO2_KG_PER_KWH = 0.549;
const PETROL_CO2_KG_PER_LITRE = 2.31;
const TREE_CO2_KG_PER_YEAR = 21;
const BATTERY_DEGRADATION_PCT_PER_YEAR = 2;
const BATTERY_HEALTH_FLOOR_PCT = 80;
// Used only for sessions where the user didn't log a cost, and only when they have no
// logged cost of their own to average. Always labelled as an estimate in the UI.
const DEFAULT_TARIFF_RM_PER_KWH = 0.50;

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Bar({ value, max, color, height = 8, C }: {
  value: number; max: number; color: string; height?: number; C: ColorSet;
}) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <View style={{ height, backgroundColor: C.surface, borderRadius: height / 2, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

function ScoreRing({ score, label, color, formula }: {
  score: number; label: string; color: string; formula: string;
}) {
  const C = useThemeColors();
  return (
    <View style={ring.wrap}>
      <View style={[ring.outer, { borderColor: color + '33' }]}>
        <View style={[ring.inner, { borderColor: color }]}>
          <Text style={[ring.score, { color }]}>{score}</Text>
          <Text style={[ring.outOf, { color: C.textMuted }]}>/100</Text>
        </View>
      </View>
      <Text style={[ring.label, { color: C.textSub }]}>{label}</Text>
      <Text style={[ring.formula, { color: C.textMuted }]}>{formula}</Text>
    </View>
  );
}
const ring = StyleSheet.create({
  wrap:    { alignItems: 'center', gap: 4, flex: 1 },
  outer:   { width: 86, height: 86, borderRadius: 43, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  inner:   { width: 68, height: 68, borderRadius: 34, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  score:   { fontSize: 20, fontWeight: '800' },
  outOf:   { fontSize: 9, marginTop: -2 },
  label:   { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  formula: { fontSize: 9, textAlign: 'center', lineHeight: 12 },
});

function StatCard({ icon, label, value, unit, formula, color = '#3b82f6' }: {
  icon: string; label: string; value: string; unit: string; formula?: string; color?: string;
}) {
  const C = useThemeColors();
  return (
    <View style={[cardStyle.wrap, { backgroundColor: C.card, borderColor: C.border }]}>
      <View style={[cardStyle.iconWrap, { backgroundColor: color + '22' }]}>
        <MaterialCommunityIcons name={icon as any} size={16} color={color} />
      </View>
      <Text style={[cardStyle.label, { color: C.textMuted }]}>{label}</Text>
      <View style={cardStyle.valueRow}>
        <Text style={[cardStyle.value, { color }]}>{value}</Text>
        {unit ? <Text style={[cardStyle.unit, { color: C.textSub }]}> {unit}</Text> : null}
      </View>
      {formula ? <Text style={[cardStyle.formula, { color: C.textMuted }]}>{formula}</Text> : null}
    </View>
  );
}
const cardStyle = StyleSheet.create({
  wrap:     { flex: 1, borderRadius: 14, padding: 14, borderWidth: 1, gap: 4 },
  iconWrap: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  label:    { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline' },
  value:    { fontSize: 20, fontWeight: '800' },
  unit:     { fontSize: 10, fontWeight: '600' },
  formula:  { fontSize: 9, lineHeight: 13, marginTop: 2 },
});

function SectionHeader({ icon, title }: { icon: string; title: string }) {
  const C = useThemeColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 2 }}>
      <MaterialCommunityIcons name={icon as any} size={13} color={C.blue} />
      <Text style={{ fontSize: 10, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1 }}>
        {title}
      </Text>
    </View>
  );
}

function FormulaBox({ lines, C }: { lines: string[]; C: ColorSet }) {
  return (
    <View style={[formulaStyle.wrap, { backgroundColor: C.surface, borderColor: C.border }]}>
      {lines.map((l, i) => (
        <Text key={i} style={[formulaStyle.line, { color: C.textMuted }]}>{l}</Text>
      ))}
    </View>
  );
}
const formulaStyle = StyleSheet.create({
  wrap: { borderRadius: 8, padding: 10, borderWidth: 1, gap: 3 },
  line: { fontSize: 10, fontFamily: 'monospace' },
});

function EstimateTag({ text, C }: { text: string; C: ColorSet }) {
  return (
    <View style={[estStyle.wrap, { backgroundColor: C.yellow + '18', borderColor: C.yellow + '40' }]}>
      <MaterialCommunityIcons name="information" size={9} color={C.yellow} />
      <Text style={[estStyle.text, { color: C.yellow }]}>{text}</Text>
    </View>
  );
}
const estStyle = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1 },
  text: { fontSize: 10, flex: 1, lineHeight: 14 },
});

function EmptyCard({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  const C = useThemeColors();
  return (
    <View style={[emptyCard.wrap, { backgroundColor: C.card, borderColor: C.border }]}>
      <MaterialCommunityIcons name={icon as any} size={22} color={C.textMuted} />
      <Text style={[emptyCard.title, { color: C.textMuted }]}>{title}</Text>
      <Text style={[emptyCard.hint, { color: C.textMuted }]}>{hint}</Text>
    </View>
  );
}
const emptyCard = StyleSheet.create({
  wrap:  { borderRadius: 14, padding: 18, borderWidth: 1, gap: 6, alignItems: 'center' },
  title: { fontSize: 13, fontWeight: '700' },
  hint:  { fontSize: 11, textAlign: 'center', lineHeight: 16 },
});

// ─── Analytics computation ────────────────────────────────────────────────────

export function AnalyticsScreen() {
  const C        = useThemeColors();
  const vehicle  = useStore((s) => s.vehicle);
  const sessions = useStore((s) => s.chargingSessions);

  const stats = useMemo(() => {
    if (sessions.length === 0) return null;

    const totalKwh     = sessions.reduce((a, r) => a + r.kwhAdded, 0);
    const sessionCount = sessions.length;

    // Only sessions where the user actually logged a cost count as real cost data.
    const costLoggedSessions = sessions.filter((r) => r.cost != null);
    const loggedKwh  = costLoggedSessions.reduce((a, r) => a + r.kwhAdded, 0);
    const loggedCost = costLoggedSessions.reduce((a, r) => a + (r.cost ?? 0), 0);
    const avgCostPerKwh = loggedKwh > 0 ? loggedCost / loggedKwh : null;   // real data only

    // Sessions without a cost are priced at the user's own average if they have one,
    // otherwise at the default tariff — and flagged as an estimate.
    const tariffUsed   = avgCostPerKwh ?? DEFAULT_TARIFF_RM_PER_KWH;
    const unloggedKwh  = totalKwh - loggedKwh;
    const costIsEstimated   = costLoggedSessions.length < sessionCount;
    const unloggedSessionCount = sessionCount - costLoggedSessions.length;
    const totalCost    = loggedCost + unloggedKwh * tariffUsed;

    const measuredSessions = sessions.filter((r) => r.distanceKm != null && r.distanceKm > 0);
    const totalMeasuredKwh = measuredSessions.reduce((a, r) => a + r.kwhAdded, 0);
    const totalMeasuredKm  = measuredSessions.reduce((a, r) => a + (r.distanceKm ?? 0), 0);
    const hasDistanceData  = measuredSessions.length > 0;

    const actualKwhPerKm = hasDistanceData ? totalMeasuredKwh / totalMeasuredKm : null;
    const ratedKwhPerKm  = vehicle?.efficiencyKwhPer100km ? vehicle.efficiencyKwhPer100km / 100 : null;

    const effScore = (actualKwhPerKm && ratedKwhPerKm)
      ? Math.round(Math.min((ratedKwhPerKm / actualKwhPerKm) * 100, 100))
      : null;

    const vehicleAgeYears = vehicle?.year ? (new Date().getFullYear() - vehicle.year) : null;
    const batteryHealth = vehicleAgeYears != null
      ? Math.round(Math.max(100 - vehicleAgeYears * BATTERY_DEGRADATION_PCT_PER_YEAR, BATTERY_HEALTH_FLOOR_PCT))
      : null;

    const estimatedTotalKm = ratedKwhPerKm ? totalKwh / ratedKwhPerKm : null;
    const totalDistKm = hasDistanceData
      ? (totalMeasuredKm * (totalKwh / totalMeasuredKwh))
      : estimatedTotalKm;
    const distanceIsEstimated = !hasDistanceData;

    const iceCost = totalDistKm ? (totalDistKm / 100) * ICE_LITRES_PER_100KM * RON95_RM_PER_LITRE : null;
    const savings = iceCost != null ? iceCost - totalCost : null;
    const savingsPct = (iceCost && iceCost > 0) ? Math.round((savings! / iceCost) * 100) : null;

    const iceCo2  = totalDistKm ? (totalDistKm / 100) * ICE_LITRES_PER_100KM * PETROL_CO2_KG_PER_LITRE : 0;
    const evCo2   = totalKwh * MY_GRID_CO2_KG_PER_KWH;
    const co2Saved = Math.max(0, iceCo2 - evCo2);
    const treesEquiv = co2Saved / TREE_CO2_KG_PER_YEAR;

    const REGEN_RECOVERY_RATE = 0.15;
    const regenKwh       = totalKwh * REGEN_RECOVERY_RATE;
    const effPerKm       = actualKwhPerKm ?? ratedKwhPerKm;
    const regenRangeKm   = effPerKm ? regenKwh / effPerKm : null;
    const regenCostSaved = regenKwh * tariffUsed;

    const last7   = sessions.slice(-7);
    const maxKwh  = Math.max(...last7.map((r) => r.kwhAdded), 1);

    return {
      totalKwh, totalCost, sessionCount, avgCostPerKwh,
      loggedKwh, loggedCost, tariffUsed, costIsEstimated, unloggedSessionCount,
      hasDistanceData, distanceIsEstimated, totalDistKm,
      actualKwhPerKm, ratedKwhPerKm, effScore,
      batteryHealth, vehicleAgeYears,
      iceCost, savings, savingsPct,
      co2Saved, iceCo2, evCo2, treesEquiv,
      regenKwh, regenRangeKm, regenCostSaved,
      last7, maxKwh,
    };
  }, [sessions, vehicle]);

  if (!stats) {
    return (
      <View style={[s.emptyFull, { backgroundColor: C.bg }]}>
        <View style={[s.emptyIconWrap, { backgroundColor: C.card, borderColor: C.border }]}>
          <MaterialCommunityIcons name="chart-line" size={38} color={C.textMuted} />
        </View>
        <Text style={[s.emptyFullTitle, { color: C.textMuted }]}>No analytics yet</Text>
        <Text style={[s.emptyFullText, { color: C.textMuted }]}>
          Your driver analytics will appear here once you start logging charging sessions.
          {'\n\n'}Use the Map tab to find chargers and start building your data.
        </Text>
        <View style={s.onboardingSteps}>
          {['Select your vehicle in My Vehicle', 'Find a charger on the Map tab', 'Log your charging sessions'].map((t, i) => (
            <View key={i} style={s.step}>
              <View style={[s.stepNum, { backgroundColor: C.surface }]}>
                <Text style={[s.stepNumText, { color: C.blue }]}>{i + 1}</Text>
              </View>
              <Text style={[s.stepText, { color: C.textSub }]}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  const hasVehicle = vehicle != null;

  return (
    <ScrollView
      style={[s.container, { backgroundColor: C.bg }]}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >

      {/* ── Driver Score rings ───────────────────────────────────────────── */}
      <View style={[s.heroCard, { backgroundColor: C.card, borderColor: C.border }]}>
        <Text style={[s.heroTitle, { color: C.text }]}>Driver Score</Text>
        <Text style={[s.heroSub, { color: C.textMuted }]}>
          {stats.sessionCount} session{stats.sessionCount !== 1 ? 's' : ''}
          {stats.totalDistKm ? ` · ~${Math.round(stats.totalDistKm)} km ${stats.distanceIsEstimated ? '(est.)' : 'driven'}` : ''}
        </Text>

        {(stats.effScore || stats.batteryHealth) ? (
          <View style={s.ringRow}>
            {stats.effScore != null && (
              <ScoreRing score={stats.effScore} label="Efficiency" color={C.blue} formula={`rated ÷ actual\n× 100`} />
            )}
            {stats.batteryHealth != null && (
              <ScoreRing score={stats.batteryHealth} label="Batt. Health" color={C.yellow} formula={`100 − (age\n× 2%/yr) est.`} />
            )}
            {!stats.effScore && !stats.batteryHealth && (
              <Text style={[s.noScoreHint, { color: C.textMuted }]}>Select vehicle + log trip distances to unlock scores</Text>
            )}
          </View>
        ) : (
          <View style={[s.noVehicleHint, { backgroundColor: C.yellow + '18', borderColor: C.yellow + '40' }]}>
            <MaterialCommunityIcons name="alert-circle" size={13} color={C.yellow} />
            <Text style={[s.noVehicleHintText, { color: C.yellow }]}>Select your vehicle to unlock driver scores</Text>
          </View>
        )}
      </View>

      {/* ── Energy Consumption ────────────────────────────────────────── */}
      <SectionHeader icon="lightning-bolt" title="Energy Consumption" />

      {stats.actualKwhPerKm != null ? (
        <View style={[s.infoCard, { backgroundColor: C.card, borderColor: C.border }]}>
          <View style={s.infoRow}>
            <View style={{ flex: 1 }}>
              <Text style={[s.infoLabel, { color: C.textSub }]}>Actual consumption</Text>
              <Text style={[s.infoFormula, { color: C.textMuted }]}>Σ kWh charged ÷ Σ km driven (logged sessions only)</Text>
            </View>
            <Text style={[s.infoValue, { color: C.blue }]}>
              {(stats.actualKwhPerKm * 100).toFixed(2)} kWh/100km
            </Text>
          </View>
          {stats.ratedKwhPerKm && (
            <>
              <View style={s.infoRow}>
                <Text style={[s.infoLabel, { color: C.textSub }]}>Manufacturer rated</Text>
                <Text style={[s.infoValue, { color: C.text }]}>{(stats.ratedKwhPerKm * 100).toFixed(2)} kWh/100km</Text>
              </View>
              <Bar value={stats.ratedKwhPerKm} max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)} color="#22c55e" C={C} />
              <Bar value={stats.actualKwhPerKm} max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)} color={C.blue} C={C} />
              <View style={s.legendRow}>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: '#22c55e' }]} /><Text style={[s.legendLabel, { color: C.textMuted }]}>Rated</Text></View>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: C.blue }]} /><Text style={[s.legendLabel, { color: C.textMuted }]}>Actual (your driving)</Text></View>
              </View>
              <FormulaBox lines={[
                `Efficiency score = rated ÷ actual × 100`,
                `= ${(stats.ratedKwhPerKm * 100).toFixed(2)} ÷ ${(stats.actualKwhPerKm * 100).toFixed(2)} × 100 = ${stats.effScore}`,
              ]} C={C} />
            </>
          )}
        </View>
      ) : (
        <EmptyCard
          icon="pulse"
          title={hasVehicle ? 'Log trip distances to unlock' : 'No vehicle selected'}
          hint={hasVehicle
            ? 'When adding a charging session, enter how far you drove. Your real kWh/km will appear here instead of an estimate.'
            : 'Select your vehicle in My Vehicle to compare against manufacturer-rated efficiency.'}
        />
      )}

      <View style={s.cardRow}>
        <StatCard icon="battery-charging" label="Total Charged" value={stats.totalKwh.toFixed(1)} unit="kWh"
          formula={`Σ of all ${stats.sessionCount} sessions`} color={C.blue} />
        <StatCard icon="credit-card" label="Avg Cost/kWh"
          value={stats.avgCostPerKwh ? `RM ${stats.avgCostPerKwh.toFixed(3)}` : '—'} unit=""
          formula={stats.avgCostPerKwh
            ? `RM ${stats.loggedCost.toFixed(2)} ÷ ${stats.loggedKwh.toFixed(1)} kWh · ${stats.sessionCount - stats.unloggedSessionCount} of ${stats.sessionCount} sessions have a cost`
            : 'Log a cost when you add a session to see your real average'}
          color="#a78bfa" />
      </View>

      {/* ── Regen braking ─────────────────────────────────────────────── */}
      <SectionHeader icon="refresh" title="Regenerative Braking" />
      <View style={[s.infoCard, { backgroundColor: C.card, borderColor: C.border }]}>
        <EstimateTag text="Estimated — no direct telemetry available from session logs" C={C} />
        <View style={s.infoRow}>
          <View>
            <Text style={[s.infoLabel, { color: C.textSub }]}>Est. energy recovered</Text>
            <Text style={[s.infoFormula, { color: C.textMuted }]}>
              {`${stats.totalKwh.toFixed(1)} kWh × 15% recovery rate`}
            </Text>
            <Text style={[s.infoFormula, { color: C.textMuted }]}>15% = NREL 2014 urban drive-cycle average</Text>
          </View>
          <Text style={[s.infoValue, { color: '#22c55e' }]}>{stats.regenKwh.toFixed(1)} kWh</Text>
        </View>

        <View style={[s.regenStats, { backgroundColor: C.surface }]}>
          <View style={s.regenStat}>
            <Text style={[s.regenStatVal, { color: C.text }]}>{stats.regenRangeKm ? `~${Math.round(stats.regenRangeKm)} km` : '—'}</Text>
            <Text style={[s.regenStatLabel, { color: C.textMuted }]}>Range added</Text>
            <Text style={[s.regenStatFormula, { color: C.textMuted }]}>{stats.regenRangeKm ? `${stats.regenKwh.toFixed(1)} kWh ÷ ${stats.ratedKwhPerKm ? (stats.ratedKwhPerKm * 100).toFixed(2) : '?'} kWh/100` : 'needs vehicle'}</Text>
          </View>
          <View style={[s.regenDivider, { backgroundColor: C.border }]} />
          <View style={s.regenStat}>
            <Text style={[s.regenStatVal, { color: C.text }]}>RM {stats.regenCostSaved.toFixed(2)}</Text>
            <Text style={[s.regenStatLabel, { color: C.textMuted }]}>Est. cost saved</Text>
            <Text style={[s.regenStatFormula, { color: C.textMuted }]}>{`${stats.regenKwh.toFixed(1)} kWh × RM ${stats.tariffUsed.toFixed(2)}/kWh${stats.avgCostPerKwh ? '' : ' (assumed)'}`}</Text>
          </View>
        </View>

        <View style={s.tipsWrap}>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="trending-down" size={12} color="#22c55e" />
            <Text style={[s.tipText, { color: C.textSub }]}>Ease off throttle early before stops to maximise regen capture</Text>
          </View>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="alert-circle" size={12} color={C.yellow} />
            <Text style={[s.tipText, { color: C.textSub }]}>Hard braking bypasses regen and uses friction brakes instead</Text>
          </View>
        </View>
      </View>

      {/* ── ICE cost comparison ───────────────────────────────────────── */}
      <SectionHeader icon="cash" title="Lifetime Cost vs Petrol Car" />

      {stats.iceCost != null && stats.savings != null ? (
        <>
          {stats.distanceIsEstimated && (
            <EstimateTag text={`Distance estimated from rated efficiency — log trip km for exact figures`} C={C} />
          )}
          {stats.costIsEstimated && (
            <EstimateTag
              text={`Charging cost estimated at RM ${stats.tariffUsed.toFixed(2)}/kWh for ${stats.unloggedSessionCount} session${stats.unloggedSessionCount === 1 ? '' : 's'} with no cost logged`}
              C={C}
            />
          )}
          <View style={[s.savingsCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <View style={s.savingsTop}>
              <View>
                <Text style={[s.savingsLabel, { color: C.textMuted }]}>
                  {stats.savings >= 0 ? 'You saved' : 'Charging cost more by'}
                </Text>
                <Text style={[s.savingsAmount, { color: stats.savings >= 0 ? '#22c55e' : C.red }]}>
                  {stats.savings >= 0 ? '+' : ''}RM {Math.abs(stats.savings).toFixed(2)}
                </Text>
              </View>
              {stats.savingsPct != null && (
                <View style={[s.savingsBadge, { backgroundColor: stats.savings >= 0 ? '#22c55e22' : C.red + '22' }]}>
                  <MaterialCommunityIcons name={stats.savings >= 0 ? 'trending-up' : 'trending-down'} size={16} color={stats.savings >= 0 ? '#22c55e' : C.red} />
                  <Text style={[s.savingsBadgeText, { color: stats.savings >= 0 ? '#22c55e' : C.red }]}>
                    {Math.abs(stats.savingsPct)}% {stats.savings >= 0 ? 'cheaper' : 'more'}
                  </Text>
                </View>
              )}
            </View>

            <FormulaBox lines={[
              `ICE cost = ${Math.round(stats.totalDistKm!)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × RM${RON95_RM_PER_LITRE} = RM ${stats.iceCost.toFixed(2)}`,
              `EV cost  = RM ${stats.totalCost.toFixed(2)} (${!stats.costIsEstimated ? 'actual charging cost' : stats.unloggedSessionCount === stats.sessionCount ? 'estimated' : 'partly estimated'})`,
              stats.savings >= 0
                ? `Savings  = RM ${stats.iceCost.toFixed(2)} − RM ${stats.totalCost.toFixed(2)} = RM ${stats.savings.toFixed(2)}`
                : `Extra    = RM ${stats.totalCost.toFixed(2)} − RM ${stats.iceCost.toFixed(2)} = RM ${Math.abs(stats.savings).toFixed(2)}`,
            ]} C={C} />

            <View style={s.costCompare}>
              {[
                { label: 'EV', val: stats.totalCost, color: C.blue },
                { label: 'ICE', val: stats.iceCost, color: C.yellow },
              ].map(({ label, val, color }) => (
                <View key={label} style={s.costBar}>
                  <Text style={[s.costBarLabel, { color: C.textSub }]}>{label}</Text>
                  <View style={{ flex: 1 }}>
                    <Bar value={val} max={Math.max(stats.iceCost!, stats.totalCost, 1)} color={color} C={C} />
                  </View>
                  <Text style={[s.costBarAmt, { color: C.textSub }]}>RM {val.toFixed(0)}</Text>
                </View>
              ))}
            </View>
          </View>
        </>
      ) : (
        <EmptyCard icon="cash" title="No vehicle selected"
          hint="Add your vehicle to estimate distance driven and compare EV charging cost against equivalent RON95 petrol expenses." />
      )}

      {/* ── CO2 ───────────────────────────────────────────────────────── */}
      <SectionHeader icon="weather-windy" title="Environmental Impact" />
      {stats.totalDistKm ? (
        <View style={[s.infoCard, { backgroundColor: C.card, borderColor: C.border }]}>
          <View style={s.cardRow}>
            <StatCard icon="cloud-off" label="CO₂ Avoided" value={stats.co2Saved.toFixed(1)} unit="kg"
              formula={`ICE ${stats.iceCo2.toFixed(1)} kg − grid ${stats.evCo2.toFixed(1)} kg`} color="#22c55e" />
            <StatCard icon="white-balance-sunny" label="Trees Equiv." value={stats.treesEquiv.toFixed(1)} unit="trees/yr"
              formula={`${stats.co2Saved.toFixed(1)} ÷ ${TREE_CO2_KG_PER_YEAR} kg/tree`} color="#a78bfa" />
          </View>
          <FormulaBox lines={[
            `ICE CO₂ = ${Math.round(stats.totalDistKm)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × ${PETROL_CO2_KG_PER_LITRE} kg/L = ${stats.iceCo2.toFixed(1)} kg`,
            `EV CO₂  = ${stats.totalKwh.toFixed(1)} kWh × ${MY_GRID_CO2_KG_PER_KWH} kg/kWh = ${stats.evCo2.toFixed(1)} kg`,
            `Avoided  = ${stats.iceCo2.toFixed(1)} − ${stats.evCo2.toFixed(1)} = ${stats.co2Saved.toFixed(1)} kg CO₂`,
          ]} C={C} />
          {stats.distanceIsEstimated && <EstimateTag text="Based on estimated distance. Log trip km for exact figures." C={C} />}
        </View>
      ) : (
        <EmptyCard icon="cloud" title="No vehicle selected"
          hint="Add your vehicle to calculate CO₂ avoided versus driving a petrol car." />
      )}

      {/* ── Battery Health ────────────────────────────────────────────── */}
      {stats.batteryHealth != null && (
        <>
          <SectionHeader icon="battery" title="Battery Health" />
          <View style={[s.infoCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <EstimateTag text="Estimate only — real SoH requires OBD-II or manufacturer app" C={C} />
            <View style={s.infoRow}>
              <View>
                <Text style={[s.infoLabel, { color: C.textSub }]}>Estimated state of health</Text>
                <Text style={[s.infoFormula, { color: C.textMuted }]}>{`100% − (${stats.vehicleAgeYears} yr × ${BATTERY_DEGRADATION_PCT_PER_YEAR}%/yr)`}</Text>
                <Text style={[s.infoFormula, { color: C.textMuted }]}>Source: Geotab fleet study, 6,300 EVs (2021)</Text>
              </View>
              <Text style={[s.infoValue, { color: C.yellow, fontSize: 22 }]}>{stats.batteryHealth}%</Text>
            </View>
            <Bar value={stats.batteryHealth} max={100}
              color={stats.batteryHealth > 90 ? '#22c55e' : stats.batteryHealth > 80 ? C.yellow : C.red} C={C} />
          </View>
        </>
      )}

      {/* ── Session chart ──────────────────────────────────────────────── */}
      {stats.last7.length > 0 && (
        <>
          <SectionHeader icon="chart-bar" title="Recent Sessions (kWh)" />
          <View style={[s.chartCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <View style={s.chartBars}>
              {stats.last7.map((session, i) => (
                <View key={i} style={s.chartBarWrap}>
                  <View style={s.chartBarInner}>
                    <View style={[s.chartBar, { height: Math.max((session.kwhAdded / stats.maxKwh) * 80, 4), backgroundColor: C.blue }]} />
                  </View>
                  <Text style={[s.chartBarLabel, { color: C.textMuted }]}>{session.kwhAdded.toFixed(0)}</Text>
                </View>
              ))}
            </View>
            <Text style={[s.chartUnit, { color: C.textMuted }]}>kWh per session — last {stats.last7.length}</Text>
          </View>
        </>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1 },
  content:   { padding: 16, gap: 12 },

  emptyFull: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIconWrap: {
    width: 76, height: 76, borderRadius: 22, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  emptyFullTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  emptyFullText:  { fontSize: 13, textAlign: 'center', lineHeight: 20, marginBottom: 28 },
  onboardingSteps: { width: '100%', gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 11, fontWeight: '700' },
  stepText: { fontSize: 13 },

  heroCard: { borderRadius: 16, padding: 18, borderWidth: 1 },
  heroTitle: { fontSize: 17, fontWeight: '800' },
  heroSub:   { fontSize: 11, marginTop: 2, marginBottom: 18 },
  ringRow:   { flexDirection: 'row', justifyContent: 'space-around', gap: 8 },
  noScoreHint: { fontSize: 12, textAlign: 'center', paddingVertical: 12 },
  noVehicleHint: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 12, borderWidth: 1 },
  noVehicleHintText: { flex: 1, fontSize: 12 },

  cardRow: { flexDirection: 'row', gap: 10 },

  infoCard: { borderRadius: 14, padding: 16, borderWidth: 1, gap: 10 },
  infoRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  infoLabel:   { fontSize: 13, fontWeight: '600', flex: 1 },
  infoFormula: { fontSize: 9, lineHeight: 13, marginTop: 2 },
  infoValue:   { fontSize: 17, fontWeight: '800', flexShrink: 0 },

  legendRow:  { flexDirection: 'row', gap: 16, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:  { width: 8, height: 8, borderRadius: 4 },
  legendLabel:{ fontSize: 10 },

  regenStats:     { flexDirection: 'row', borderRadius: 10, padding: 12 },
  regenStat:      { flex: 1, alignItems: 'center', gap: 2 },
  regenStatVal:   { fontSize: 13, fontWeight: '700' },
  regenStatLabel: { fontSize: 9 },
  regenStatFormula: { fontSize: 8, textAlign: 'center', marginTop: 1 },
  regenDivider:   { width: 1, marginHorizontal: 8 },
  tipsWrap: { gap: 6 },
  tipRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipText:  { flex: 1, fontSize: 11, lineHeight: 16 },

  savingsCard: { borderRadius: 14, padding: 16, borderWidth: 1, gap: 14 },
  savingsTop:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  savingsLabel: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  savingsAmount:{ fontSize: 26, fontWeight: '800', marginTop: 2 },
  savingsBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  savingsBadgeText: { fontSize: 12, fontWeight: '700' },
  costCompare: { gap: 8 },
  costBar:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  costBarLabel:{ fontSize: 10, fontWeight: '700', width: 24 },
  costBarAmt:  { fontSize: 10, width: 50, textAlign: 'right' },

  chartCard:     { borderRadius: 14, padding: 16, borderWidth: 1 },
  chartBars:     { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 96 },
  chartBarWrap:  { flex: 1, alignItems: 'center', gap: 4 },
  chartBarInner: { flex: 1, justifyContent: 'flex-end', width: '100%' },
  chartBar:      { width: '100%', borderRadius: 4, minHeight: 4 },
  chartBarLabel: { fontSize: 9 },
  chartUnit:     { fontSize: 10, textAlign: 'center', marginTop: 8 },
});
