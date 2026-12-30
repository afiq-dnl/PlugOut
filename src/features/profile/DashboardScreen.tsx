// My car: the car and its battery, charges, costs, and the account settings behind them.
import React, { useState } from 'react';
import { Alert, Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ChargingSession, ConnectorType, EVVehicle } from '../../core/types';
import { uuidv4, haversineKm } from '../../core/utils';
import { MALAYSIAN_EVS, type EVBrand, type EVModelSpec } from '../../core/data/malaysianEVs';
import { BrandLogo } from '../../components/BrandLogo';
import {
  Bar, Box, Btn, Chip, CircleBtn, Field, H1, H3, List, Note, Page, Row, Sheet, Stats, Sub, TextLink, ToggleRow, TopBar, cardBg,
} from '../../components/ui/kit';
import { AnalyticsScreen } from '../analytics/AnalyticsScreen';
import { BrandPicker, ModelPicker } from './CarPicker';
import { BlockedPeople } from './BlockedPeople';
import { calcSmartRange } from '../../core/services/drivingTelemetry';
import { getCarImageUrl } from '../../core/utils/carImages';
import { kwhToPct } from '../../core/utils/evBatteryCapacity';
import { fitsCar, isRestricted, placeName } from '../../core/utils/chargers';
import { confirmDistance } from '../../core/utils/confirmDistance';
import { T, FontFamily } from '../../theme/typography';
import { DARK } from '../../theme/themes';
import type { AppTab } from '../../navigation/AppNavigator';
import { TERMS_AND_CONDITIONS } from '../../core/constants/termsAndConditions';
import { updateProfileName, updateEmail, requestPasswordReset } from '../../core/services/authService';

const PLUGS = ['CCS', 'Type2', 'CHAdeMO'] as const;
const plugName = (c: ConnectorType) => (c === 'Type2' ? 'Type 2' : c);
const PLACES = ['Home', 'Office', 'TNB EV Charger', 'Shell Recharge', 'Petron ChargEV'];

type View_ = 'car' | 'cars' | 'addCar' | 'costs' | 'log' | 'history' | 'settings' | 'profile' | 'delete' | 'terms' | 'blocked';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'long' });

/** Battery level picker: big number, slider, and one-percent steps. */
function BatteryPicker({ pct, setPct, rangeKm }: { pct: number; setPct: (n: number) => void; rangeKm: number }) {
  const C = useThemeColors();
  const color = pct > 20 ? C.accentFg : C.red;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <CircleBtn icon="minus" label="One percent less" size={52} bg={cardBg(C)} onPress={() => setPct(Math.max(0, pct - 1))} />
        <Text style={{ fontFamily: FontFamily.poppinsSemiBold, fontSize: 60, lineHeight: 76, letterSpacing: -1, color: C.text, fontVariant: ['tabular-nums'] }}>{pct}%</Text>
        <CircleBtn icon="plus" label="One percent more" size={52} bg={cardBg(C)} onPress={() => setPct(Math.min(100, pct + 1))} />
      </View>
      <Slider
        style={{ width: '100%', height: 44, marginTop: 8 }} minimumValue={0} maximumValue={100} step={1} value={pct}
        onValueChange={v => setPct(Math.round(v))} accessibilityLabel="Battery level"
        minimumTrackTintColor={color} maximumTrackTintColor={C === DARK ? '#3A3C3A' : '#D5D7D3'} thumbTintColor={color}
      />
      <Sub style={{ textAlign: 'center' }}>About {Math.round(rangeKm * pct / 100)} km</Sub>
    </View>
  );
}

function CarPhoto({ car }: { car: EVVehicle }) {
  const C = useThemeColors();
  const [failed, setFailed] = useState(false);
  const uri = getCarImageUrl(car.make, car.model);
  React.useEffect(() => { setFailed(false); }, [uri]);
  const brand = MALAYSIAN_EVS.find(b => b.make === car.make);
  const photo = !!uri && !failed;
  // The logo stays underneath, so the box is never empty while the photo loads.
  return (
    <View style={[s.photo, { backgroundColor: cardBg(C), height: photo ? 190 : 120 }]}>
      <BrandLogo make={car.make} color={brand?.color ?? C.accentFg} logoUrl={brand?.logoUrl} size={64} />
      {photo && <Image key={uri} source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} accessible accessibilityLabel={`${car.make} ${car.model}`} />}
    </View>
  );
}

