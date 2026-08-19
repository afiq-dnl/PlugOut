import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Switch, Linking,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { ConnectorType, EVVehicle } from '../../core/types';
import { uuidv4 } from '../../core/utils';
import { MALAYSIAN_EVS, EVBrand, EVModelSpec } from '../../core/data/malaysianEVs';
import { CONFIG } from '../../core/config';
import { AnalyticsScreen } from '../analytics/AnalyticsScreen';
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import type { ColorSet } from '../../theme/themes';

// ─── Vehicle picker modal ─────────────────────────────────────────────────────

type PickerStep = 'brand' | 'model' | 'details';
const CONNECTORS: ConnectorType[] = ['CCS', 'Type2', 'CHAdeMO'];

interface VehicleModalProps {
  visible: boolean;
  onClose: () => void;
  onSave?: (vehicle: EVVehicle, pct: number) => void;
  initialBatteryPct?: number;
}

function VehicleModal({ visible, onClose, onSave, initialBatteryPct }: VehicleModalProps) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);

  const setVehicle    = useStore(s => s.setVehicle);
  const setBatteryPct = useStore(s => s.setBatteryPct);

  const [step,    setStep]    = useState<PickerStep>('brand');
  const [brand,   setBrand]   = useState<EVBrand | null>(null);
  const [spec,    setSpec]    = useState<EVModelSpec | null>(null);
  const [year,    setYear]    = useState('');
  const [color,   setColor]   = useState('');
  const [pctStr,  setPctStr]  = useState(String(initialBatteryPct ?? 80));
  const [conns,   setConns]   = useState<ConnectorType[]>(['CCS']);
  const [saving,  setSaving]  = useState(false);

  function reset() {
    setStep('brand'); setBrand(null); setSpec(null);
    setYear(''); setColor(''); setPctStr(String(initialBatteryPct ?? 80)); setConns(['CCS']);
  }

  function handleClose() { reset(); onClose(); }

  function pickBrand(b: EVBrand) {
    setBrand(b);
    setSpec(null);
    setStep('model');
  }

  function pickModel(mdl: EVModelSpec) {
    setSpec(mdl);
    setYear(String(mdl.year));
    setConns([...mdl.connectors]);
    setStep('details');
  }

  function toggleConn(c: ConnectorType) {
    setConns(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]);
  }

  async function handleSave() {
    if (!brand || !spec) return;
    setSaving(true);
    try {
      const pct = Math.min(100, Math.max(0, parseFloat(pctStr) || 80));
      const vehicle: EVVehicle = {
        id:                     uuidv4(),
        make:                   brand.make,
        model:                  spec.model,
        year:                   parseInt(year, 10) || spec.year,
        color:                  color.trim() || undefined,
        batteryCapacityKwh:     spec.batteryKwh,
        rangeKm:                spec.rangeKm,
        efficiencyKwhPer100km:  Math.round((spec.batteryKwh / spec.rangeKm) * 100 * 10) / 10,
        maxChargeRateKw:        spec.maxChargeKw,
        connectorTypes:         conns.length ? conns : spec.connectors,
        lastChargedAt:          new Date().toISOString(),
      };
      if (onSave) {
        onSave(vehicle, pct);
      } else {
        setVehicle(vehicle);
        setBatteryPct(pct);
      }
      handleClose();
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    if (step === 'model')   { setStep('brand'); }
    if (step === 'details') { setStep('model'); }
  }

  const title = step === 'brand' ? 'Select Brand' : step === 'model' ? `${brand?.make} Models` : 'Confirm Details';
  const canGoBack = step !== 'brand';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <SafeAreaView style={m.root} edges={['top', 'bottom']}>

        {/* Header */}
        <View style={m.header}>
          {canGoBack ? (
            <TouchableOpacity onPress={handleBack} style={m.backBtn}>
              <MaterialCommunityIcons name="arrow-left" size={18} color={C.text} />
            </TouchableOpacity>
          ) : <View style={m.backBtn} />}
          <Text style={m.title}>{title}</Text>
          <TouchableOpacity onPress={handleClose} style={m.closeBtn}>
            <MaterialCommunityIcons name="close" size={18} color={C.text} />
          </TouchableOpacity>
        </View>

        {/* ── Step 1: Brand grid ── */}
        {step === 'brand' && (
          <ScrollView contentContainerStyle={m.brandGrid} showsVerticalScrollIndicator={false}>
            {MALAYSIAN_EVS.map(b => (
              <TouchableOpacity key={b.make} style={m.brandCard} onPress={() => pickBrand(b)} activeOpacity={0.75}>
                <View style={[m.brandDot, { backgroundColor: b.color + '33', borderColor: b.color + '55' }]}>
                  <Text style={[m.brandInitial, { color: b.color }]}>{b.make.slice(0, 3).toUpperCase()}</Text>
                </View>
                <Text style={m.brandName}>{b.make}</Text>
                <Text style={m.brandCount}>{b.models.length} model{b.models.length !== 1 ? 's' : ''}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* ── Step 2: Model list ── */}
        {step === 'model' && brand && (
          <ScrollView contentContainerStyle={m.modelList} showsVerticalScrollIndicator={false}>
            {brand.models.map(mdl => (
              <TouchableOpacity key={mdl.model} style={m.modelRow} onPress={() => pickModel(mdl)} activeOpacity={0.75}>
                <View style={{ flex: 1 }}>
                  <Text style={m.modelName}>{mdl.model}</Text>
                  <Text style={m.modelMeta}>{mdl.year} · {mdl.batteryKwh} kWh · {mdl.rangeKm} km range</Text>
                </View>
                <View style={m.modelBadge}>
                  <MaterialCommunityIcons name="lightning-bolt" size={11} color={C.accent} />
                  <Text style={m.modelBadgeTxt}>{mdl.maxChargeKw} kW</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} style={{ marginLeft: 8 }} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* ── Step 3: Details form ── */}
        {step === 'details' && brand && spec && (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={m.detailsContent} keyboardShouldPersistTaps="handled">

              <View style={[m.summaryChip, { borderColor: brand.color + '55', backgroundColor: brand.color + '18' }]}>
                <View style={[m.summaryDot, { backgroundColor: brand.color }]} />
                <Text style={[m.summaryText, { color: brand.color }]}>{brand.make} {spec.model}</Text>
                <TouchableOpacity onPress={() => setStep('brand')} style={m.changeBrandBtn}>
                  <Text style={m.changeBrandTxt}>Change</Text>
                </TouchableOpacity>
              </View>

              <View style={m.specsRow}>
                <View style={m.specBox}>
                  <Text style={m.specVal}>{spec.batteryKwh}</Text>
                  <Text style={m.specLabel}>kWh</Text>
                </View>
                <View style={m.specBox}>
                  <Text style={m.specVal}>{spec.rangeKm}</Text>
                  <Text style={m.specLabel}>km range</Text>
                </View>
                <View style={m.specBox}>
                  <Text style={m.specVal}>{spec.maxChargeKw}</Text>
                  <Text style={m.specLabel}>kW max</Text>
                </View>
              </View>

              <Text style={m.fieldGroupLabel}>Customise</Text>

              <View style={m.row}>
                <View style={{ flex: 1 }}>
                  <ModalField icon="calendar" placeholder="Year" value={year} onChange={setYear} keyboardType="number-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <ModalField icon="droplet" placeholder="Color (optional)" value={color} onChange={setColor} />
                </View>
              </View>

              <ModalField icon="percent" placeholder="Current battery % (e.g. 80)" value={pctStr} onChange={setPctStr} keyboardType="number-pad" />

              <Text style={m.fieldGroupLabel}>Connector Type(s)</Text>
              <View style={m.chips}>
                {CONNECTORS.map(c => (
                  <TouchableOpacity key={c} style={[m.chip, conns.includes(c) && m.chipActive]} onPress={() => toggleConn(c)}>
                    <Text style={[m.chipTxt, conns.includes(c) && m.chipTxtActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={m.saveBtn} onPress={handleSave} disabled={saving} activeOpacity={0.85}>
                {saving
                  ? <ActivityIndicator color={C.onAccent} size="small" />
                  : <><MaterialCommunityIcons name="check-circle" size={16} color={C.onAccent} /><Text style={m.saveBtnTxt}>Save Vehicle</Text></>}
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

// ─── Field helper (modal) ─────────────────────────────────────────────────────

function ModalField({
  icon, placeholder, value, onChange, keyboardType,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  placeholder: string; value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'number-pad';
}) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  return (
    <View style={m.inputWrap}>
      <MaterialCommunityIcons name={icon} size={15} color={C.textMuted} style={{ marginRight: 9 }} />
      <TextInput
        style={m.input} placeholder={placeholder} placeholderTextColor={C.textMuted}
        value={value} onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'} autoCapitalize="none"
      />
    </View>
  );
}

// ─── Modal styles factory ─────────────────────────────────────────────────────

function makeModalStyles(C: ColorSet) {
  return StyleSheet.create({
    root:       { flex: 1, backgroundColor: C.bg },
    header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border },
    title:      { fontSize: 16, fontWeight: '800', color: C.text },
    backBtn:    { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
    closeBtn:   { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },

    brandGrid:  { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 10 },
    brandCard:  { width: '30%', backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, alignItems: 'center', gap: 6 },
    brandDot:   { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    brandInitial:{ fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
    brandName:  { fontSize: 12, fontWeight: '700', color: C.text, textAlign: 'center' },
    brandCount: { fontSize: 10, color: C.textMuted, textAlign: 'center' },

    modelList:  { padding: 12, gap: 8 },
    modelRow:   { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14 },
    modelName:  { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 3 },
    modelMeta:  { fontSize: 12, color: C.textMuted },
    modelBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.accentDim, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
    modelBadgeTxt:{ fontSize: 11, fontWeight: '700', color: C.accent },

    detailsContent: { padding: 16, gap: 12 },
    summaryChip:    { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
    summaryDot:     { width: 8, height: 8, borderRadius: 4 },
    summaryText:    { flex: 1, fontSize: 14, fontWeight: '700' },
    changeBrandBtn: { paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 8 },
    changeBrandTxt: { fontSize: 12, fontWeight: '600', color: C.textMuted },

    specsRow:   { flexDirection: 'row', gap: 8 },
    specBox:    { flex: 1, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12, alignItems: 'center' },
    specVal:    { fontSize: 18, fontWeight: '800', color: C.text, marginBottom: 2 },
    specLabel:  { fontSize: 11, color: C.textMuted },

    fieldGroupLabel: { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1 },

    row:        { flexDirection: 'row', gap: 10 },
    inputWrap:  { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, height: 48 },
    input:      { flex: 1, fontSize: 14, color: C.text },
    chips:      { flexDirection: 'row', gap: 8 },
    chip:       { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    chipActive: { backgroundColor: C.accent, borderColor: C.accent },
    chipTxt:    { fontSize: 13, fontWeight: '600', color: C.textSub },
    chipTxtActive: { color: C.onAccent },
    saveBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.accent, borderRadius: 12, height: 50, marginTop: 8 },
    saveBtnTxt: { fontSize: 15, fontWeight: '700', color: C.onAccent },
  });
}

// ─── Fleet vehicle card (used when fleet.length > 1) ─────────────────────────

function FleetVehicleCard({
  v, batteryPct, isActive, onEdit, s: styles, C,
}: {
  v: EVVehicle;
  batteryPct: number;
  isActive: boolean;
  onEdit: (vehicle: EVVehicle) => void;
  s: ReturnType<typeof makeDashStyles>;
  C: ColorSet;
}) {
  return (
    <View style={styles.fleetCard}>
      <View style={styles.fleetCardRow}>
        <View style={styles.vehicleIconBox}>
          <MaterialCommunityIcons name="car-electric" size={18} color={C.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.vehicleLabel}>{v.make} {v.model}</Text>
          <Text style={styles.vehicleSub}>{v.year} · {v.batteryCapacityKwh} kWh · {v.rangeKm} km</Text>
        </View>
        <TouchableOpacity style={styles.editVehicleBtn} onPress={() => onEdit(v)}>
          <MaterialCommunityIcons name="pencil" size={14} color={C.textMuted} />
        </TouchableOpacity>
      </View>

      <View style={styles.fleetSpecsRow}>
        <View style={styles.fleetSpec}>
          <MaterialCommunityIcons name="lightning-bolt" size={13} color={C.accent} />
          <Text style={styles.fleetSpecTxt}>{v.maxChargeRateKw} kW max</Text>
        </View>
        <View style={styles.fleetSpec}>
          <MaterialCommunityIcons name="chip" size={13} color={C.textMuted} />
          <Text style={styles.fleetSpecTxt}>{v.connectorTypes.join(', ')}</Text>
        </View>
        <View style={styles.fleetSpec}>
          <MaterialCommunityIcons name="speedometer" size={13} color={C.textMuted} />
          <Text style={styles.fleetSpecTxt}>{v.efficiencyKwhPer100km} kWh/100km</Text>
        </View>
      </View>

      {isActive && (
        <View style={styles.fleetBatteryRow}>
          <Text style={styles.fleetBatteryLabel}>{batteryPct}% · ~{Math.round(v.rangeKm * batteryPct / 100)} km remaining</Text>
          <View style={styles.batteryBar}>
            <View style={[styles.batteryFill, { width: `${batteryPct}%` as any, backgroundColor: batteryPct > 20 ? C.accent : C.red }]} />
          </View>
        </View>
      )}
    </View>
  );
}

// ─── Dashboard screen ─────────────────────────────────────────────────────────

type ProfileTab = 'profile' | 'analytics';

export function DashboardScreen() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeDashStyles(C), [C]);

  const profile         = useStore(st => st.profile);
  const signOut         = useStore(st => st.signOut);
  const deleteAccount   = useStore(st => st.deleteAccount);
  const clearLocalData  = useStore(st => st.clearLocalData);
  const sessions      = useStore(st => st.chargingSessions);
  const vehicle    = useStore(st => st.vehicle);
  const fleet               = useStore(st => st.fleet);
  const batteryPct          = useStore(st => st.batteryPct);
  const vehicleBatteries    = useStore(st => st.vehicleBatteries);
  const setVehicleBattery   = useStore(st => st.setVehicleBattery);
  const themePref           = useStore(st => st.themePref);
  const setThemePref        = useStore(st => st.setThemePref);
  const setVehicle          = useStore(st => st.setVehicle);
  const updateFleetVehicle  = useStore(st => st.updateFleetVehicle);

  const [vehicleModalVisible,  setVehicleModalVisible]  = useState(false);
  const [fleetEditTarget,      setFleetEditTarget]      = useState<EVVehicle | null>(null);
  const [isDeletingAccount,    setIsDeletingAccount]    = useState(false);
  const [profileTab,           setProfileTab]           = useState<ProfileTab>('profile');

  const PROFILE_TABS: { key: ProfileTab; label: string }[] = [
    { key: 'profile',   label: 'Profile' },
    { key: 'analytics', label: 'Analytics' },
  ];

  // Derived from store — keeps Profile tab in sync with whatever vehicle is active
  const activeFleetIdx = React.useMemo(() => {
    if (!vehicle || fleet.length === 0) return 0;
    const idx = fleet.findIndex(v => v.make === vehicle.make && v.model === vehicle.model);
    return idx >= 0 ? idx : 0;
  }, [fleet, vehicle]);

  const singleVehicleBatt = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct)
    : batteryPct;

  const totalKwh  = sessions.reduce((acc, r) => acc + r.kwhAdded, 0);
  const totalCost = sessions.reduce((acc, r) => acc + (r.cost ?? 0), 0);
  const co2Saved  = totalKwh * CONFIG.EMISSIONS.MY_GRID_CO2_KG_PER_KWH;

  const initials = profile?.name
    ?.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() ?? '?';

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  function handleSignOut() {
    Alert.alert('Sign out', 'This will clear your profile from this device. Your data is safely stored in the cloud.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete account',
      'This will permanently delete your account and all your data. You will not be able to sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you sure?',
              'This action cannot be undone. All your vehicles, charging history, and forum activity will be erased.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete my account',
                  style: 'destructive',
                  onPress: async () => {
                    setIsDeletingAccount(true);
                    try {
                      await deleteAccount();
                    } catch (err: any) {
                      setIsDeletingAccount(false);
                      const msg = err?.message ?? JSON.stringify(err);
                      Alert.alert('Error', msg);
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }

  function handleClearLocalData() {
    Alert.alert(
      'Clear local data',
      'This will erase your search history, saved battery levels, theme preference, and driving profile from this device. Your account and cloud data are not affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await clearLocalData();
            Alert.alert('Done', 'Local data has been cleared.');
          },
        },
      ],
    );
  }

  const SubTabBar = (
    <View style={s.subTabBar}>
      {PROFILE_TABS.map(t => (
        <TouchableOpacity
          key={t.key}
          style={[s.subTab, profileTab === t.key && s.subTabActive]}
          onPress={() => setProfileTab(t.key)}
          activeOpacity={0.8}
        >
          <Text style={[s.subTabTxt, profileTab === t.key && s.subTabTxtActive]}>{t.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  if (profileTab === 'analytics') {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        {SubTabBar}
        <AnalyticsScreen />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {SubTabBar}
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Profile card */}
        <View style={s.profileCard}>
          <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{profile?.name}</Text>
            <Text style={s.profileEmail}>{profile?.email}</Text>
            <Text style={s.profileJoined}>Member since {joinedDate}</Text>
          </View>
          <TouchableOpacity style={s.signOutBtn} onPress={handleSignOut}>
            <MaterialCommunityIcons name="logout" size={15} color={C.red} />
          </TouchableOpacity>
        </View>

        {/* Vehicle / Fleet section */}
        {fleet.length > 1 ? (
          <View style={s.fleetSection}>
            {/* Sub-tab pill strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.fleetTabRow}
              contentContainerStyle={s.fleetTabRowContent}
            >
              {fleet.map((v, i) => (
                <TouchableOpacity
                  key={v.id}
                  style={[s.fleetTab, activeFleetIdx === i && s.fleetTabActive]}
                  onPress={() => setVehicle(fleet[i])}
                  activeOpacity={0.75}
                >
                  <Text style={[s.fleetTabTxt, activeFleetIdx === i && s.fleetTabTxtActive]} numberOfLines={1}>
                    {v.make} {v.model}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {/* Fleet vehicle detail card */}
            <FleetVehicleCard
              v={fleet[activeFleetIdx]}
              batteryPct={vehicleBatteries[`${fleet[activeFleetIdx].make}:${fleet[activeFleetIdx].model}`] ?? batteryPct}
              isActive={true}
              onEdit={(v) => setFleetEditTarget(v)}
              s={s}
              C={C}
            />
          </View>
        ) : vehicle ? (
          <View style={s.vehicleCard}>
            <View style={s.vehicleIconBox}>
              <MaterialCommunityIcons name="battery-charging" size={18} color={C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.vehicleLabel}>{vehicle.make} {vehicle.model}</Text>
              <Text style={s.vehicleSub}>{singleVehicleBatt}% · ~{Math.round(vehicle.rangeKm * singleVehicleBatt / 100)} km range</Text>
            </View>
            <View style={s.batteryBar}>
              <View style={[s.batteryFill, { width: `${singleVehicleBatt}%` as any, backgroundColor: singleVehicleBatt > 20 ? C.accent : C.red }]} />
            </View>
            <TouchableOpacity style={s.editVehicleBtn} onPress={() => setVehicleModalVisible(true)}>
              <MaterialCommunityIcons name="pencil" size={14} color={C.textMuted} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicleCard} onPress={() => setVehicleModalVisible(true)} activeOpacity={0.75}>
            <MaterialCommunityIcons name="plus-circle" size={18} color={C.accent} />
            <Text style={s.noVehicleText}>Add your vehicle</Text>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>
        )}

        {/* Settings */}
        <Text style={s.sectionTitle}>Settings</Text>
        <View style={s.settingsCard}>
          <View style={s.settingsRow}>
            <View style={s.settingsRowLeft}>
              <MaterialCommunityIcons name="moon-waning-crescent" size={16} color={C.textSub} />
              <Text style={s.settingsLabel}>Dark Mode</Text>
            </View>
            <Switch
              value={themePref === 'dark'}
              onValueChange={v => setThemePref(v ? 'dark' : 'light')}
              trackColor={{ false: C.border, true: C.accent }}
              thumbColor="#fff"
              ios_backgroundColor={C.border}
            />
          </View>
          <View style={s.settingsDivider} />
          <TouchableOpacity
            style={s.settingsRow}
            onPress={() => Linking.openURL('https://plugout.app')}
            activeOpacity={0.7}
          >
            <View style={s.settingsRowLeft}>
              <MaterialCommunityIcons name="headset" size={16} color={C.textSub} />
              <Text style={s.settingsLabel}>Contact Us</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
          </TouchableOpacity>
          <View style={s.settingsDivider} />
          <TouchableOpacity
            style={s.settingsRow}
            onPress={handleClearLocalData}
            activeOpacity={0.7}
          >
            <View style={s.settingsRowLeft}>
              <MaterialCommunityIcons name="broom" size={16} color={C.textSub} />
              <Text style={s.settingsLabel}>Clear Local Data</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
          </TouchableOpacity>
          <View style={s.settingsDivider} />
          <TouchableOpacity
            style={s.settingsRow}
            onPress={handleDeleteAccount}
            activeOpacity={0.7}
            disabled={isDeletingAccount}
          >
            <View style={s.settingsRowLeft}>
              {isDeletingAccount
                ? <ActivityIndicator size="small" color={C.red} />
                : <MaterialCommunityIcons name="delete-outline" size={16} color={C.red} />}
              <Text style={[s.settingsLabel, { color: C.red }]}>
                {isDeletingAccount ? 'Deleting account…' : 'Delete Account'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Lifetime stats */}
        <Text style={s.sectionTitle}>Lifetime Stats</Text>
        <View style={s.statsGrid}>
          {[
            { icon: 'lightning-bolt',   label: undefined,   color: C.accent,   val: sessions.length > 0 ? totalKwh.toFixed(1)          : '—', unit: 'kWh charged' },
            { icon: undefined, label: 'RM',      color: C.blue,    val: sessions.length > 0 ? `RM ${totalCost.toFixed(2)}`  : '—', unit: 'total spent' },
            { icon: 'clock', label: undefined,   color: C.yellow,  val: sessions.length > 0 ? String(sessions.length)       : '—', unit: 'sessions' },
            { icon: 'leaf',  label: undefined,   color: C.textSub, val: sessions.length > 0 ? `${co2Saved.toFixed(1)} kg`   : '—', unit: 'CO₂ saved' },
          ].map(stat => (
            <View key={stat.unit} style={[s.statCard, { borderColor: stat.color + '30', backgroundColor: stat.color + '0a' }]}>
              {stat.label
                ? <Text style={[s.statIconLabel, { color: stat.color }]}>{stat.label}</Text>
                : <MaterialCommunityIcons name={stat.icon as any} size={16} color={stat.color} style={{ marginBottom: 8 }} />}
              <Text style={s.statValue}>{stat.val}</Text>
              <Text style={s.statUnit}>{stat.unit}</Text>
            </View>
          ))}
        </View>

        {/* Charging history */}
        <Text style={s.sectionTitle}>Charging History</Text>
        {sessions.length === 0 ? (
          <View style={s.emptyBox}>
            <MaterialCommunityIcons name="flash-off" size={32} color={C.textMuted} style={{ marginBottom: 12 }} />
            <Text style={s.emptyText}>No sessions yet</Text>
            <Text style={s.emptySub}>Navigate to a charger and check in to log sessions here.</Text>
          </View>
        ) : (
          sessions.map(sess => (
            <View key={sess.id} style={s.sessionCard}>
              <View style={s.sessionLeft}>
                <View style={s.sessionIcon}><MaterialCommunityIcons name="lightning-bolt" size={14} color={C.accent} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.sessionName} numberOfLines={1}>{sess.chargerName}</Text>
                  <Text style={s.sessionDetail}>
                    {sess.kwhAdded.toFixed(1)} kWh · {sess.connectorType} · {new Date(sess.startTime).toLocaleDateString('en-MY', { day: '2-digit', month: 'short' })}
                  </Text>
                </View>
              </View>
              <Text style={s.sessionCost}>{sess.cost ? `RM ${sess.cost.toFixed(2)}` : '—'}</Text>
            </View>
          ))
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      <VehicleModal
        visible={vehicleModalVisible || fleetEditTarget !== null}
        onClose={() => { setVehicleModalVisible(false); setFleetEditTarget(null); }}
        initialBatteryPct={fleetEditTarget
          ? (vehicleBatteries[`${fleetEditTarget.make}:${fleetEditTarget.model}`] ?? batteryPct)
          : batteryPct}
        onSave={fleetEditTarget ? (vehicle, pct) => {
          updateFleetVehicle(fleetEditTarget.id, { ...vehicle, id: fleetEditTarget.id });
          setVehicleBattery(`${vehicle.make}:${vehicle.model}`, pct);
          setFleetEditTarget(null);
        } : undefined}
      />
    </SafeAreaView>
  );
}

// ─── Dashboard styles factory ─────────────────────────────────────────────────

function makeDashStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:    { flex: 1, backgroundColor: C.bg },
    scroll:  { flex: 1 },
    content: { padding: S.lg, paddingBottom: S['5xl'] },

    subTabBar:       { flexDirection: 'row', paddingHorizontal: S.lg, paddingVertical: S.sm, gap: S.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
    subTab:          { paddingVertical: S.sm - 1, paddingHorizontal: S.lg, borderRadius: R.full, borderWidth: 1, borderColor: C.border },
    subTabActive:    { backgroundColor: C.accent, borderColor: C.accent },
    subTabTxt:       { ...T.label, color: C.textSub },
    subTabTxtActive: { color: C.onAccent },

    profileCard:   { backgroundColor: C.card, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, borderWidth: 1, borderColor: C.border },
    avatar:        { width: 52, height: 52, borderRadius: 26, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    avatarText:    { fontSize: 18, fontWeight: '800', color: C.onAccent },
    profileName:   { fontSize: 16, fontWeight: '700', color: C.text, marginBottom: 2 },
    profileEmail:  { fontSize: 12, color: C.textMuted, marginBottom: 2 },
    profileJoined: { fontSize: 11, color: C.textMuted },
    signOutBtn:    { width: 36, height: 36, borderRadius: 10, backgroundColor: C.red + '15', borderWidth: 1, borderColor: C.red + '25', alignItems: 'center', justifyContent: 'center' },

    vehicleCard:    { backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24, borderWidth: 1, borderColor: C.border },
    vehicleIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
    vehicleLabel:   { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 2 },
    vehicleSub:     { fontSize: 11, color: C.textMuted },
    batteryBar:     { width: 60, height: 8, borderRadius: 4, backgroundColor: C.surface, overflow: 'hidden' },
    batteryFill:    { height: '100%', borderRadius: 4 },
    editVehicleBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },

    noVehicleCard:  { backgroundColor: C.card, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24, borderWidth: 1, borderColor: C.accentMuted },
    noVehicleText:  { fontSize: 14, fontWeight: '600', color: C.text },

    sectionTitle: { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 12 },

    settingsCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingHorizontal: 16, marginBottom: 24 },
    settingsRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
    settingsRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    settingsLabel:   { fontSize: 14, fontWeight: '600', color: C.text },
    settingsDivider: { height: 1, backgroundColor: C.border, marginHorizontal: -16 },

    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
    statCard:      { width: '47%', borderRadius: 14, padding: 16, borderWidth: 1 },
    statValue:     { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
    statUnit:      { fontSize: 11, color: C.textMuted },
    statIconLabel: { fontSize: 15, fontWeight: '800', marginBottom: 8 },

    emptyBox:  { alignItems: 'center', paddingVertical: 48, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border },
    emptyText: { fontSize: 15, fontWeight: '700', color: C.textMuted, marginBottom: 6 },
    emptySub:  { fontSize: 12, color: C.textMuted, textAlign: 'center', paddingHorizontal: 24, lineHeight: 18 },

    sessionCard:   { backgroundColor: C.card, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, borderWidth: 1, borderColor: C.border },
    sessionLeft:   { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, marginRight: 8 },
    sessionIcon:   { width: 34, height: 34, borderRadius: 9, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
    sessionName:   { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 2 },
    sessionDetail: { fontSize: 11, color: C.textMuted },
    sessionCost:   { fontSize: 14, fontWeight: '700', color: C.accent },

    // Fleet sub-tabs
    fleetSection:      { marginBottom: 24 },
    fleetTabRow:       { marginBottom: 10 },
    fleetTabRowContent:{ flexDirection: 'row', gap: 8, paddingBottom: 2 },
    fleetTab:          { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    fleetTabActive:    { backgroundColor: C.accent, borderColor: C.accent },
    fleetTabTxt:       { fontSize: 13, fontWeight: '600', color: C.textSub },
    fleetTabTxtActive: { color: C.onAccent },

    fleetCard:         { backgroundColor: C.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.border },
    fleetCardRow:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
    fleetSpecsRow:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
    fleetSpec:         { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.surface, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
    fleetSpecTxt:      { fontSize: 11, fontWeight: '600', color: C.textSub },
    fleetBatteryRow:   { marginTop: 10, gap: 6 },
    fleetBatteryLabel: { fontSize: 11, color: C.textMuted },
  });
}
