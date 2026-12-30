// Costs and savings: what charging cost against a petrol car, and how each number was worked out.
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Bar, Btn, H1, H3, List, Note, Page, Row, Sub, TopBar } from '../../components/ui/kit';
import { EV_CONSTANTS } from '../../core/config';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { useStore } from '../../core/store';
import { computeDrivingStats } from '../../core/utils/evStats';
import { FontFamily, T } from '../../theme/typography';

const BATTERY_DEGRADATION_PCT_PER_YEAR = 2;
const BATTERY_HEALTH_FLOOR_PCT = 80;
// Used only for charges without a cost, and only when the driver has no logged cost of their own
// to average. Always described as an estimate on the page.
const DEFAULT_TARIFF_RM_PER_KWH = 0.50;

const rm = (v: number) => `RM ${Math.round(v).toLocaleString('en-MY')}`;

export function AnalyticsScreen({ onBack, onLog }: { onBack: () => void; onLog: () => void }) {
  const C        = useThemeColors();
  const vehicle  = useStore((s) => s.vehicle);
  const sessions = useStore((s) => s.chargingSessions);
  const [showHow, setShowHow] = useState(false);

  const stats = useMemo(() => {
    if (sessions.length === 0) return null;

    const {
      totalKwh, ratedKwhPerKm, actualKwhPerKm, totalDistKm, distanceIsEstimated,
      ignoredDistanceCount, iceCost, iceCo2, evCo2, co2AvoidedKg,
    } = computeDrivingStats(sessions, vehicle?.efficiencyKwhPer100km, EV_CONSTANTS);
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

    const vehicleAgeYears = vehicle?.year ? (new Date().getFullYear() - vehicle.year) : null;
    const batteryHealth = vehicleAgeYears != null
      ? Math.round(Math.max(100 - vehicleAgeYears * BATTERY_DEGRADATION_PCT_PER_YEAR, BATTERY_HEALTH_FLOOR_PCT))
      : null;

    const savings = iceCost != null ? iceCost - totalCost : null;

    return {
      totalKwh, totalCost, sessionCount, avgCostPerKwh,
      loggedKwh, loggedCost, tariffUsed, costIsEstimated, unloggedSessionCount,
      ignoredDistanceCount, distanceIsEstimated, totalDistKm,
      actualKwhPerKm, ratedKwhPerKm,
      batteryHealth,
      iceCost, savings,
      co2AvoidedKg, iceCo2, evCo2,
    };
  }, [sessions, vehicle]);

  if (!stats) return (
    <Page onBack={onBack} inTabs footer={<Btn label="Log a charge" icon="plus" onPress={onLog} />}>
      <TopBar onBack={onBack} />
      <H1>Costs and savings</H1>
      <Sub lead style={{ marginTop: 10 }}>Log a charge and you'll see what it costs to run your car, next to a petrol one.</Sub>
    </Page>
  );

  const charges = `${stats.sessionCount} ${stats.sessionCount === 1 ? 'charge' : 'charges'}`;
  const estimated = stats.costIsEstimated || stats.distanceIsEstimated;
  const compared = stats.iceCost != null && stats.savings != null;
  const most = Math.max(stats.iceCost ?? 0, stats.totalCost, 1);
  const right = (v: string) => <Text style={[T.titleSm, { color: C.text, fontVariant: ['tabular-nums'] }]}>{v}</Text>;

  return (
    <Page onBack={onBack} inTabs>
      <TopBar onBack={onBack} />
      <Sub lead>{!compared ? 'Spent on charging' : stats.savings! >= 0 ? 'Saved compared with petrol' : 'More than petrol would have cost'}</Sub>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: FontFamily.poppinsSemiBold, fontSize: 56, lineHeight: 70, letterSpacing: -1, color: C.text }}>
        {rm(compared ? Math.abs(stats.savings!) : stats.totalCost)}
      </Text>
      <Sub>{estimated ? 'Estimated from' : 'From'} {charges}</Sub>

      {compared ? (
        <View style={{ marginTop: 24, gap: 16 }}>
          {[{ name: 'Petrol car', v: stats.iceCost!, color: C.textMuted }, { name: vehicle ? `Your ${vehicle.model}` : 'Your car', v: stats.totalCost, color: undefined }].map(b => (
            <View key={b.name} accessible accessibilityLabel={`${b.name}: ${rm(b.v)}`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={[T.bodyLg, { color: C.text }]}>{b.name}</Text>{right(rm(b.v))}
              </View>
              <Bar pct={(b.v / most) * 100} height={14} color={b.color ?? C.accent} />
            </View>
          ))}
        </View>
      ) : <Sub style={{ marginTop: 14 }}>Add your car in My car to compare it with petrol.</Sub>}

      {stats.ignoredDistanceCount > 0 && (
        <Note style={{ marginTop: 20 }} text={`The km on ${stats.ignoredDistanceCount} ${stats.ignoredDistanceCount === 1 ? 'charge' : 'charges'} didn't match the energy added, so we left ${stats.ignoredDistanceCount === 1 ? 'it' : 'them'} out. Enter the distance since your last charge, not your odometer.`} />
      )}

      <List style={{ marginTop: 18 }}>
        <Row title="Energy used" right={right(`${stats.totalKwh.toFixed(0)} kWh`)} />
        {stats.avgCostPerKwh != null ? <Row title="Average price" right={right(`RM ${stats.avgCostPerKwh.toFixed(2)} per kWh`)} /> : null}
        {stats.totalDistKm ? <Row title="Distance" sub={stats.distanceIsEstimated ? 'Estimated' : undefined} right={right(`${Math.round(stats.totalDistKm)} km`)} /> : null}
        {stats.actualKwhPerKm != null
          ? <Row title="Your driving uses" sub={stats.ratedKwhPerKm ? `The maker says ${(stats.ratedKwhPerKm * 100).toFixed(1)}` : undefined} right={right(`${(stats.actualKwhPerKm * 100).toFixed(1)} kWh per 100 km`)} />
          : null}
        {stats.co2AvoidedKg != null ? <Row title="CO₂ avoided" sub="Estimated" right={right(`${Math.round(stats.co2AvoidedKg)} kg`)} /> : null}
        {stats.batteryHealth != null ? <Row title="Battery health" sub="Estimated from the car's age, not measured" right={right(`${stats.batteryHealth}%`)} /> : null}
      </List>

      <Btn kind="quiet" label={showHow ? 'Hide how we work this out' : 'How we work this out'} style={{ marginTop: 16 }} onPress={() => setShowHow(v => !v)} />
      {showHow && (
        <View style={{ marginTop: 16, gap: 14 }}>
          {([
            ['Charging', stats.costIsEstimated
              ? `${stats.loggedKwh > 0 ? `RM ${stats.loggedCost.toFixed(2)} you logged, plus ` : ''}${stats.unloggedSessionCount} ${stats.unloggedSessionCount === 1 ? 'charge' : 'charges'} without a cost, counted at RM ${stats.tariffUsed.toFixed(2)} per kWh${stats.avgCostPerKwh != null ? ' (your own average)' : ' (a typical price)'}.`
              : 'The costs you logged, added up.'],
            ['Distance', stats.distanceIsEstimated
              ? "Worked out from the energy you added and the maker's figures for your car. Add your km when you log a charge to make it exact."
              : 'The km you logged.'],
            ['Petrol car', `The same distance at ${EV_CONSTANTS.petrolLPer100Km} litres per 100 km and RM ${EV_CONSTANTS.petrolRmPerLitre.toFixed(2)} per litre.`],
            ['CO₂', `Petrol at ${EV_CONSTANTS.petrolCo2KgPerLitre} kg per litre, minus the power stations behind your electricity at ${EV_CONSTANTS.gridCo2KgPerKwh} kg per kWh.`],
            ['Battery health', `${BATTERY_DEGRADATION_PCT_PER_YEAR}% less for each year of age. A workshop can measure the real figure.`],
          ] as const).map(([h, body]) => <View key={h}><H3>{h}</H3><Sub>{body}</Sub></View>)}
        </View>
      )}
    </Page>
  );
}