function ChargeRow({ c }: { c: ChargingSession }) {
  const C = useThemeColors();
  return (
    <Row title={c.chargerName} titleLines={1} sub={`${day(c.startTime)}, ${plugName(c.connectorType)}`} right={
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[T.titleSm, { color: C.text, fontVariant: ['tabular-nums'] }]}>{+c.kwhAdded.toFixed(1)} kWh</Text>
        <Sub>{c.cost != null ? `RM ${c.cost.toFixed(2)}` : 'No cost'}</Sub>
      </View>
    } />
  );
}

/** Brand, model, then the details that differ from car to car. */
function AddCar({ onDone, onBack }: { onDone: (v: EVVehicle, pct: number) => void; onBack: () => void }) {
  const [brand, setBrand] = useState<EVBrand | null>(null);
  const [spec, setSpec]   = useState<EVModelSpec | null>(null);
  const [year, setYear]   = useState('');
  const [color, setColor] = useState('');
  const [pct, setPct]     = useState(80);
  const [plugs, setPlugs] = useState<ConnectorType[]>([]);

  if (!brand) return <BrandPicker onPick={setBrand} onBack={onBack} inTabs />;
  if (!spec) return (
    <ModelPicker brand={brand} onBack={() => setBrand(null)} inTabs
      onPick={m => { setSpec(m); setYear(String(m.year)); setPlugs([...m.connectors]); }} />
  );
  const back = () => setSpec(null);
  return (
    <Page onBack={back} inTabs footer={
      <Btn label="Add this car" onPress={() => onDone({
        id: uuidv4(), make: brand.make, model: spec.model, year: parseInt(year, 10) || spec.year, color: color.trim() || undefined,
        batteryCapacityKwh: spec.batteryKwh, rangeKm: spec.rangeKm,
        efficiencyKwhPer100km: Math.round((spec.batteryKwh / spec.rangeKm) * 1000) / 10,
        maxChargeRateKw: spec.maxChargeKw, connectorTypes: plugs.length ? plugs : spec.connectors, lastChargedAt: new Date().toISOString(),
      }, pct)} />
    }>
      <TopBar onBack={back} />
      <H1 style={{ marginBottom: 18 }}>{brand.make} {spec.model}</H1>
      <Stats items={[{ value: `${spec.batteryKwh} kWh`, label: 'battery' }, { value: `${spec.rangeKm} km`, label: 'range' }, { value: `${spec.maxChargeKw} kW`, label: 'top speed' }]} />
      <H3 style={{ marginTop: 24, marginBottom: 8 }}>Battery right now</H3>
      <BatteryPicker pct={pct} setPct={setPct} rangeKm={spec.rangeKm} />
      <H3 style={{ marginTop: 22, marginBottom: 10 }}>Plugs it takes</H3>
      <View style={s.chips}>
        {PLUGS.map(p => <Chip key={p} label={plugName(p)} on={plugs.includes(p)} onPress={() => setPlugs(v => v.includes(p) ? v.filter(x => x !== p) : [...v, p])} />)}
      </View>
      <View style={{ gap: 10, marginTop: 22 }}>
        <Field label="Year" value={year} onChange={setYear} keyboardType="number-pad" maxLength={4} />
        <Field label="Colour (optional)" value={color} onChange={setColor} placeholder="White" />
      </View>
    </Page>
  );
}

