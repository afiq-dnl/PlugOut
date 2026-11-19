import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { DARK } from '../../theme/themes';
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


// ─── Design helpers ───────────────────────────────────────────────────────────
// Brand: black / white / lime only. Lime is a FILL in dark mode; in light mode the
// "accent" fill falls back to near-black so nothing green ever sits as text on white.
// Semantic colours stay semantic: red = costs more / bad, yellow = estimate / caution.

const NUM = { fontVariant: ['tabular-nums' as const] };
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const fillOf = (C: ColorSet) => (C === DARK ? C.accent : C.charcoal);
// Tonal depth instead of borders. In light mode the page is white, so cards drop to
// the light grey surface and anything nested inside a card goes back to white.
const cardBg  = (C: ColorSet) => (C === DARK ? C.card : C.surface);
const innerBg = (C: ColorSet) => (C === DARK ? C.surface : C.card);
const trackBg = (C: ColorSet) => (C === DARK ? C.surface : '#E4E4E4');

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Bar({ value, max, color, height = 8, C }: {
  value: number; max: number; color: string; height?: number; C: ColorSet;
}) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <View style={{ height, backgroundColor: trackBg(C), borderRadius: height / 2, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

/** Score as a real meter: the bar length IS the score (the old rings were decorative). */
function Meter({ label, score, note, C }: { label: string; score: number; note: string; C: ColorSet }) {
  return (
    <View style={meter.wrap}>
      <Text style={[meter.label, { color: C.textSub }]}>{label}</Text>
      <View style={meter.valueRow}>
        <Text style={[meter.value, { color: C.text }]}>{score}</Text>
        <Text style={[meter.of, { color: C.textSub }]}>/100</Text>
      </View>
      <Bar value={score} max={100} color={fillOf(C)} height={6} C={C} />
      <Text style={[meter.note, { color: C.textSub }]}>{note}</Text>
    </View>
  );
}
const meter = StyleSheet.create({
  wrap:     { flex: 1, gap: 6 },
  label:    { fontSize: 13, fontWeight: '600' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  value:    { fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  of:       { fontSize: 14, fontWeight: '600' },
  note:     { fontSize: 11, lineHeight: 15 },
});

function StatCard({ label, value, unit, formula, accent }: {
  label: string; value: string; unit: string; formula?: string; accent?: boolean;
}) {
  const C = useThemeColors();
  return (
    <View style={[statCard.wrap, { backgroundColor: cardBg(C) }]}>
      <Text style={[statCard.label, { color: C.textSub }]}>{label}</Text>
      <View style={statCard.valueRow}>
        <Text style={[statCard.value, NUM, { color: accent ? C.accentFg : C.text }]}>{value}</Text>
        {unit ? <Text style={[statCard.unit, { color: C.textSub }]}> {unit}</Text> : null}
      </View>
      {formula ? <Text style={[statCard.formula, { color: C.textSub }]}>{formula}</Text> : null}
    </View>
  );
}
const statCard = StyleSheet.create({
  wrap:     { flex: 1, borderRadius: 20, padding: 16, gap: 6 },
  label:    { fontSize: 12, fontWeight: '600' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  value:    { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  unit:     { fontSize: 13, fontWeight: '600' },
  formula:  { fontSize: 11, lineHeight: 15 },
});

function SectionHeader({ title }: { title: string }) {
  const C = useThemeColors();
  return <Text style={[sectionTitle, { color: C.text }]}>{title}</Text>;
}
const sectionTitle = { fontSize: 18, fontWeight: '700' as const, marginTop: 14, marginBottom: 0, letterSpacing: -0.2 };

/** Value + small unit on one baseline. */
function Value({ v, u, color, size = 22, C }: { v: string; u?: string; color: string; size?: number; C: ColorSet }) {
  return (
    <Text style={[NUM, { fontSize: size, fontWeight: '800', color, flexShrink: 0, textAlign: 'right' }]}>
      {v}
      {u ? <Text style={{ fontSize: 12, fontWeight: '600', color: C.textSub }}> {u}</Text> : null}
    </Text>
  );
}

function Workings({ lines, C, onPage }: { lines: string[]; C: ColorSet; onPage?: boolean }) {
  return (
    <View style={[workings.wrap, { backgroundColor: onPage ? cardBg(C) : innerBg(C) }]}>
      <Text style={[workings.title, { color: C.textSub }]}>How it's calculated</Text>
      {lines.map((l, i) => (
        <Text key={i} style={[workings.line, { color: C.textSub, fontFamily: MONO }]}>{l}</Text>
      ))}
    </View>
  );
}
const workings = StyleSheet.create({
  wrap:  { borderRadius: 12, padding: 12, gap: 4 },
  title: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  line:  { fontSize: 11, lineHeight: 16 },
});

function EstimateTag({ text, C }: { text: string; C: ColorSet }) {
  return (
    <View style={[estimate.wrap, { backgroundColor: C.yellow + '1F' }]}>
      <MaterialCommunityIcons name="information" size={15} color={C.yellow} />
      <Text style={[estimate.text, { color: C.textSub }]}>{text}</Text>
    </View>
  );
}
const estimate = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  text: { fontSize: 12, flex: 1, lineHeight: 17 },
});

function EmptyCard({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  const C = useThemeColors();
  return (
    <View style={[emptyCard.wrap, { backgroundColor: cardBg(C) }]}>
      <MaterialCommunityIcons name={icon as any} size={24} color={C.textSub} />
      <Text style={[emptyCard.title, { color: C.text }]}>{title}</Text>
      <Text style={[emptyCard.hint, { color: C.textSub }]}>{hint}</Text>
    </View>
  );
}
const emptyCard = StyleSheet.create({
  wrap:  { borderRadius: 20, padding: 20, gap: 6, alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '700' },
  hint:  { fontSize: 12, textAlign: 'center', lineHeight: 17 },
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
        <View style={[s.emptyIconWrap, { backgroundColor: cardBg(C) }]}>
          <MaterialCommunityIcons name="chart-line" size={38} color={C.textSub} />
        </View>
        <Text style={[s.emptyFullTitle, { color: C.text }]}>No analytics yet</Text>
        <Text style={[s.emptyFullText, { color: C.textSub }]}>
          Your driver analytics will appear here once you start logging charging sessions.
          {'\n\n'}Use the Map tab to find chargers and start building your data.
        </Text>
        <View style={s.onboardingSteps}>
          {['Select your vehicle in My Vehicle', 'Find a charger on the Map tab', 'Log your charging sessions'].map((t, i) => (
            <View key={i} style={s.step}>
              <View style={[s.stepNum, { backgroundColor: C.surface }]}>
                <Text style={[s.stepNumText, { color: C.accentFg }]}>{i + 1}</Text>
              </View>
              <Text style={[s.stepText, { color: C.textSub }]}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  const hasVehicle = vehicle != null;

  const fill = fillOf(C);
  const cheaper = stats.savings != null && stats.savings >= 0;

  return (
    <ScrollView
      style={[s.container, { backgroundColor: C.bg }]}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >

      {/* ── Driver score ─────────────────────────────────────────────────── */}
      <View style={[s.hero, { backgroundColor: cardBg(C) }]}>
        <Text style={[s.heroTitle, { color: C.text }]}>Driver score</Text>
        <Text style={[s.heroSub, { color: C.textSub }]}>
          {stats.sessionCount} session{stats.sessionCount !== 1 ? 's' : ''}
          {stats.totalDistKm ? ` · ~${Math.round(stats.totalDistKm)} km ${stats.distanceIsEstimated ? '(est.)' : 'driven'}` : ''}
        </Text>

        {(stats.effScore || stats.batteryHealth) ? (
          <View style={s.meterRow}>
            {stats.effScore != null && (
              <Meter score={stats.effScore} label="Efficiency" note={'rated ÷ actual × 100'} C={C} />
            )}
            {stats.batteryHealth != null && (
              <Meter score={stats.batteryHealth} label="Battery health" note={'100 − (age × 2%/yr), est.'} C={C} />
            )}
          </View>
        ) : (
          <View style={[s.hint, { backgroundColor: C.yellow + '1F' }]}>
            <MaterialCommunityIcons name="alert-circle" size={16} color={C.yellow} />
            <Text style={[s.hintText, { color: C.textSub }]}>Select your vehicle to unlock driver scores</Text>
          </View>
        )}
      </View>

      {/* ── Energy consumption ────────────────────────────────────────── */}
      <SectionHeader title="Energy consumption" />

      {stats.actualKwhPerKm != null ? (
        <View style={[s.card, { backgroundColor: cardBg(C) }]}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={[s.rowLabel, { color: C.text }]}>Actual consumption</Text>
              <Text style={[s.rowNote, { color: C.textSub }]}>Σ kWh charged ÷ Σ km driven (logged sessions only)</Text>
            </View>
            <Value v={(stats.actualKwhPerKm * 100).toFixed(2)} u="kWh/100km" color={C.accentFg} C={C} />
          </View>
          {stats.ratedKwhPerKm && (
            <>
              <View style={s.row}>
                <Text style={[s.rowLabel, { color: C.text }]}>Manufacturer rated</Text>
                <Value v={(stats.ratedKwhPerKm * 100).toFixed(2)} u="kWh/100km" color={C.text} C={C} />
              </View>
              <View style={{ gap: 6 }}>
                <Bar value={stats.ratedKwhPerKm} max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)} color={C.mistGrey} C={C} />
                <Bar value={stats.actualKwhPerKm} max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)} color={fill} C={C} />
              </View>
              <View style={s.legendRow}>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: C.mistGrey }]} /><Text style={[s.legendLabel, { color: C.textSub }]}>Rated</Text></View>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: fill }]} /><Text style={[s.legendLabel, { color: C.textSub }]}>Actual (your driving)</Text></View>
              </View>
              <Workings lines={[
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
        <StatCard label="Total charged" value={stats.totalKwh.toFixed(1)} unit="kWh"
          formula={`Σ of all ${stats.sessionCount} sessions`} accent />
        <StatCard label="Avg cost per kWh"
          value={stats.avgCostPerKwh ? `RM ${stats.avgCostPerKwh.toFixed(3)}` : '—'} unit=""
          formula={stats.avgCostPerKwh
            ? `RM ${stats.loggedCost.toFixed(2)} ÷ ${stats.loggedKwh.toFixed(1)} kWh · ${stats.sessionCount - stats.unloggedSessionCount} of ${stats.sessionCount} sessions have a cost`
            : 'Log a cost when you add a session to see your real average'} />
      </View>

      {/* ── Regen braking ─────────────────────────────────────────────── */}
      <SectionHeader title="Regenerative braking" />
      <View style={[s.card, { backgroundColor: cardBg(C) }]}>
        <EstimateTag text="Estimated — no direct telemetry available from session logs" C={C} />
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowLabel, { color: C.text }]}>Est. energy recovered</Text>
            <Text style={[s.rowNote, { color: C.textSub }]}>
              {`${stats.totalKwh.toFixed(1)} kWh × 15% recovery rate`}
            </Text>
            <Text style={[s.rowNote, { color: C.textSub }]}>15% = NREL 2014 urban drive-cycle average</Text>
          </View>
          <Value v={stats.regenKwh.toFixed(1)} u="kWh" color={C.accentFg} C={C} />
        </View>

        <View style={s.regenRow}>
          <View style={[s.regenCell, { backgroundColor: innerBg(C) }]}>
            <Text style={[s.regenVal, NUM, { color: C.text }]}>{stats.regenRangeKm ? `~${Math.round(stats.regenRangeKm)} km` : '—'}</Text>
            <Text style={[s.regenLabel, { color: C.textSub }]}>Range added</Text>
            <Text style={[s.regenFormula, { color: C.textSub }]}>{stats.regenRangeKm ? `${stats.regenKwh.toFixed(1)} kWh ÷ ${stats.ratedKwhPerKm ? (stats.ratedKwhPerKm * 100).toFixed(2) : '?'} kWh/100` : 'needs vehicle'}</Text>
          </View>
          <View style={[s.regenCell, { backgroundColor: innerBg(C) }]}>
            <Text style={[s.regenVal, NUM, { color: C.text }]}>RM {stats.regenCostSaved.toFixed(2)}</Text>
            <Text style={[s.regenLabel, { color: C.textSub }]}>Est. cost saved</Text>
            <Text style={[s.regenFormula, { color: C.textSub }]}>{`${stats.regenKwh.toFixed(1)} kWh × RM ${stats.tariffUsed.toFixed(2)}/kWh${stats.avgCostPerKwh ? '' : ' (assumed)'}`}</Text>
          </View>
        </View>

        <View style={s.tips}>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="trending-down" size={16} color={C.accentFg} />
            <Text style={[s.tipText, { color: C.textSub }]}>Ease off throttle early before stops to maximise regen capture</Text>
          </View>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="alert-circle" size={16} color={C.yellow} />
            <Text style={[s.tipText, { color: C.textSub }]}>Hard braking bypasses regen and uses friction brakes instead</Text>
          </View>
        </View>
      </View>

      {/* ── ICE cost comparison ───────────────────────────────────────── */}
      <SectionHeader title="Lifetime cost vs petrol car" />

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
          <View style={[s.card, { backgroundColor: cardBg(C), gap: 16 }]}>
            <View style={s.savingsTop}>
              <View style={{ flex: 1 }}>
                <Text style={[s.savingsLabel, { color: C.textSub }]}>
                  {cheaper ? 'You saved' : 'Charging cost more by'}
                </Text>
                <Text style={[s.savingsAmount, NUM, { color: cheaper ? C.accentFg : C.red }]}>
                  {cheaper ? '+' : ''}RM {Math.abs(stats.savings).toFixed(2)}
                </Text>
              </View>
              {stats.savingsPct != null && (
                <View style={[s.pill, { backgroundColor: cheaper ? C.accent : C.red + '26' }]}>
                  <MaterialCommunityIcons name={cheaper ? 'trending-up' : 'trending-down'} size={16} color={cheaper ? C.onAccent : C.red} />
                  <Text style={[s.pillText, NUM, { color: cheaper ? C.onAccent : C.red }]}>
                    {Math.abs(stats.savingsPct)}% {cheaper ? 'cheaper' : 'more'}
                  </Text>
                </View>
              )}
            </View>

            <View style={s.costCompare}>
              {[
                { label: 'EV', val: stats.totalCost, color: cheaper ? fill : C.red },
                { label: 'Petrol', val: stats.iceCost, color: C.mistGrey },
              ].map(({ label, val, color }) => (
                <View key={label} style={s.costBar}>
                  <Text style={[s.costBarLabel, { color: C.text }]}>{label}</Text>
                  <View style={{ flex: 1 }}>
                    <Bar value={val} max={Math.max(stats.iceCost!, stats.totalCost, 1)} color={color} height={10} C={C} />
                  </View>
                  <Text style={[s.costBarAmt, NUM, { color: C.text }]}>RM {val.toFixed(0)}</Text>
                </View>
              ))}
            </View>

            <Workings lines={[
              `ICE cost = ${Math.round(stats.totalDistKm!)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × RM${RON95_RM_PER_LITRE} = RM ${stats.iceCost.toFixed(2)}`,
              `EV cost  = RM ${stats.totalCost.toFixed(2)} (${!stats.costIsEstimated ? 'actual charging cost' : stats.unloggedSessionCount === stats.sessionCount ? 'estimated' : 'partly estimated'})`,
              stats.savings >= 0
                ? `Savings  = RM ${stats.iceCost.toFixed(2)} − RM ${stats.totalCost.toFixed(2)} = RM ${stats.savings.toFixed(2)}`
                : `Extra    = RM ${stats.totalCost.toFixed(2)} − RM ${stats.iceCost.toFixed(2)} = RM ${Math.abs(stats.savings).toFixed(2)}`,
            ]} C={C} />
          </View>
        </>
      ) : (
        <EmptyCard icon="cash" title="No vehicle selected"
          hint="Add your vehicle to estimate distance driven and compare EV charging cost against equivalent RON95 petrol expenses." />
      )}

      {/* ── CO2 ───────────────────────────────────────────────────────── */}
      <SectionHeader title="Environmental impact" />
      {stats.totalDistKm ? (
        <>
          <View style={s.cardRow}>
            <StatCard label="CO₂ avoided" value={stats.co2Saved.toFixed(1)} unit="kg"
              formula={`ICE ${stats.iceCo2.toFixed(1)} kg − grid ${stats.evCo2.toFixed(1)} kg`} accent />
            <StatCard label="Trees equivalent" value={stats.treesEquiv.toFixed(1)} unit="trees/yr"
              formula={`${stats.co2Saved.toFixed(1)} ÷ ${TREE_CO2_KG_PER_YEAR} kg/tree`} />
          </View>
          {stats.distanceIsEstimated && <EstimateTag text="Based on estimated distance. Log trip km for exact figures." C={C} />}
          <Workings lines={[
            `ICE CO₂ = ${Math.round(stats.totalDistKm)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × ${PETROL_CO2_KG_PER_LITRE} kg/L = ${stats.iceCo2.toFixed(1)} kg`,
            `EV CO₂  = ${stats.totalKwh.toFixed(1)} kWh × ${MY_GRID_CO2_KG_PER_KWH} kg/kWh = ${stats.evCo2.toFixed(1)} kg`,
            `Avoided  = ${stats.iceCo2.toFixed(1)} − ${stats.evCo2.toFixed(1)} = ${stats.co2Saved.toFixed(1)} kg CO₂`,
          ]} C={C} onPage />
        </>
      ) : (
        <EmptyCard icon="cloud" title="No vehicle selected"
          hint="Add your vehicle to calculate CO₂ avoided versus driving a petrol car." />
      )}

      {/* ── Battery Health ────────────────────────────────────────────── */}
      {stats.batteryHealth != null && (
        <>
          <SectionHeader title="Battery health" />
          <View style={[s.card, { backgroundColor: cardBg(C) }]}>
            <EstimateTag text="Estimate only — real SoH requires OBD-II or manufacturer app" C={C} />
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={[s.rowLabel, { color: C.text }]}>Estimated state of health</Text>
                <Text style={[s.rowNote, { color: C.textSub }]}>{`100% − (${stats.vehicleAgeYears} yr × ${BATTERY_DEGRADATION_PCT_PER_YEAR}%/yr)`}</Text>
                <Text style={[s.rowNote, { color: C.textSub }]}>Source: Geotab fleet study, 6,300 EVs (2021)</Text>
              </View>
              <Value v={`${stats.batteryHealth}%`} color={C.text} size={28} C={C} />
            </View>
            <Bar value={stats.batteryHealth} max={100} height={10}
              color={stats.batteryHealth > 90 ? fill : stats.batteryHealth > 80 ? C.yellow : C.red} C={C} />
          </View>
        </>
      )}

      {/* ── Session chart ──────────────────────────────────────────────── */}
      {stats.last7.length > 0 && (
        <>
          <SectionHeader title="Recent sessions" />
          <View style={[s.card, { backgroundColor: cardBg(C) }]}>
            <Text style={[s.rowNote, { color: C.textSub, marginTop: 0 }]}>kWh per session — last {stats.last7.length}</Text>
            <View style={s.chartBars}>
              {stats.last7.map((session, i) => {
                const isLatest = i === stats.last7.length - 1;
                return (
                  <View key={i} style={s.chartBarWrap}>
                    <Text style={[s.chartBarLabel, NUM, { color: isLatest ? C.text : C.textSub, fontWeight: isLatest ? '700' : '500' }]}>
                      {session.kwhAdded.toFixed(0)}
                    </Text>
                    <View style={s.chartBarInner}>
                      <View style={[s.chartBar, { height: Math.max((session.kwhAdded / stats.maxKwh) * 96, 6), backgroundColor: isLatest ? fill : C.slateGrey }]} />
                    </View>
                  </View>
                );
              })}
            </View>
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
    width: 76, height: 76, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  emptyFullTitle: { fontSize: 20, fontWeight: '800', marginBottom: 10 },
  emptyFullText:  { fontSize: 14, textAlign: 'center', lineHeight: 21, marginBottom: 28 },
  onboardingSteps: { width: '100%', gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 12, fontWeight: '700' },
  stepText: { fontSize: 14 },

  hero:      { borderRadius: 24, padding: 20 },
  heroTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  heroSub:   { fontSize: 12, marginTop: 2, marginBottom: 20 },
  meterRow:  { flexDirection: 'row', gap: 24 },
  hint:      { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12 },
  hintText:  { flex: 1, fontSize: 13 },

  cardRow: { flexDirection: 'row', gap: 12 },

  card:     { borderRadius: 20, padding: 18, gap: 14 },
  row:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowNote:  { fontSize: 11, lineHeight: 16, marginTop: 2 },

  legendRow:  { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:  { width: 8, height: 8, borderRadius: 4 },
  legendLabel:{ fontSize: 12 },

  regenRow:     { flexDirection: 'row', gap: 10 },
  regenCell:    { flex: 1, borderRadius: 14, padding: 14, gap: 3 },
  regenVal:     { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  regenLabel:   { fontSize: 12, fontWeight: '600' },
  regenFormula: { fontSize: 11, lineHeight: 15, marginTop: 2 },
  tips:     { gap: 8 },
  tipRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tipText:  { flex: 1, fontSize: 13, lineHeight: 18 },

  savingsTop:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  savingsLabel: { fontSize: 13, fontWeight: '600' },
  savingsAmount:{ fontSize: 40, fontWeight: '800', marginTop: 2, letterSpacing: -1 },
  pill:         { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  pillText:     { fontSize: 13, fontWeight: '700' },
  costCompare:  { gap: 10 },
  costBar:      { flexDirection: 'row', alignItems: 'center', gap: 10 },
  costBarLabel: { fontSize: 13, fontWeight: '700', width: 46 },
  costBarAmt:   { fontSize: 13, fontWeight: '700', width: 58, textAlign: 'right' },

  chartBars:     { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, height: 130 },
  chartBarWrap:  { flex: 1, maxWidth: 52, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' },
  chartBarInner: { justifyContent: 'flex-end', width: '100%' },
  chartBar:      { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  chartBarLabel: { fontSize: 12 },
});
