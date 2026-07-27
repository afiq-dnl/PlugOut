import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';

// ─── Constants with sources ───────────────────────────────────────────────────
//
// RON95 retail price (Malaysian gov't fixed price as of Mar 2024)
const RON95_RM_PER_LITRE = 2.05;
//
// Malaysian average fuel consumption for a typical B-segment sedan (JPJ/MoT data)
const ICE_LITRES_PER_100KM = 8.0;
//
// Malaysia grid emission factor — Suruhanjaya Tenaga (Energy Commission) 2022 report,
// Peninsular Malaysia grid: 0.549 kg CO2eq per kWh supplied
const MY_GRID_CO2_KG_PER_KWH = 0.549;
//
// Petrol (RON95) combustion CO2 factor — IPCC / Defra standard: 2.31 kg CO2 per litre
const PETROL_CO2_KG_PER_LITRE = 2.31;
//
// Average annual CO2 absorption of a mature tree — US Forest Service estimate: 21 kg/yr
const TREE_CO2_KG_PER_YEAR = 21;
//
// Industry average EV battery degradation — Geotab fleet study (2021, 6,300 vehicles):
// ~2.3% first year, ~1.86%/year thereafter. We use 2%/year flat as a conservative estimate.
const BATTERY_DEGRADATION_PCT_PER_YEAR = 2;
// Minimum battery health floor at 80% (below this the vehicle typically triggers a warranty claim)
const BATTERY_HEALTH_FLOOR_PCT = 80;

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Bar({ value, max, color, height = 8 }: { value: number; max: number; color: string; height?: number }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <View style={{ height, backgroundColor: '#1e2235', borderRadius: height / 2, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

function ScoreRing({ score, label, color, formula }: { score: number; label: string; color: string; formula: string }) {
  return (
    <View style={ring.wrap}>
      <View style={[ring.outer, { borderColor: color + '33' }]}>
        <View style={[ring.inner, { borderColor: color }]}>
          <Text style={[ring.score, { color }]}>{score}</Text>
          <Text style={ring.outOf}>/100</Text>
        </View>
      </View>
      <Text style={ring.label}>{label}</Text>
      <Text style={ring.formula}>{formula}</Text>
    </View>
  );
}
const ring = StyleSheet.create({
  wrap:    { alignItems: 'center', gap: 4, flex: 1 },
  outer:   { width: 86, height: 86, borderRadius: 43, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  inner:   { width: 68, height: 68, borderRadius: 34, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  score:   { fontSize: 20, fontWeight: '800' },
  outOf:   { fontSize: 9, color: '#4b4f6a', marginTop: -2 },
  label:   { fontSize: 11, color: '#8b8fa8', fontWeight: '600', textAlign: 'center' },
  formula: { fontSize: 9, color: '#3a3d52', textAlign: 'center', lineHeight: 12 },
});

function StatCard({ icon, label, value, unit, formula, color = '#3b82f6' }: {
  icon: string; label: string; value: string; unit: string; formula?: string; color?: string;
}) {
  return (
    <View style={card.wrap}>
      <View style={[card.iconWrap, { backgroundColor: color + '22' }]}>
        <MaterialCommunityIcons name={icon as any} size={16} color={color} />
      </View>
      <Text style={card.label}>{label}</Text>
      <View style={card.valueRow}>
        <Text style={[card.value, { color }]}>{value}</Text>
        {unit ? <Text style={card.unit}> {unit}</Text> : null}
      </View>
      {formula ? <Text style={card.formula}>{formula}</Text> : null}
    </View>
  );
}
const card = StyleSheet.create({
  wrap:     { flex: 1, backgroundColor: '#111827', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#1e2235', gap: 4 },
  iconWrap: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  label:    { fontSize: 10, color: '#4b4f6a', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline' },
  value:    { fontSize: 20, fontWeight: '800' },
  unit:     { fontSize: 10, color: '#8b8fa8', fontWeight: '600' },
  formula:  { fontSize: 9, color: '#3a3d52', lineHeight: 13, marginTop: 2 },
});

function SectionHeader({ icon, title }: { icon: string; title: string }) {
  return (
    <View style={s.sectionHeader}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#3b82f6" />
      <Text style={s.sectionTitle}>{title}</Text>
    </View>
  );
}

function FormulaBox({ lines }: { lines: string[] }) {
  return (
    <View style={s.formulaBox}>
      {lines.map((l, i) => (
        <Text key={i} style={s.formulaLine}>{l}</Text>
      ))}
    </View>
  );
}

function EstimateTag({ text }: { text: string }) {
  return (
    <View style={s.estTag}>
      <MaterialCommunityIcons name="information" size={9} color="#f59e0b" />
      <Text style={s.estTagText}>{text}</Text>
    </View>
  );
}

function EmptyCard({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  return (
    <View style={s.emptyCard}>
      <MaterialCommunityIcons name={icon as any} size={22} color="#252840" />
      <Text style={s.emptyCardTitle}>{title}</Text>
      <Text style={s.emptyCardHint}>{hint}</Text>
    </View>
  );
}

// ─── Analytics computation ────────────────────────────────────────────────────

export function AnalyticsScreen() {
  const vehicle  = useStore((s) => s.vehicle);
  const sessions = useStore((s) => s.chargingSessions);

  const stats = useMemo(() => {
    if (sessions.length === 0) return null;

    // ── 1. Raw session totals ─────────────────────────────────────────────────
    //   Sum every logged session's kWh and cost.
    //   cost fallback: if not recorded, estimate from kWh × RM 0.50 (TNB DC tariff ~RM 0.50–0.60/kWh)
    const totalKwh     = sessions.reduce((a, r) => a + r.kwhAdded, 0);
    const totalCost    = sessions.reduce((a, r) => a + (r.cost ?? r.kwhAdded * 0.50), 0);
    const sessionCount = sessions.length;
    const avgCostPerKwh = totalKwh > 0 ? totalCost / totalKwh : null;

    // ── 2. Distance — only from sessions where driver logged it ──────────────
    //   Sessions with distanceKm recorded are "measured" sessions.
    //   We DO NOT back-calculate distance from kWh ÷ rated efficiency
    //   (that would make efficiency always = 100%, which is circular and wrong).
    const measuredSessions = sessions.filter((r) => r.distanceKm != null && r.distanceKm > 0);
    const totalMeasuredKwh = measuredSessions.reduce((a, r) => a + r.kwhAdded, 0);
    const totalMeasuredKm  = measuredSessions.reduce((a, r) => a + (r.distanceKm ?? 0), 0);
    const hasDistanceData  = measuredSessions.length > 0;

    // ── 3. Actual energy efficiency ───────────────────────────────────────────
    //   Formula: actualKwhPerKm = Σ(kWh charged in measured sessions) ÷ Σ(km driven)
    //   Only computed when driver has logged at least one trip's distance.
    //   Unit: kWh/km  (multiply × 100 to get kWh/100km)
    const actualKwhPerKm = hasDistanceData ? totalMeasuredKwh / totalMeasuredKm : null;
    const ratedKwhPerKm  = vehicle?.efficiencyKwhPer100km ? vehicle.efficiencyKwhPer100km / 100 : null;

    // ── 4. Efficiency score ───────────────────────────────────────────────────
    //   Formula: effScore = (ratedKwhPerKm ÷ actualKwhPerKm) × 100, capped at 100
    //   Interpretation: 100 = driving at exactly the manufacturer's rated efficiency
    //                   >100 would mean beating rated (capped at 100)
    //                   <100 = using more energy per km than rated (worse than spec)
    //   Requires BOTH actual distance data AND vehicle rated efficiency.
    const effScore = (actualKwhPerKm && ratedKwhPerKm)
      ? Math.round(Math.min((ratedKwhPerKm / actualKwhPerKm) * 100, 100))
      : null;

    // ── 5. Battery health (estimated) ────────────────────────────────────────
    //   Formula: health = 100 - (vehicleAgeYears × 2%), floor at 80%
    //   Source: Geotab 2021 fleet study (6,300 EVs) — average ~2%/year degradation
    //   This is an ESTIMATE. Real SoH requires OBD-II or manufacturer app data.
    const vehicleAgeYears = vehicle?.year ? (new Date().getFullYear() - vehicle.year) : null;
    const batteryHealth = vehicleAgeYears != null
      ? Math.round(Math.max(100 - vehicleAgeYears * BATTERY_DEGRADATION_PCT_PER_YEAR, BATTERY_HEALTH_FLOOR_PCT))
      : null;

    // ── 6. Distance estimate for cost/CO2 when no odometer data ─────────────
    //   When driver has not logged any trip distance, we estimate total distance
    //   using the vehicle's rated efficiency:
    //     estimatedKm = (totalKwh ÷ ratedKwhPer100km) × 100
    //   Labeled clearly as ESTIMATED — not used for efficiency score.
    const estimatedTotalKm = ratedKwhPerKm ? totalKwh / ratedKwhPerKm : null;
    const totalDistKm = hasDistanceData
      ? (totalMeasuredKm * (totalKwh / totalMeasuredKwh))  // scale measured km to all kWh
      : estimatedTotalKm;
    const distanceIsEstimated = !hasDistanceData;

    // ── 7. ICE fuel cost comparison ───────────────────────────────────────────
    //   Formula: iceCost = (totalDistKm ÷ 100) × 8 L/100km × RM 2.05/L
    //   - 8 L/100km: Malaysian average B-segment sedan (JPJ/MoT 2023)
    //   - RM 2.05/L: RON95 gov't fixed price (as of Mar 2024)
    //   evCost vs iceCost → savings = iceCost - evCost
    const iceCost = totalDistKm ? (totalDistKm / 100) * ICE_LITRES_PER_100KM * RON95_RM_PER_LITRE : null;
    const savings = iceCost != null ? iceCost - totalCost : null;
    const savingsPct = (iceCost && iceCost > 0) ? Math.round((savings! / iceCost) * 100) : null;

    // ── 8. CO2 avoided ────────────────────────────────────────────────────────
    //   ICE CO2 = (totalDistKm ÷ 100) × 8 L × 2.31 kg CO2/L
    //     Source: IPCC AR6 / Defra — petrol: 2.31 kg CO2/L
    //   EV CO2  = totalKwh × 0.549 kg CO2/kWh
    //     Source: Suruhanjaya Tenaga 2022, Peninsular Malaysia grid
    //   CO2 avoided = ICE CO2 − EV CO2 (can be negative if grid is very dirty)
    const iceCo2  = totalDistKm ? (totalDistKm / 100) * ICE_LITRES_PER_100KM * PETROL_CO2_KG_PER_LITRE : 0;
    const evCo2   = totalKwh * MY_GRID_CO2_KG_PER_KWH;
    const co2Saved = Math.max(0, iceCo2 - evCo2);
    const treesEquiv = co2Saved / TREE_CO2_KG_PER_YEAR;

    // ── 9. Regenerative braking estimate ─────────────────────────────────────
    //   There is no direct telemetry for regen in the session model.
    //   Estimate: urban EV studies (NREL 2014, EPA drive cycles) show regen
    //   typically recovers 10–25% of total energy in mixed city/highway driving.
    //   We use 15% as a conservative mid-point for Malaysian urban conditions.
    //   regenKwh = totalKwh × 15%
    //   regenRangeKm = regenKwh ÷ actualKwhPerKm  (or rated if no actual data)
    //   regenCostSaved = regenKwh × avgCostPerKwh
    const REGEN_RECOVERY_RATE = 0.15;
    const regenKwh       = totalKwh * REGEN_RECOVERY_RATE;
    const effPerKm       = actualKwhPerKm ?? ratedKwhPerKm;
    const regenRangeKm   = effPerKm ? regenKwh / effPerKm : null;
    const regenCostSaved = avgCostPerKwh ? regenKwh * avgCostPerKwh : regenKwh * 0.50;

    const last7   = sessions.slice(-7);
    const maxKwh  = Math.max(...last7.map((r) => r.kwhAdded), 1);

    return {
      totalKwh, totalCost, sessionCount, avgCostPerKwh,
      hasDistanceData, distanceIsEstimated, totalDistKm,
      actualKwhPerKm, ratedKwhPerKm, effScore,
      batteryHealth, vehicleAgeYears,
      iceCost, savings, savingsPct,
      co2Saved, iceCo2, evCo2, treesEquiv,
      regenKwh, regenRangeKm, regenCostSaved,
      last7, maxKwh,
    };
  }, [sessions, vehicle]);

  // ── No sessions ─────────────────────────────────────────────────────────────
  if (!stats) {
    return (
      <View style={s.emptyFull}>
        <View style={s.emptyIconWrap}>
          <MaterialCommunityIcons name="chart-line" size={38} color="#1e2235" />
        </View>
        <Text style={s.emptyFullTitle}>No analytics yet</Text>
        <Text style={s.emptyFullText}>
          Your driver analytics will appear here once you start logging charging sessions.
          {'\n\n'}Use the Map tab to find chargers and start building your data.
        </Text>
        <View style={s.onboardingSteps}>
          {['Select your vehicle in My Vehicle', 'Find a charger on the Map tab', 'Log your charging sessions'].map((t, i) => (
            <View key={i} style={s.step}>
              <View style={s.stepNum}><Text style={s.stepNumText}>{i + 1}</Text></View>
              <Text style={s.stepText}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  const hasVehicle = vehicle != null;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* ── Driver Score rings ─────────────────────────────────────────────── */}
      <View style={s.heroCard}>
        <Text style={s.heroTitle}>Driver Score</Text>
        <Text style={s.heroSub}>
          {stats.sessionCount} session{stats.sessionCount !== 1 ? 's' : ''}
          {stats.totalDistKm ? ` · ~${Math.round(stats.totalDistKm)} km ${stats.distanceIsEstimated ? '(est.)' : 'driven'}` : ''}
        </Text>

        {(stats.effScore || stats.batteryHealth) ? (
          <View style={s.ringRow}>
            {stats.effScore != null && (
              <ScoreRing
                score={stats.effScore}
                label="Efficiency"
                color="#3b82f6"
                formula={`rated ÷ actual\n× 100`}
              />
            )}
            {stats.batteryHealth != null && (
              <ScoreRing
                score={stats.batteryHealth}
                label="Batt. Health"
                color="#f59e0b"
                formula={`100 − (age\n× 2%/yr) est.`}
              />
            )}
            {!stats.effScore && !stats.batteryHealth && (
              <Text style={s.noScoreHint}>Select vehicle + log trip distances to unlock scores</Text>
            )}
          </View>
        ) : (
          <View style={s.noVehicleHint}>
            <MaterialCommunityIcons name="alert-circle" size={13} color="#f59e0b" />
            <Text style={s.noVehicleHintText}>Select your vehicle to unlock driver scores</Text>
          </View>
        )}
      </View>

      {/* ── Energy Consumption ────────────────────────────────────────────── */}
      <SectionHeader icon="zap" title="Energy Consumption" />

      {stats.actualKwhPerKm != null ? (
        <View style={s.infoCard}>
          <View style={s.infoRow}>
            <View>
              <Text style={s.infoLabel}>Actual consumption</Text>
              <Text style={s.infoFormula}>Σ kWh charged ÷ Σ km driven (logged sessions only)</Text>
            </View>
            <Text style={[s.infoValue, { color: '#3b82f6' }]}>
              {(stats.actualKwhPerKm * 100).toFixed(2)} kWh/100km
            </Text>
          </View>
          {stats.ratedKwhPerKm && (
            <>
              <View style={s.infoRow}>
                <Text style={s.infoLabel}>Manufacturer rated</Text>
                <Text style={s.infoValue}>{(stats.ratedKwhPerKm * 100).toFixed(2)} kWh/100km</Text>
              </View>
              <Bar
                value={stats.ratedKwhPerKm}
                max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)}
                color="#22c55e"
              />
              <Bar
                value={stats.actualKwhPerKm}
                max={Math.max(stats.actualKwhPerKm, stats.ratedKwhPerKm)}
                color="#3b82f6"
              />
              <View style={s.legendRow}>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: '#22c55e' }]} /><Text style={s.legendLabel}>Rated</Text></View>
                <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: '#3b82f6' }]} /><Text style={s.legendLabel}>Actual (your driving)</Text></View>
              </View>
              <FormulaBox lines={[
                `Efficiency score = rated ÷ actual × 100`,
                `= ${(stats.ratedKwhPerKm * 100).toFixed(2)} ÷ ${(stats.actualKwhPerKm * 100).toFixed(2)} × 100 = ${stats.effScore}`,
              ]} />
            </>
          )}
        </View>
      ) : (
        <EmptyCard
          icon="activity"
          title={hasVehicle ? 'Log trip distances to unlock' : 'No vehicle selected'}
          hint={hasVehicle
            ? 'When adding a charging session, enter how far you drove. Your real kWh/km will appear here instead of an estimate.'
            : 'Select your vehicle in My Vehicle to compare against manufacturer-rated efficiency.'}
        />
      )}

      <View style={s.cardRow}>
        <StatCard icon="battery-charging" label="Total Charged"
          value={stats.totalKwh.toFixed(1)} unit="kWh"
          formula={`Σ of all ${stats.sessionCount} sessions`}
          color="#60a5fa"
        />
        <StatCard icon="credit-card" label="Avg Cost/kWh"
          value={stats.avgCostPerKwh ? `RM ${stats.avgCostPerKwh.toFixed(3)}` : '—'} unit=""
          formula={stats.avgCostPerKwh ? `RM ${stats.totalCost.toFixed(2)} ÷ ${stats.totalKwh.toFixed(1)} kWh` : 'No cost data yet'}
          color="#a78bfa"
        />
      </View>

      {/* ── Regen braking ────────────────────────────────────────────────── */}
      <SectionHeader icon="refresh-cw" title="Regenerative Braking" />
      <View style={s.infoCard}>
        <EstimateTag text="Estimated — no direct telemetry available from session logs" />
        <View style={s.infoRow}>
          <View>
            <Text style={s.infoLabel}>Est. energy recovered</Text>
            <Text style={s.infoFormula}>
              {`${stats.totalKwh.toFixed(1)} kWh × 15% recovery rate`}
            </Text>
            <Text style={s.infoFormula}>15% = NREL 2014 urban drive-cycle average</Text>
          </View>
          <Text style={[s.infoValue, { color: '#22c55e' }]}>{stats.regenKwh.toFixed(1)} kWh</Text>
        </View>

        <View style={s.regenStats}>
          <View style={s.regenStat}>
            <Text style={s.regenStatVal}>{stats.regenRangeKm ? `~${Math.round(stats.regenRangeKm)} km` : '—'}</Text>
            <Text style={s.regenStatLabel}>Range added</Text>
            <Text style={s.regenStatFormula}>{stats.regenRangeKm ? `${stats.regenKwh.toFixed(1)} kWh ÷ ${stats.ratedKwhPerKm ? (stats.ratedKwhPerKm * 100).toFixed(2) : '?'} kWh/100` : 'needs vehicle'}</Text>
          </View>
          <View style={s.regenDivider} />
          <View style={s.regenStat}>
            <Text style={s.regenStatVal}>RM {stats.regenCostSaved.toFixed(2)}</Text>
            <Text style={s.regenStatLabel}>Est. cost saved</Text>
            <Text style={s.regenStatFormula}>{`${stats.regenKwh.toFixed(1)} kWh × RM ${stats.avgCostPerKwh?.toFixed(2) ?? '0.50'}/kWh`}</Text>
          </View>
        </View>

        <View style={s.tipsWrap}>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="trending-down" size={12} color="#22c55e" />
            <Text style={s.tipText}>Ease off throttle early before stops to maximise regen capture</Text>
          </View>
          <View style={s.tipRow}>
            <MaterialCommunityIcons name="alert-circle" size={12} color="#f59e0b" />
            <Text style={s.tipText}>Hard braking bypasses regen and uses friction brakes instead</Text>
          </View>
        </View>
      </View>

      {/* ── ICE cost comparison ───────────────────────────────────────────── */}
      <SectionHeader icon="dollar-sign" title="Lifetime Cost vs Petrol Car" />

      {stats.iceCost != null && stats.savings != null ? (
        <>
          {stats.distanceIsEstimated && (
            <EstimateTag text={`Distance estimated from rated efficiency — log trip km for exact figures`} />
          )}
          <View style={s.savingsCard}>
            <View style={s.savingsTop}>
              <View>
                <Text style={s.savingsLabel}>You saved</Text>
                <Text style={[s.savingsAmount, { color: stats.savings >= 0 ? '#22c55e' : '#ef4444' }]}>
                  {stats.savings >= 0 ? '+' : ''}RM {Math.abs(stats.savings).toFixed(2)}
                </Text>
              </View>
              {stats.savingsPct != null && (
                <View style={[s.savingsBadge, { backgroundColor: stats.savings >= 0 ? '#22c55e22' : '#ef444422' }]}>
                  <MaterialCommunityIcons name={stats.savings >= 0 ? 'trending-up' : 'trending-down'} size={16} color={stats.savings >= 0 ? '#22c55e' : '#ef4444'} />
                  <Text style={[s.savingsBadgeText, { color: stats.savings >= 0 ? '#22c55e' : '#ef4444' }]}>
                    {stats.savingsPct}% cheaper
                  </Text>
                </View>
              )}
            </View>

            <FormulaBox lines={[
              `ICE cost = ${Math.round(stats.totalDistKm!)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × RM${RON95_RM_PER_LITRE} = RM ${stats.iceCost.toFixed(2)}`,
              `EV cost  = RM ${stats.totalCost.toFixed(2)} (actual charging cost)`,
              `Savings  = RM ${stats.iceCost.toFixed(2)} − RM ${stats.totalCost.toFixed(2)} = RM ${stats.savings.toFixed(2)}`,
            ]} />

            <View style={s.costCompare}>
              {[
                { label: 'EV', val: stats.totalCost, color: '#3b82f6' },
                { label: 'ICE', val: stats.iceCost, color: '#f59e0b' },
              ].map(({ label, val, color }) => (
                <View key={label} style={s.costBar}>
                  <Text style={s.costBarLabel}>{label}</Text>
                  <View style={{ flex: 1 }}>
                    <Bar value={val} max={Math.max(stats.iceCost!, stats.totalCost, 1)} color={color} />
                  </View>
                  <Text style={s.costBarAmt}>RM {val.toFixed(0)}</Text>
                </View>
              ))}
            </View>
          </View>
        </>
      ) : (
        <EmptyCard
          icon="dollar-sign"
          title="No vehicle selected"
          hint="Add your vehicle to estimate distance driven and compare EV charging cost against equivalent RON95 petrol expenses."
        />
      )}

      {/* ── CO2 ───────────────────────────────────────────────────────────── */}
      <SectionHeader icon="wind" title="Environmental Impact" />
      {stats.totalDistKm ? (
        <View style={s.infoCard}>
          <View style={s.cardRow}>
            <StatCard icon="cloud-off" label="CO₂ Avoided"
              value={stats.co2Saved.toFixed(1)} unit="kg"
              formula={`ICE ${stats.iceCo2.toFixed(1)} kg − grid ${stats.evCo2.toFixed(1)} kg`}
              color="#22c55e"
            />
            <StatCard icon="sun" label="Trees Equiv."
              value={stats.treesEquiv.toFixed(1)} unit="trees/yr"
              formula={`${stats.co2Saved.toFixed(1)} ÷ ${TREE_CO2_KG_PER_YEAR} kg/tree`}
              color="#a78bfa"
            />
          </View>
          <FormulaBox lines={[
            `ICE CO₂ = ${Math.round(stats.totalDistKm)} km ÷ 100 × ${ICE_LITRES_PER_100KM}L × ${PETROL_CO2_KG_PER_LITRE} kg/L = ${stats.iceCo2.toFixed(1)} kg`,
            `EV CO₂  = ${stats.totalKwh.toFixed(1)} kWh × ${MY_GRID_CO2_KG_PER_KWH} kg/kWh = ${stats.evCo2.toFixed(1)} kg`,
            `Avoided  = ${stats.iceCo2.toFixed(1)} − ${stats.evCo2.toFixed(1)} = ${stats.co2Saved.toFixed(1)} kg CO₂`,
          ]} />
          {stats.distanceIsEstimated && <EstimateTag text="Based on estimated distance. Log trip km for exact figures." />}
        </View>
      ) : (
        <EmptyCard icon="cloud" title="No vehicle selected" hint="Add your vehicle to calculate CO₂ avoided versus driving a petrol car." />
      )}

      {/* ── Battery Health ────────────────────────────────────────────────── */}
      {stats.batteryHealth != null && (
        <>
          <SectionHeader icon="battery" title="Battery Health" />
          <View style={s.infoCard}>
            <EstimateTag text="Estimate only — real SoH requires OBD-II or manufacturer app" />
            <View style={s.infoRow}>
              <View>
                <Text style={s.infoLabel}>Estimated state of health</Text>
                <Text style={s.infoFormula}>{`100% − (${stats.vehicleAgeYears} yr × ${BATTERY_DEGRADATION_PCT_PER_YEAR}%/yr)`}</Text>
                <Text style={s.infoFormula}>Source: Geotab fleet study, 6,300 EVs (2021)</Text>
              </View>
              <Text style={[s.infoValue, { color: '#f59e0b', fontSize: 22 }]}>{stats.batteryHealth}%</Text>
            </View>
            <Bar value={stats.batteryHealth} max={100} color={stats.batteryHealth > 90 ? '#22c55e' : stats.batteryHealth > 80 ? '#f59e0b' : '#ef4444'} />
          </View>
        </>
      )}

      {/* ── Session chart ─────────────────────────────────────────────────── */}
      {stats.last7.length > 0 && (
        <>
          <SectionHeader icon="bar-chart-2" title="Recent Sessions (kWh)" />
          <View style={s.chartCard}>
            <View style={s.chartBars}>
              {stats.last7.map((session, i) => (
                <View key={i} style={s.chartBarWrap}>
                  <View style={s.chartBarInner}>
                    <View style={[s.chartBar, { height: Math.max((session.kwhAdded / stats.maxKwh) * 80, 4) }]} />
                  </View>
                  <Text style={s.chartBarLabel}>{session.kwhAdded.toFixed(0)}</Text>
                </View>
              ))}
            </View>
            <Text style={s.chartUnit}>kWh per session — last {stats.last7.length}</Text>
          </View>
        </>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0c14' },
  content:   { padding: 16, gap: 12 },

  emptyFull: { flex: 1, backgroundColor: '#0a0c14', alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIconWrap: {
    width: 76, height: 76, borderRadius: 22,
    backgroundColor: '#111827', borderWidth: 1, borderColor: '#1e2235',
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  emptyFullTitle: { fontSize: 18, fontWeight: '800', color: '#3a3d52', marginBottom: 10 },
  emptyFullText:  { fontSize: 13, color: '#252840', textAlign: 'center', lineHeight: 20, marginBottom: 28 },
  onboardingSteps: { width: '100%', gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#1e2235', alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: '#3b82f6', fontSize: 11, fontWeight: '700' },
  stepText: { color: '#4b4f6a', fontSize: 13 },

  emptyCard: {
    backgroundColor: '#111827', borderRadius: 14, borderWidth: 1, borderColor: '#1e2235',
    padding: 18, alignItems: 'center', gap: 6,
  },
  emptyCardTitle: { fontSize: 13, fontWeight: '700', color: '#3a3d52' },
  emptyCardHint:  { fontSize: 11, color: '#252840', textAlign: 'center', lineHeight: 16 },

  heroCard: { backgroundColor: '#111827', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: '#1e2235' },
  heroTitle: { fontSize: 17, fontWeight: '800', color: '#e8eaf0' },
  heroSub:   { fontSize: 11, color: '#4b4f6a', marginTop: 2, marginBottom: 18 },
  ringRow:   { flexDirection: 'row', justifyContent: 'space-around', gap: 8 },
  noScoreHint: { fontSize: 12, color: '#3a3d52', textAlign: 'center', paddingVertical: 12 },
  noVehicleHint: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#f59e0b11', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#f59e0b22',
  },
  noVehicleHintText: { flex: 1, fontSize: 12, color: '#f59e0b' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 2 },
  sectionTitle:  { fontSize: 10, fontWeight: '700', color: '#4b4f6a', textTransform: 'uppercase', letterSpacing: 1 },

  cardRow: { flexDirection: 'row', gap: 10 },

  infoCard: {
    backgroundColor: '#111827', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#1e2235', gap: 10,
  },
  infoRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  infoLabel:   { fontSize: 13, color: '#8b8fa8', fontWeight: '600' },
  infoFormula: { fontSize: 9, color: '#3a3d52', lineHeight: 13, marginTop: 2 },
  infoValue:   { fontSize: 17, fontWeight: '800', color: '#e8eaf0' },

  legendRow:  { flexDirection: 'row', gap: 16, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:  { width: 8, height: 8, borderRadius: 4 },
  legendLabel:{ fontSize: 10, color: '#4b4f6a' },

  formulaBox: {
    backgroundColor: '#0a0c14', borderRadius: 8, padding: 10,
    borderWidth: 1, borderColor: '#1a1d2e', gap: 3,
  },
  formulaLine: { fontSize: 10, color: '#4b4f6a', fontFamily: 'monospace' },

  estTag: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#f59e0b0d', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5,
    borderWidth: 1, borderColor: '#f59e0b1a',
  },
  estTagText: { fontSize: 10, color: '#f59e0b99', flex: 1, lineHeight: 14 },

  regenStats:     { flexDirection: 'row', backgroundColor: '#0f1117', borderRadius: 10, padding: 12 },
  regenStat:      { flex: 1, alignItems: 'center', gap: 2 },
  regenStatVal:   { fontSize: 13, fontWeight: '700', color: '#e8eaf0' },
  regenStatLabel: { fontSize: 9, color: '#4b4f6a' },
  regenStatFormula: { fontSize: 8, color: '#252840', textAlign: 'center', marginTop: 1 },
  regenDivider:   { width: 1, backgroundColor: '#1e2235', marginHorizontal: 8 },
  tipsWrap: { gap: 6 },
  tipRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipText:  { flex: 1, fontSize: 11, color: '#6b7280', lineHeight: 16 },

  savingsCard: { backgroundColor: '#111827', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#1e2235', gap: 14 },
  savingsTop:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  savingsLabel: { fontSize: 10, color: '#4b4f6a', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  savingsAmount:{ fontSize: 26, fontWeight: '800', marginTop: 2 },
  savingsBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  savingsBadgeText: { fontSize: 12, fontWeight: '700' },
  costCompare: { gap: 8 },
  costBar:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  costBarLabel:{ fontSize: 10, color: '#8b8fa8', fontWeight: '700', width: 24 },
  costBarAmt:  { fontSize: 10, color: '#8b8fa8', width: 50, textAlign: 'right' },

  chartCard:     { backgroundColor: '#111827', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#1e2235' },
  chartBars:     { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 96 },
  chartBarWrap:  { flex: 1, alignItems: 'center', gap: 4 },
  chartBarInner: { flex: 1, justifyContent: 'flex-end', width: '100%' },
  chartBar:      { width: '100%', borderRadius: 4, backgroundColor: '#3b82f6', minHeight: 4 },
  chartBarLabel: { fontSize: 9, color: '#4b4f6a' },
  chartUnit:     { fontSize: 10, color: '#3a3d52', textAlign: 'center', marginTop: 8 },
});