export function DashboardScreen({ switchTab }: { switchTab: (tab: AppTab) => void }) {
  const C = useThemeColors();

  const profile              = useStore(st => st.profile);
  const setProfile           = useStore(st => st.setProfile);
  const signOut              = useStore(st => st.signOut);
  const deleteAccount        = useStore(st => st.deleteAccount);
  const clearLocalData       = useStore(st => st.clearLocalData);
  const sessions             = useStore(st => st.chargingSessions);
  const vehicle              = useStore(st => st.vehicle);
  const fleet                = useStore(st => st.fleet);
  const batteryPct           = useStore(st => st.batteryPct);
  const vehicleBatteries     = useStore(st => st.vehicleBatteries);
  const setVehicleBattery    = useStore(st => st.setVehicleBattery);
  const setBatteryPct        = useStore(st => st.setBatteryPct);
  const themePref            = useStore(st => st.themePref);
  const setThemePref         = useStore(st => st.setThemePref);
  const setVehicle           = useStore(st => st.setVehicle);
  const addFleetVehicle      = useStore(st => st.addFleetVehicle);
  const removeFleetVehicle   = useStore(st => st.removeFleetVehicle);
  const driverProfile        = useStore(st => st.driverProfile);
  const nearbyChargers       = useStore(st => st.nearbyChargers);
  const userLocation         = useStore(st => st.userLocation);
  const setPendingNavTarget  = useStore(st => st.setPendingNavTarget);
  const setPendingNavCharger = useStore(st => st.setPendingNavCharger);

  const addChargingSession = useStore(st => st.addChargingSession);

  // Pages opened on top of My car, oldest first.
  const [stack, setStack] = useState<View_[]>(['car']);
  const view = stack[stack.length - 1];
  const go = (v: View_, replace?: boolean) => setStack(st => [...(replace ? st.slice(0, -1) : st).filter(x => x !== v), v]);
  const back = () => setStack(st => (st.length > 1 ? st.slice(0, -1) : st));

  const [battTarget,        setBattTarget]        = useState<EVVehicle | null>(null);
  const [battPct,           setBattPct]           = useState(80);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [editName,          setEditName]          = useState('');
  const [editEmail,         setEditEmail]         = useState('');
  const [editSaving,        setEditSaving]        = useState(false);
  const [editMsg,           setEditMsg]           = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwResetSent,       setPwResetSent]       = useState(false);
  const [pwResetLoading,    setPwResetLoading]    = useState(false);

  const effectiveBatteryPct = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct)
    : batteryPct;
  const estRangeKm = vehicle
    ? driverProfile.tripsRecorded > 0
      ? calcSmartRange(effectiveBatteryPct, vehicle.rangeKm, driverProfile)
      : Math.round(vehicle.rangeKm * effectiveBatteryPct / 100)
    : 0;

  // The nearest working charger open to the public that this car can plug into, as a route on the map.
  function handleFindCharger() {
    if (userLocation) {
      const nearest = nearbyChargers
        .filter(c => c.status !== 'offline' && !isRestricted(c) && fitsCar(c, vehicle) !== false)
        .map(c => ({ c, km: haversineKm(userLocation, c.coordinates) }))
        .sort((a, b) => a.km - b.km)[0];
      if (nearest) {
        setPendingNavTarget({ label: placeName(nearest.c), coordinates: nearest.c.coordinates });
        setPendingNavCharger(nearest.c);
      }
    }
    switchTab('Navigation');
  }

  // Manual session log state
  const [manualName,          setManualName]          = useState('');
  const [manualKwh,           setManualKwh]           = useState('');
  const [manualCost,          setManualCost]          = useState('');
  const [manualConnector,     setManualConnector]     = useState<ConnectorType>('Type2');
  const [manualDist,          setManualDist]          = useState('');

  function handleSaveManualSession() {
    const kwh = parseFloat(manualKwh);
    if (!manualName.trim()) { Alert.alert('Where did you charge?', 'Add a name, like Home.'); return; }
    if (isNaN(kwh) || kwh <= 0) { Alert.alert('How much did you add?', 'Enter the energy in kWh.'); return; }
    const cost = parseFloat(manualCost);
    const dist = parseFloat(manualDist);
    confirmDistance(kwh, isNaN(dist) || dist <= 0 ? undefined : dist, vehicle?.efficiencyKwhPer100km,
      (km) => saveManualSession(kwh, isNaN(cost) ? undefined : cost, km));
  }

  function saveManualSession(kwh: number, cost?: number, distanceKm?: number) {
    addChargingSession({
      id:            uuidv4(),
      chargerId:     `manual-${Date.now()}`,
      chargerName:   manualName.trim(),
      startTime:     new Date().toISOString(),
      endTime:       new Date().toISOString(),
      kwhAdded:      kwh,
      cost,
      connectorType: manualConnector,
      distanceKm,
    });
    // Auto-compute battery % from kWh using vehicle capacity lookup
    if (vehicle && kwh > 0) {
      const key = `${vehicle.make}:${vehicle.model}`;
      const currentPct = vehicleBatteries[key] ?? batteryPct;
      const pctAdded = kwhToPct(kwh, vehicle.make, vehicle.model);
      const newPct = Math.min(100, currentPct + pctAdded);
      setVehicleBattery(key, newPct);
      setBatteryPct(newPct);
    }
    setManualName(''); setManualKwh(''); setManualCost(''); setManualDist(''); setManualConnector('Type2');
    go('history', true);
  }

  function getBattPct(v: EVVehicle) {
    return vehicleBatteries[`${v.make}:${v.model}`] ?? (v.id === vehicle?.id ? batteryPct : 80);
  }

  function handleSetBattery(v: EVVehicle, pct: number) {
    const key = `${v.make}:${v.model}`;
    setVehicleBattery(key, pct);
    if (vehicle?.make === v.make && vehicle?.model === v.model) setBatteryPct(pct);
  }

  function handleRemoveVehicle(v: EVVehicle) {
    Alert.alert(
      'Remove this car?',
      `${v.make} ${v.model} will be taken off your account. Your charges stay.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => removeFleetVehicle(v.id) },
      ],
    );
  }

  function handleSignOut() {
    Alert.alert('Sign out?', 'Your car and charges stay in your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  }

  // The delete page is the first confirmation, this is the second.
  function handleDeleteAccount() {
    Alert.alert("Delete your account?", "This can't be undone.", [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          setIsDeletingAccount(true);
          try {
            await deleteAccount();
          } catch (err: any) {
            Alert.alert("Couldn't delete your account", err?.message ?? 'Check your connection and try again.');
          } finally {
            setIsDeletingAccount(false);
          }
        },
      },
    ]);
  }

  function handleClearLocalData() {
    Alert.alert(
      'Clear data on this phone?',
      'This removes recent places, battery levels, appearance and what the app learned about your driving. Your account, cars and charges stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearLocalData();
              Alert.alert('Cleared', 'Recent places and battery levels are gone from this phone.');
            } catch {
              Alert.alert("Couldn't clear it", 'Try again.');
            }
          },
        },
      ],
    );
  }

  function openBattery(v: EVVehicle) {
    setBattPct(Math.round(getBattPct(v)));
    setBattTarget(v);
  }

  function openProfile() {
    setEditName(profile?.name ?? '');
    setEditEmail(profile?.email ?? '');
    setEditMsg(null);
    setPwResetSent(false);
    go('profile');
  }

  async function handleSaveProfile() {
        if (!profile) return;
        const trimName  = editName.trim();
        const trimEmail = editEmail.trim().toLowerCase();
        if (!trimName)  { setEditMsg({ type: 'err', text: 'Enter your name.' }); return; }
        if (!trimEmail) { setEditMsg({ type: 'err', text: 'Enter your email.' }); return; }
        setEditSaving(true);
        setEditMsg(null);
        try {
          if (trimName !== profile.name) {
            await updateProfileName(profile.id!, trimName);
            setProfile({ ...profile, name: trimName });
          }
          if (trimEmail !== profile.email) {
            await updateEmail(trimEmail);
            setEditMsg({ type: 'ok', text: 'We sent a link to ' + trimEmail + '. Open it to finish changing your email.' });
          } else {
            setEditMsg({ type: 'ok', text: 'Saved.' });
          }
        } catch (e: any) {
          setEditMsg({ type: 'err', text: e?.message ?? "That didn't save. Check your connection and try again." });
        } finally {
          setEditSaving(false);
        }
  }

  async function handlePasswordReset() {
    if (!profile?.email) return;
    setPwResetLoading(true);
    try {
      await requestPasswordReset(profile.email);
      setPwResetSent(true);
    } catch (e: any) {
      setEditMsg({ type: 'err', text: e?.message ?? "We couldn't send the link. Try again." });
    } finally {
      setPwResetLoading(false);
    }
  }

  const charges = React.useMemo(() => [...sessions].sort((a, b) => b.startTime.localeCompare(a.startTime)), [sessions]);
  const months = React.useMemo(() => {
    const out: { name: string; items: ChargingSession[] }[] = [];
    for (const c of charges) {
      const d = new Date(c.startTime);
      const name = d.toLocaleDateString('en-MY', d.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
      if (out[out.length - 1]?.name === name) out[out.length - 1].items.push(c); else out.push({ name, items: [c] });
    }
    return out;
  }, [charges]);
  const totalKwh  = sessions.reduce((a, r) => a + r.kwhAdded, 0);
  const totalCost = sessions.reduce((a, r) => a + (r.cost ?? 0), 0);
  const initial = (profile?.name?.trim()[0] ?? 'P').toUpperCase();

  const batterySheet = (
    <Sheet visible={battTarget !== null} onClose={() => setBattTarget(null)} title="Battery right now"
      footer={<Btn label="Save" onPress={() => { if (battTarget) handleSetBattery(battTarget, battPct); setBattTarget(null); }} />}>
      <Sub style={{ marginBottom: 14 }}>{battTarget ? `${battTarget.make} ${battTarget.model}` : ''}</Sub>
      <BatteryPicker pct={battPct} setPct={setBattPct} rangeKm={battTarget?.rangeKm ?? 0} />
    </Sheet>
  );

  if (view === 'costs') return <AnalyticsScreen onBack={back} onLog={() => go('log')} />;

  if (view === 'addCar') return (
    <AddCar onBack={back} onDone={(v, pct) => {
      addFleetVehicle(v, pct);
      setVehicle(v);
      setBatteryPct(pct);
      setStack(['car']);
    }} />
  );

  if (view === 'log') return (
    <Page key="log" onBack={back} inTabs footer={<Btn label="Save charge" onPress={handleSaveManualSession} />}>
      <TopBar onBack={back} close />
      <H1 style={{ marginBottom: 18 }}>Log a charge</H1>
      <Field label="Where" value={manualName} onChange={setManualName} placeholder="Home" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, marginVertical: 10 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {PLACES.map(p => <Chip key={p} label={p} on={manualName === p} onPress={() => setManualName(p)} />)}
      </ScrollView>
      <View style={{ gap: 10 }}>
        <Field label="Energy added" value={manualKwh} onChange={setManualKwh} unit="kWh" keyboardType="decimal-pad" placeholder="0" />
        <Field label="Cost (optional)" value={manualCost} onChange={setManualCost} prefix="RM" keyboardType="decimal-pad" placeholder="0" />
        <Field label="Distance since your last charge (optional)" value={manualDist} onChange={setManualDist} unit="km" keyboardType="decimal-pad" placeholder="0" />
      </View>
      <H3 style={{ marginTop: 20, marginBottom: 10 }}>Plug</H3>
      <View style={s.chips}>{PLUGS.map(p => <Chip key={p} label={plugName(p)} on={manualConnector === p} onPress={() => setManualConnector(p)} />)}</View>
      {vehicle && <Sub style={{ marginTop: 18 }}>Saving this also raises your battery level by the energy you added.</Sub>}
    </Page>
  );

  if (view === 'history') return (
    <Page key="history" onBack={back} inTabs>
      <TopBar onBack={back} right={<CircleBtn icon="plus" label="Log a charge" onPress={() => go('log')} />} />
      <H1 style={{ marginBottom: 18 }}>Charges</H1>
      {charges.length === 0 ? <Sub lead>Nothing logged yet. Tap the plus to add your first charge.</Sub> : (
        <>
          <Stats items={[{ value: `${Math.round(totalKwh)} kWh`, label: 'in total' }, { value: String(charges.length), label: charges.length === 1 ? 'charge' : 'charges' }, { value: `RM ${totalCost.toFixed(0)}`, label: 'logged' }]} />
          {months.map(m => (
            <View key={m.name} style={{ marginTop: 26 }}>
              <H3>{m.name}</H3>
              <List>{m.items.map(c => <ChargeRow key={c.id} c={c} />)}</List>
            </View>
          ))}
        </>
      )}
    </Page>
  );

  if (view === 'cars') return (
    <Page key="cars" onBack={back} inTabs footer={<Btn kind="quiet" icon="plus" label="Add a car" onPress={() => go('addCar')} />}>
      <TopBar onBack={back} />
      <H1>My cars</H1>
      <Sub style={{ marginTop: 6, marginBottom: 10 }}>Tap the car you're driving today.</Sub>
      <List>
        {fleet.map(v => {
          const on = vehicle?.id === v.id;
          return (
            <Row key={v.id} icon={on ? 'check-circle' : 'circle-outline'} title={`${v.make} ${v.model}`} titleLines={1}
              sub={on || vehicleBatteries[`${v.make}:${v.model}`] != null ? `${Math.round(getBattPct(v))}%, about ${Math.round(v.rangeKm * getBattPct(v) / 100)} km` : 'Battery level not set'}
              selected={on} onPress={() => setVehicle(v)}
              actions={<View style={{ flexDirection: 'row', gap: 8 }}>
                <CircleBtn icon="battery-charging" label={`Battery level of ${v.model}`} size={42} onPress={() => openBattery(v)} />
                <CircleBtn icon="delete-outline" label={`Remove ${v.model}`} size={42} onPress={() => handleRemoveVehicle(v)} />
              </View>} />
          );
        })}
      </List>
      {fleet.length === 0 && <Sub lead>No cars yet.</Sub>}
      {batterySheet}
    </Page>
  );

  if (view === 'settings') return (
    <Page key="settings" onBack={back} inTabs>
      <TopBar onBack={back} />
      <H1>Settings</H1>
      <TouchableOpacity onPress={openProfile} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Edit your profile" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18, marginBottom: 18 }}>
        <View style={[s.avatar, { backgroundColor: C.accent }]}><Text style={[T.displaySm, { color: C.onAccent }]}>{initial}</Text></View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[T.titleMd, { color: C.text }]}>{profile?.name}</Text>
          <Sub lines={1}>{profile?.email}</Sub>
        </View>
        <Text style={[T.label, { fontSize: 15, color: C.text }]}>Edit</Text>
      </TouchableOpacity>
      <View style={{ gap: 14 }}>
        <List boxed>
          <Row icon="car-side" title="My cars" right={String(fleet.length)} chevron onPress={() => go('cars')} />
          <ToggleRow icon="weather-night" title="Dark mode" value={themePref === 'dark'} onChange={v => setThemePref(v ? 'dark' : 'light')} />
          <Row icon="account-cancel-outline" title="Blocked people" chevron onPress={() => go('blocked')} />
        </List>
        <List boxed>
          <Row icon="help-circle-outline" title="Help and contact" sub="info@plugout.app" chevron onPress={() => Linking.openURL('https://plugout.app/#contact')} />
          <Row icon="file-document-outline" title="Terms" chevron onPress={() => go('terms')} />
          <Row icon="shield-lock-outline" title="Privacy policy" chevron onPress={() => Linking.openURL('https://plugout.app/privacy.html')} />
        </List>
        <List boxed>
          <Row icon="broom" title="Clear data on this phone" onPress={handleClearLocalData} />
          <Row icon="logout" title="Sign out" onPress={handleSignOut} />
          <Row icon="delete-outline" title="Delete account" danger onPress={() => go('delete')} />
        </List>
      </View>
    </Page>
  );

  if (view === 'blocked') return <BlockedPeople key="blocked" onBack={back} />;

  if (view === 'terms') return (
    <Page key="terms" onBack={back} inTabs>
      <TopBar onBack={back} />
      <H1 style={{ marginBottom: 14 }}>Terms</H1>
      <Sub>{TERMS_AND_CONDITIONS}</Sub>
    </Page>
  );

  if (view === 'profile') return (
    <Page key="profile" onBack={back} inTabs footer={<Btn label="Save" loading={editSaving} onPress={handleSaveProfile} />}>
      <TopBar onBack={back} />
      <H1 style={{ marginBottom: 20 }}>Your profile</H1>
      <View style={{ gap: 10 }}>
        <Field label="Name" value={editName} onChange={setEditName} autoCapitalize="words" textContentType="name" />
        <Field label="Email" value={editEmail} onChange={setEditEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      </View>
      {editMsg && <Note text={editMsg.text} ok={editMsg.type === 'ok'} />}
      <Sub style={{ marginTop: 14 }}>Other drivers see your name on your posts. They never see your email.</Sub>
      <List style={{ marginTop: 14 }}>
        <Row icon="lock-outline" title={pwResetSent ? 'Check your email' : 'Change password'} busy={pwResetLoading} chevron={!pwResetSent}
          sub={pwResetSent ? `We sent a link to ${profile?.email}.` : "We'll email you a link."} onPress={pwResetSent ? undefined : handlePasswordReset} />
      </List>
    </Page>
  );

  if (view === 'delete') return (
    <Page key="delete" onBack={isDeletingAccount ? undefined : back} inTabs footer={<>
      <Btn kind="white" label="Sign out instead" disabled={isDeletingAccount} onPress={handleSignOut} />
      <Btn kind="danger" label="Delete my account" loading={isDeletingAccount} onPress={handleDeleteAccount} />
    </>}>
      <TopBar onBack={isDeletingAccount ? undefined : back} />
      <H1>Delete your account?</H1>
      <Sub lead style={{ marginTop: 10, marginBottom: 10 }}>This can't be undone. You'll lose:</Sub>
      <List>
        <Row icon="car-side" title={fleet.length > 1 ? 'Your cars and their battery levels' : 'Your car and its battery level'} />
        <Row icon="flash-outline" title={charges.length === 1 ? '1 saved charge' : `${charges.length} saved charges`} />
        <Row icon="forum-outline" title="Your posts and replies" />
      </List>
      <Box style={{ marginTop: 18 }}>
        <View style={{ flex: 1 }}><H3>Just need a break?</H3><Sub>Sign out instead. Everything will be here when you come back.</Sub></View>
      </Box>
    </Page>
  );

  return (
    <Page key="car" inTabs>
      <TopBar right={<CircleBtn icon="cog-outline" label="Settings" onPress={() => go('settings')} />} />
      <H1 style={{ marginTop: -62, marginBottom: 26, marginRight: 60 }}>My car</H1>
      {vehicle ? (
        <>
          <CarPhoto car={vehicle} />
          <TouchableOpacity onPress={() => openBattery(vehicle)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`${vehicle.make} ${vehicle.model}, battery ${Math.round(effectiveBatteryPct)} percent. Tap to change`} style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[T.titleLg, { color: C.text }]}>{vehicle.make} {vehicle.model}</Text>
                <Sub>Tap to change the battery level</Sub>
              </View>
              <Text style={{ fontFamily: FontFamily.poppinsSemiBold, fontSize: 38, lineHeight: 48, letterSpacing: -0.8, color: C.text, fontVariant: ['tabular-nums'] }}>{Math.round(effectiveBatteryPct)}%</Text>
            </View>
            <Bar pct={effectiveBatteryPct} style={{ marginTop: 10 }} />
          </TouchableOpacity>
          <Text style={[T.bodyLg, { color: C.text, marginTop: 12 }]}>About {estRangeKm} km before it's empty</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Btn label="Log a charge" icon="plus" style={{ flex: 1.25 }} onPress={() => go('log')} />
            <Btn label="Costs" kind="quiet" style={{ flex: 1 }} onPress={() => go('costs')} />
          </View>
          <List style={{ marginTop: 14 }}>
            <Row icon="lightning-bolt" title="Drive to the nearest charger" sub="One that fits your car" chevron onPress={handleFindCharger} />
            <Row icon="car-side" title={fleet.length > 1 ? 'Switch or add a car' : 'Add another car'} chevron onPress={() => go('cars')} />
          </List>
        </>
      ) : (
        <>
          <Sub lead>Add your car to see chargers that fit it, how far you can go and what it costs to run.</Sub>
          <Btn label="Add your car" icon="plus" style={{ marginTop: 18 }} onPress={() => go(fleet.length ? 'cars' : 'addCar')} />
          <Btn label="Log a charge" kind="quiet" style={{ marginTop: 10 }} onPress={() => go('log')} />
        </>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 }}>
        <Text style={[T.titleMd, { color: C.text }]}>Charges</Text>
        {charges.length > 0 && <TextLink label="See all" onPress={() => go('history')} />}
      </View>
      {charges.length === 0
        ? <Sub style={{ marginTop: 6 }}>Your charges will show up here once you log one.</Sub>
        : <List>{charges.slice(0, 3).map(c => <ChargeRow key={c.id} c={c} />)}</List>}
      {batterySheet}
    </Page>
  );
}

const s = StyleSheet.create({
  photo:  { borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  chips:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatar: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
