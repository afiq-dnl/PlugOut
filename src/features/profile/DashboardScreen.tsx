import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image,
  TouchableOpacity, Alert, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Switch, Linking,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { ConnectorType, EVVehicle } from '../../core/types';
import { uuidv4, haversineKm } from '../../core/utils';
import { MALAYSIAN_EVS, EVBrand, EVModelSpec } from '../../core/data/malaysianEVs';
import { BrandLogo } from '../../components/BrandLogo';
import { CONFIG } from '../../core/config';
import { AnalyticsScreen } from '../analytics/AnalyticsScreen';
import { calcSmartRange } from '../../core/services/drivingTelemetry';
import { getCarImageUrl, getBrandColor } from '../../core/utils/carImages';
import { kwhToPct } from '../../core/utils/evBatteryCapacity';
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import type { ColorSet } from '../../theme/themes';
import type { AppTab } from '../../navigation/AppNavigator';
import { TERMS_AND_CONDITIONS } from '../../core/constants/termsAndConditions';
import { updateProfileName, updateEmail, requestPasswordReset } from '../../core/services/authService';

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
    } catch {
      Alert.alert('Save failed', 'Could not save vehicle. Please try again.');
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
                <BrandLogo make={b.make} color={b.color} logoUrl={b.logoUrl} size={46} />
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
                  <MaterialCommunityIcons name="lightning-bolt" size={11} color={C.accentFg} />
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
                  <ModalField icon="water" placeholder="Color (optional)" value={color} onChange={setColor} />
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
    modelBadgeTxt:{ fontSize: 11, fontWeight: '700', color: C.accentFg },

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

// ─── Battery stepper bottom sheet ─────────────────────────────────────────────

function BatterySheet({
  visible, vehicle, currentPct, onClose, onSave,
}: {
  visible: boolean;
  vehicle: EVVehicle | null;
  currentPct: number;
  onClose: () => void;
  onSave: (pct: number) => void;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const [pct, setPct] = React.useState(currentPct);

  React.useEffect(() => { if (visible) setPct(currentPct); }, [visible, currentPct]);

  if (!vehicle) return null;

  const rangeKm = Math.round(vehicle.rangeKm * pct / 100);
  const barColor = pct > 20 ? C.accentFg : C.red;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={bs.overlay} activeOpacity={1} onPress={onClose} />
      <View style={[bs.sheet, { backgroundColor: C.card, borderColor: C.border, paddingBottom: Math.max(insets.bottom + 16, 40) }]}>
        <View style={bs.handle} />
        <Text style={[bs.vehicleName, { color: C.text }]}>{vehicle.make} {vehicle.model}</Text>
        <Text style={[bs.label, { color: C.textMuted }]}>Current battery level</Text>

        <View style={bs.stepperRow}>
          <TouchableOpacity
            style={[bs.stepBtn, { backgroundColor: C.surface, borderColor: C.border }]}
            onPress={() => setPct(p => Math.max(0, p - 1))}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="minus" size={22} color={C.text} />
          </TouchableOpacity>

          <View style={bs.pctBox}>
            <Text style={[bs.pctNum, { color: barColor }]}>{pct}</Text>
            <Text style={[bs.pctSymbol, { color: C.textMuted }]}>%</Text>
          </View>

          <TouchableOpacity
            style={[bs.stepBtn, { backgroundColor: C.surface, borderColor: C.border }]}
            onPress={() => setPct(p => Math.min(100, p + 1))}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="plus" size={22} color={C.text} />
          </TouchableOpacity>
        </View>

        <Slider
          style={bs.slider}
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={pct}
          onValueChange={(val) => setPct(Math.round(val))}
          minimumTrackTintColor={barColor}
          maximumTrackTintColor={C.surface}
          thumbTintColor={barColor}
        />
        <Text style={[bs.rangeHint, { color: C.textMuted }]}>~{rangeKm} km estimated range</Text>

        <TouchableOpacity
          style={[bs.saveBtn, { backgroundColor: C.accent }]}
          onPress={() => { onSave(pct); onClose(); }}
          activeOpacity={0.85}
        >
          <Text style={[bs.saveBtnTxt, { color: C.onAccent }]}>Update Battery</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const bs = StyleSheet.create({
  overlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:      { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, padding: 24, paddingBottom: 40, alignItems: 'center', gap: 12 },
  handle:     { width: 36, height: 4, borderRadius: 2, backgroundColor: '#555', marginBottom: 4 },
  vehicleName:{ fontSize: 17, fontWeight: '800' },
  label:      { fontSize: 12, fontWeight: '500', marginTop: -4 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: 8 },
  stepBtn:    { width: 52, height: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pctBox:     { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  pctNum:     { fontSize: 64, fontWeight: '800', lineHeight: 72 },
  pctSymbol:  { fontSize: 24, fontWeight: '700', paddingBottom: 10 },
  slider:     { width: '100%', height: 40 },
  rangeHint:  { fontSize: 12 },
  saveBtn:    { width: '100%', height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  saveBtnTxt: { fontSize: 15, fontWeight: '700' },
});

// ─── Fleet vehicle row ────────────────────────────────────────────────────────

function FleetRow({
  v, battPct, isActive, onSetActive, onEditBattery, onRemove, C,
}: {
  v: EVVehicle;
  battPct: number;
  isActive: boolean;
  onSetActive: () => void;
  onEditBattery: () => void;
  onRemove: () => void;
  C: ColorSet;
}) {
  const barColor = battPct > 20 ? C.accentFg : C.red;
  const nameColor = isActive ? C.text : C.textMuted;
  const battColor = isActive ? C.textMuted : C.textMuted + '88';

  return (
    <TouchableOpacity
      style={[fr.row, { backgroundColor: C.card, borderColor: isActive ? C.accentFg : C.border }]}
      onPress={onSetActive}
      activeOpacity={0.8}
    >
      {/* Radio indicator */}
      <MaterialCommunityIcons
        name={isActive ? 'check-circle' : 'circle-outline'}
        size={20}
        color={isActive ? C.accentFg : C.textMuted + '66'}
      />

      {(() => {
        const brand = MALAYSIAN_EVS.find(b => b.make === v.make);
        return (
          <BrandLogo
            make={v.make}
            color={brand?.color ?? C.accentFg}
            logoUrl={brand?.logoUrl}
            size={38}
          />
        );
      })()}

      <View style={{ flex: 1 }}>
        <Text style={[fr.name, { color: nameColor }]}>{v.make} {v.model}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <View style={[fr.miniBar, { backgroundColor: C.surface }]}>
            <View style={[fr.miniBarFill, { width: `${battPct}%` as any, backgroundColor: isActive ? barColor : C.textMuted + '44' }]} />
          </View>
          <Text style={[fr.battTxt, { color: battColor }]}>{battPct}% · ~{Math.round(v.rangeKm * battPct / 100)} km</Text>
        </View>
      </View>

      <TouchableOpacity style={[fr.iconBtn, { backgroundColor: isActive ? C.accentDim : C.surface }]} onPress={onEditBattery} hitSlop={8}>
        <MaterialCommunityIcons name="battery-charging" size={15} color={isActive ? C.accentFg : C.textMuted} />
      </TouchableOpacity>
      <TouchableOpacity style={[fr.iconBtn, { backgroundColor: C.surface }]} onPress={onRemove} hitSlop={8}>
        <MaterialCommunityIcons name="trash-can-outline" size={15} color={C.textMuted} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const fr = StyleSheet.create({
  row:        { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1.5, padding: 14, marginBottom: 8 },
  iconBox:    { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name:       { fontSize: 14, fontWeight: '700' },
  miniBar:    { width: 60, height: 6, borderRadius: 3, overflow: 'hidden' },
  miniBarFill:{ height: '100%', borderRadius: 3 },
  battTxt:    { fontSize: 11 },
  iconBtn:    { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});


// ─── Dashboard screen ─────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function CarImage({ make, model, style }: { make: string; model: string; style: any }) {
  const [failed, setFailed] = useState(false);
  const brandColor = getBrandColor(make);
  const uri = getCarImageUrl(make, model);
  React.useEffect(() => { setFailed(false); }, [uri]);
  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: brandColor + '22' }]}>
      {!failed ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 18, fontFamily: FontFamily.poppinsBold, color: brandColor, letterSpacing: 2 }}>
            {make.slice(0, 3).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}

type ProfileTab = 'profile' | 'analytics';

export function DashboardScreen({ switchTab }: { switchTab: (tab: AppTab) => void }) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeDashStyles(C), [C]);
  const insets = useSafeAreaInsets();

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
  const setPendingNavFocus   = useStore(st => st.setPendingNavFocus);

  const addChargingSession = useStore(st => st.addChargingSession);

  const [vehicleModalVisible, setVehicleModalVisible] = useState(false);
  const [battSheetTarget,     setBattSheetTarget]     = useState<EVVehicle | null>(null);
  const [isDeletingAccount,   setIsDeletingAccount]   = useState(false);
  const [profileTab,          setProfileTab]          = useState<ProfileTab>('profile');
  const [notifVisible,        setNotifVisible]        = useState(false);
  const [tcVisible,           setTcVisible]           = useState(false);
  const [editProfileVisible,  setEditProfileVisible]  = useState(false);
  const [editName,            setEditName]            = useState('');
  const [editEmail,           setEditEmail]           = useState('');
  const [editSaving,          setEditSaving]          = useState(false);
  const [editMsg,             setEditMsg]             = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwResetSent,         setPwResetSent]         = useState(false);
  const [pwResetLoading,      setPwResetLoading]      = useState(false);

  // Vehicle dashboard (moved from Home tab)
  const effectiveBatteryPct = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct)
    : batteryPct;
  const estRangeKm = vehicle
    ? driverProfile.tripsRecorded > 0
      ? calcSmartRange(effectiveBatteryPct, vehicle.rangeKm, driverProfile)
      : Math.round(vehicle.rangeKm * effectiveBatteryPct / 100)
    : 0;
  const isSmartRange = vehicle !== null && driverProfile.tripsRecorded > 0;

  function handleFindCharger() {
    if (nearbyChargers.length > 0 && userLocation) {
      const sorted = [...nearbyChargers].sort((a, b) =>
        haversineKm(userLocation, a.coordinates) - haversineKm(userLocation, b.coordinates)
      );
      setPendingNavTarget({ label: sorted[0].name, coordinates: sorted[0].coordinates });
    }
    switchTab('Navigation');
  }

  const firstName = profile?.name?.split(' ')[0] ?? 'there';

  // Manual session log state
  const [manualLogVisible,    setManualLogVisible]    = useState(false);
  const [manualName,          setManualName]          = useState('');
  const [manualKwh,           setManualKwh]           = useState('');
  const [manualCost,          setManualCost]          = useState('');
  const [manualConnector,     setManualConnector]     = useState<ConnectorType>('Type2');
  const [manualDist,          setManualDist]          = useState('');

  function handleSaveManualSession() {
    const kwh = parseFloat(manualKwh);
    if (!manualName.trim()) { Alert.alert('Missing info', 'Please enter the charger or location name.'); return; }
    if (isNaN(kwh) || kwh <= 0) { Alert.alert('Missing info', 'Please enter the kWh added.'); return; }
    const cost = parseFloat(manualCost);
    const dist = parseFloat(manualDist);
    addChargingSession({
      id:            uuidv4(),
      chargerId:     `manual-${Date.now()}`,
      chargerName:   manualName.trim(),
      startTime:     new Date().toISOString(),
      endTime:       new Date().toISOString(),
      kwhAdded:      kwh,
      cost:          isNaN(cost) || manualCost === '' ? undefined : cost,
      connectorType: manualConnector,
      distanceKm:    isNaN(dist) || manualDist === '' ? undefined : dist,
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
    setManualLogVisible(false);
    setManualName(''); setManualKwh(''); setManualCost(''); setManualDist(''); setManualConnector('Type2');
    Alert.alert('Session logged!', 'Your charging session has been saved.');
  }

  const PROFILE_TABS: { key: ProfileTab; label: string }[] = [
    { key: 'profile',   label: 'Profile' },
    { key: 'analytics', label: 'Analytics' },
  ];

  function getBattPct(v: EVVehicle) {
    return vehicleBatteries[`${v.make}:${v.model}`] ?? batteryPct;
  }

  function handleSetBattery(v: EVVehicle, pct: number) {
    const key = `${v.make}:${v.model}`;
    setVehicleBattery(key, pct);
    if (vehicle?.make === v.make && vehicle?.model === v.model) setBatteryPct(pct);
  }

  function handleRemoveVehicle(v: EVVehicle) {
    Alert.alert(
      'Remove vehicle',
      `Remove ${v.make} ${v.model} from your fleet?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => removeFleetVehicle(v.id) },
      ],
    );
  }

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
                      const msg = err?.message ?? JSON.stringify(err);
                      Alert.alert('Error', msg);
                    } finally {
                      setIsDeletingAccount(false);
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
            try {
              await clearLocalData();
              Alert.alert('Done', 'Local data has been cleared.');
            } catch {
              Alert.alert('Error', 'Failed to clear data. Please try again.');
            }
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

        {/* Greeting */}
        <View style={s.greetRow}>
          <View>
            <Text style={s.greetSub}>{getGreeting()},</Text>
            <Text style={s.greetName}>{firstName}</Text>
          </View>
          <TouchableOpacity style={s.greetBell} onPress={() => setNotifVisible(true)} activeOpacity={0.75}>
            <MaterialCommunityIcons name="cog-outline" size={20} color={C.text} />
          </TouchableOpacity>
        </View>

        {/* Active vehicle card */}
        {vehicle ? (
          <View style={s.vehicleCard}>
            <View style={s.vehicleHero}>
              <CarImage make={vehicle.make} model={vehicle.model} style={StyleSheet.absoluteFill} />
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.75)']}
                style={s.heroOverlay}
              >
                <Text style={s.vehicleName} numberOfLines={1}>
                  {vehicle.color ? `${vehicle.color} ` : ''}{vehicle.make} {vehicle.model}
                </Text>
                <Text style={s.vehicleYear}>{vehicle.year}</Text>
              </LinearGradient>
            </View>
            <View style={s.vehicleBody}>
              <View style={s.battRow}>
                <Text style={s.battLbl}>Battery</Text>
                <Text style={s.batteryBig}>{effectiveBatteryPct}%</Text>
              </View>
              <View style={s.bar}>
                <View style={[s.barFill, {
                  width: `${effectiveBatteryPct}%` as any,
                  backgroundColor: effectiveBatteryPct > 20 ? C.accentFg : C.red,
                }]} />
              </View>
              <View style={s.rangeRow}>
                <Text style={s.rangeLabel}>{isSmartRange ? 'Smart range' : 'Est. range'}</Text>
                <Text style={s.rangeKm}>{estRangeKm} km</Text>
              </View>
            </View>
            <View style={s.vehicleFooter}>
              {(() => {
                const lastSession = sessions.length > 0
                  ? sessions.reduce((a, b) => (a.startTime > b.startTime ? a : b))
                  : null;
                const lastChargedVal = lastSession
                  ? new Date(lastSession.startTime).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })
                  : '—';
                const vehicleTotalKwh = sessions.reduce((sum, s) => sum + s.kwhAdded, 0);
                const totalKwhVal = sessions.length > 0 ? `${vehicleTotalKwh.toFixed(1)} kWh` : '—';
                return [
                  { label: 'Last charged',    icon: 'lightning-bolt'  as const, color: C.accentFg,    val: lastChargedVal },
                  { label: 'Total sessions',  icon: 'counter'                  as const, color: C.textMuted, val: sessions.length > 0 ? `${sessions.length} charges` : '—' },
                  { label: 'Total kWh',       icon: 'battery-charging-outline' as const, color: C.textMuted, val: totalKwhVal },
                ];
              })().map(item => (
                <View key={item.label} style={s.vehicleStat}>
                  <View style={s.statLabelRow}>
                    <MaterialCommunityIcons name={item.icon} size={10} color={item.color} />
                    <Text style={s.vStatLabel}>{item.label}</Text>
                  </View>
                  <Text style={s.vStatVal}>{item.val}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicle} onPress={() => setVehicleModalVisible(true)} activeOpacity={0.8}>
            <MaterialCommunityIcons name="car-electric" size={20} color={C.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={s.noVehicleTitle}>Set up your vehicle</Text>
              <Text style={s.noVehicleSub}>Tap to add your EV details</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
          </TouchableOpacity>
        )}

        {/* Quick actions */}
        <View style={s.quickRow}>
          {[
            { label: 'Find Charger', icon: 'lightning-bolt',  color: C.accentFg, onPress: handleFindCharger },
            { label: 'Log Session',  icon: 'plus-circle',     color: C.accentFg, onPress: () => setManualLogVisible(true) },
            { label: 'Analytics',    icon: 'chart-bar',       color: C.accentFg, onPress: () => setProfileTab('analytics') },
          ].map(a => (
            <TouchableOpacity key={a.label} style={s.quickItem} onPress={a.onPress} activeOpacity={0.75}>
              <View style={[s.quickIcon, { backgroundColor: a.color + '1A', borderColor: a.color + '40' }]}>
                <MaterialCommunityIcons name={a.icon as any} size={22} color={a.color} />
              </View>
              <Text style={s.quickLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Fleet section */}
        <View style={s.fleetHeader}>
          <Text style={s.sectionTitle}>My Fleet</Text>
          <TouchableOpacity style={[s.addVehicleBtn, { backgroundColor: C.accentDim }]} onPress={() => setVehicleModalVisible(true)} activeOpacity={0.75}>
            <MaterialCommunityIcons name="plus" size={14} color={C.accentFg} />
            <Text style={[s.addVehicleTxt, { color: C.accentFg }]}>Add</Text>
          </TouchableOpacity>
        </View>
        {fleet.length === 0 ? (
          <TouchableOpacity style={s.noVehicleCard} onPress={() => setVehicleModalVisible(true)} activeOpacity={0.75}>
            <MaterialCommunityIcons name="plus-circle" size={18} color={C.accentFg} />
            <Text style={s.noVehicleText}>Add your first vehicle</Text>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>
        ) : (
          fleet.map(v => (
            <FleetRow
              key={v.id}
              v={v}
              battPct={getBattPct(v)}
              isActive={vehicle?.id === v.id}
              onSetActive={() => setVehicle(v)}
              onEditBattery={() => setBattSheetTarget(v)}
              onRemove={() => handleRemoveVehicle(v)}
              C={C}
            />
          ))
        )}

        {/* Lifetime stats */}
        <Text style={[s.sectionTitle, { marginTop: 8, marginBottom: 12 }]}>Lifetime Stats</Text>
        <View style={s.statsGrid}>
          {[
            { icon: 'lightning-bolt',   label: undefined,   color: C.accentFg,   val: sessions.length > 0 ? totalKwh.toFixed(1)          : '—', unit: 'kWh charged' },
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 12 }}>
          <Text style={s.sectionTitle}>Charging History</Text>
          <TouchableOpacity
            style={[s.addVehicleBtn, { backgroundColor: C.accentDim }]}
            onPress={() => setManualLogVisible(true)}
            activeOpacity={0.75}
          >
            <MaterialCommunityIcons name="plus" size={14} color={C.accentFg} />
            <Text style={[s.addVehicleTxt, { color: C.accentFg }]}>Log Session</Text>
          </TouchableOpacity>
        </View>
        {sessions.length === 0 ? (
          <View style={s.emptyBox}>
            <MaterialCommunityIcons name="flash-off" size={32} color={C.textMuted} style={{ marginBottom: 12 }} />
            <Text style={s.emptyText}>No sessions yet</Text>
            <Text style={s.emptySub}>Navigate to a charger and start a session from the Navigate tab, or tap "Log Session" above to record a manual charge.</Text>
          </View>
        ) : (
          sessions.map(sess => (
            <View key={sess.id} style={s.sessionCard}>
              <View style={s.sessionLeft}>
                <View style={s.sessionIcon}><MaterialCommunityIcons name="lightning-bolt" size={14} color={C.accentFg} /></View>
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

      {/* Add vehicle modal — always adds to fleet and sets active */}
      <VehicleModal
        visible={vehicleModalVisible}
        onClose={() => setVehicleModalVisible(false)}
        initialBatteryPct={batteryPct}
        onSave={(v, pct) => {
          addFleetVehicle(v, pct);
          setVehicle(v);
          setBatteryPct(pct);
          setVehicleModalVisible(false);
        }}
      />

      {/* Battery stepper sheet */}
      <BatterySheet
        visible={battSheetTarget !== null}
        vehicle={battSheetTarget}
        currentPct={battSheetTarget ? getBattPct(battSheetTarget) : batteryPct}
        onClose={() => setBattSheetTarget(null)}
        onSave={(pct) => { if (battSheetTarget) handleSetBattery(battSheetTarget, pct); }}
      />

      {/* Manual session log modal */}
      <Modal visible={manualLogVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setManualLogVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setManualLogVisible(false)} />
          <View style={[s.manualModal, { backgroundColor: C.card, borderColor: C.border, paddingBottom: Math.max(insets.bottom + 16, 36) }]}>
            <View style={[s.manualHandle, { backgroundColor: C.border }]} />
            <Text style={[s.manualTitle, { color: C.text }]}>Log Charging Session</Text>

            {/* Location name */}
            <Text style={[s.manualLabel, { color: C.textMuted }]}>Location *</Text>
            <View style={[s.manualRow, { backgroundColor: C.surface, borderColor: C.border }]}>
              <MaterialCommunityIcons name="map-marker" size={15} color={C.accentFg} />
              <TextInput
                style={[s.manualInput, { color: C.text, flex: 1 }]}
                placeholder="e.g. Home, Petronas NKVE, Shell Mid Valley"
                placeholderTextColor={C.textMuted}
                value={manualName}
                onChangeText={setManualName}
              />
            </View>
            {/* Quick-fill presets */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: -4 }}>
              <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
                {['Home Charger', 'Office Charger', 'TNB EV Charger', 'Shell Recharge', 'Petron ChargeEV'].map(preset => (
                  <TouchableOpacity
                    key={preset}
                    style={[s.manualPreset, { backgroundColor: C.surface, borderColor: C.border }]}
                    onPress={() => setManualName(preset)}
                  >
                    <Text style={[s.manualPresetTxt, { color: C.textSub }]}>{preset}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {/* Connector type */}
            <Text style={[s.manualLabel, { color: C.textMuted }]}>Connector Type</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['CCS', 'Type2', 'CHAdeMO'] as const).map(ct => (
                <TouchableOpacity
                  key={ct}
                  style={[s.connChip, { borderColor: manualConnector === ct ? C.accentFg : C.border, backgroundColor: manualConnector === ct ? C.accentFg + '22' : C.surface, flex: 1 }]}
                  onPress={() => setManualConnector(ct)}
                >
                  <Text style={[s.connChipTxt, { color: manualConnector === ct ? C.accentFg : C.textMuted }]}>{ct}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* kWh + Cost */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[s.manualLabel, { color: C.textMuted }]}>kWh Added *</Text>
                <View style={[s.manualRow, { backgroundColor: C.surface, borderColor: C.border }]}>
                  <TextInput
                    style={[s.manualInput, { color: C.text }]}
                    placeholder="e.g. 25.5"
                    placeholderTextColor={C.textMuted}
                    keyboardType="decimal-pad"
                    value={manualKwh}
                    onChangeText={setManualKwh}
                  />
                  <Text style={[s.manualUnit, { color: C.textMuted }]}>kWh</Text>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.manualLabel, { color: C.textMuted }]}>Cost (optional)</Text>
                <View style={[s.manualRow, { backgroundColor: C.surface, borderColor: C.border }]}>
                  <Text style={[s.manualUnit, { color: C.textMuted }]}>RM</Text>
                  <TextInput
                    style={[s.manualInput, { color: C.text }]}
                    placeholder="0.00"
                    placeholderTextColor={C.textMuted}
                    keyboardType="decimal-pad"
                    value={manualCost}
                    onChangeText={setManualCost}
                  />
                </View>
              </View>
            </View>

            {/* Distance */}
            <Text style={[s.manualLabel, { color: C.textMuted }]}>
              km Driven <Text style={{ opacity: 0.5, fontWeight: '400' }}>(optional · for efficiency stats)</Text>
            </Text>
            <View style={[s.manualRow, { backgroundColor: C.surface, borderColor: C.border }]}>
              <MaterialCommunityIcons name="road-variant" size={15} color={C.textMuted} />
              <TextInput
                style={[s.manualInput, { color: C.text }]}
                placeholder="150"
                placeholderTextColor={C.textMuted}
                keyboardType="decimal-pad"
                value={manualDist}
                onChangeText={setManualDist}
              />
              <Text style={[s.manualUnit, { color: C.textMuted }]}>km</Text>
            </View>

            <TouchableOpacity style={[s.manualSaveBtn, { backgroundColor: C.accent }]} onPress={handleSaveManualSession}>
              <MaterialCommunityIcons name="check" size={16} color={C.onAccent} />
              <Text style={[s.manualSaveTxt, { color: C.onAccent }]}>Save Session</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Settings modal */}
      <Modal visible={notifVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setNotifVisible(false)}>
        <View style={s.notifOverlay}>
          <View style={[s.notifSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={s.notifHeader}>
              <Text style={s.notifTitle}>Settings</Text>
              <TouchableOpacity onPress={() => setNotifVisible(false)} activeOpacity={0.7}>
                <MaterialCommunityIcons name="close" size={22} color={C.text} />
              </TouchableOpacity>
            </View>
            <View style={s.settingsCard}>
              <TouchableOpacity style={s.settingsRow} onPress={() => {
                setEditName(profile?.name ?? '');
                setEditEmail(profile?.email ?? '');
                setEditMsg(null);
                setPwResetSent(false);
                setNotifVisible(false);
                setTimeout(() => setEditProfileVisible(true), 300);
              }} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="account-edit-outline" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Edit Profile</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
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
              <TouchableOpacity style={s.settingsRow} onPress={() => Linking.openURL('https://plugout.app')} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="headset" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Contact Us</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
              <TouchableOpacity style={s.settingsRow} onPress={handleClearLocalData} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="broom" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Clear Local Data</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
              <TouchableOpacity style={s.settingsRow} onPress={() => { setNotifVisible(false); setTimeout(() => setTcVisible(true), 300); }} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="file-document-outline" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Terms & Conditions</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
              <TouchableOpacity style={s.settingsRow} onPress={() => Linking.openURL('https://plugout.app/privacy.html')} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="shield-lock-outline" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Privacy Policy</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
              <TouchableOpacity style={s.settingsRow} onPress={() => { setNotifVisible(false); handleSignOut(); }} activeOpacity={0.7}>
                <View style={s.settingsRowLeft}>
                  <MaterialCommunityIcons name="logout" size={16} color={C.textSub} />
                  <Text style={s.settingsLabel}>Log Out</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />
              </TouchableOpacity>
              <View style={s.settingsDivider} />
              <TouchableOpacity style={s.settingsRow} onPress={handleDeleteAccount} activeOpacity={0.7} disabled={isDeletingAccount}>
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
          </View>
        </View>
      </Modal>

      {/* T&C viewer modal */}
      <Modal visible={tcVisible} animationType="slide" transparent={false} onRequestClose={() => setTcVisible(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
              <TouchableOpacity onPress={() => setTcVisible(false)} style={{ padding: 8, marginRight: 4 }} activeOpacity={0.7}>
                <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
              </TouchableOpacity>
              <Text style={{ ...T.labelLg, color: C.text }}>Terms & Conditions</Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}>
            <Text style={{ ...T.bodySm, color: C.textSub, lineHeight: 20 }}>{TERMS_AND_CONDITIONS}</Text>
          </ScrollView>
        </View>
      </Modal>

      {/* Edit Profile modal */}
      <Modal visible={editProfileVisible} animationType="slide" transparent={false} onRequestClose={() => setEditProfileVisible(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          {/* Header — paddingTop from insets.top so it clears notch/Dynamic Island on every device */}
          <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
              <TouchableOpacity
                onPress={() => setEditProfileVisible(false)}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
              </TouchableOpacity>
              <Text style={{ ...T.labelLg, color: C.text }}>Edit Profile</Text>
            </View>
          </View>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }} keyboardShouldPersistTaps="handled">

              {/* Avatar */}
              <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                <View style={[s.avatar, { width: 72, height: 72, borderRadius: 36 }]}>
                  <Text style={[s.avatarText, { fontSize: 26 }]}>{initials}</Text>
                </View>
                <Text style={{ ...T.label, color: C.textMuted, marginTop: 8 }}>{profile?.email}</Text>
              </View>

              {/* Name & Email fields */}
              <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, overflow: 'hidden' }}>
                <View style={{ padding: 16, gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 }}>Display Name</Text>
                  <TextInput
                    style={{ fontSize: 15, color: C.text, paddingVertical: 4 }}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Your name"
                    placeholderTextColor={C.textMuted}
                    autoCapitalize="words"
                  />
                </View>
                <View style={{ height: 1, backgroundColor: C.border }} />
                <View style={{ padding: 16, gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 }}>Email Address</Text>
                  <TextInput
                    style={{ fontSize: 15, color: C.text, paddingVertical: 4 }}
                    value={editEmail}
                    onChangeText={setEditEmail}
                    placeholder="your@email.com"
                    placeholderTextColor={C.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              {/* Status message */}
              {editMsg && (
                <View style={{ backgroundColor: editMsg.type === 'ok' ? C.accentMuted : C.red + '18', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: editMsg.type === 'ok' ? C.accentFg + '30' : C.red + '30' }}>
                  <Text style={{ fontSize: 13, color: editMsg.type === 'ok' ? C.accentFg : C.red }}>{editMsg.text}</Text>
                </View>
              )}

              {/* Save button */}
              <TouchableOpacity
                style={[{ backgroundColor: C.accent, borderRadius: 14, height: 50, alignItems: 'center', justifyContent: 'center' }, editSaving && { opacity: 0.6 }]}
                onPress={async () => {
                  if (!profile) return;
                  const trimName  = editName.trim();
                  const trimEmail = editEmail.trim().toLowerCase();
                  if (!trimName)  { setEditMsg({ type: 'err', text: 'Name cannot be empty.' }); return; }
                  if (!trimEmail) { setEditMsg({ type: 'err', text: 'Email cannot be empty.' }); return; }
                  setEditSaving(true);
                  setEditMsg(null);
                  try {
                    if (trimName !== profile.name) {
                      await updateProfileName(profile.id!, trimName);
                      setProfile({ ...profile, name: trimName });
                    }
                    if (trimEmail !== profile.email) {
                      await updateEmail(trimEmail);
                      setEditMsg({ type: 'ok', text: 'A confirmation link has been sent to ' + trimEmail + '. Check your inbox to complete the email change.' });
                    } else {
                      setEditMsg({ type: 'ok', text: 'Profile updated successfully.' });
                    }
                  } catch (e: any) {
                    setEditMsg({ type: 'err', text: e?.message ?? 'Something went wrong. Please try again.' });
                  } finally {
                    setEditSaving(false);
                  }
                }}
                disabled={editSaving}
                activeOpacity={0.85}
              >
                {editSaving
                  ? <ActivityIndicator color={C.onAccent} />
                  : <Text style={{ fontSize: 15, fontWeight: '700', color: C.onAccent }}>Save Changes</Text>}
              </TouchableOpacity>

              {/* Reset Password */}
              <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border }}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, opacity: pwResetLoading ? 0.6 : 1 }}
                  onPress={async () => {
                    if (!profile?.email) return;
                    setPwResetLoading(true);
                    try {
                      await requestPasswordReset(profile.email);
                      setPwResetSent(true);
                    } catch (e: any) {
                      setEditMsg({ type: 'err', text: e?.message ?? 'Failed to send reset email.' });
                    } finally {
                      setPwResetLoading(false);
                    }
                  }}
                  activeOpacity={0.7}
                  disabled={pwResetSent || pwResetLoading}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <MaterialCommunityIcons name="lock-reset" size={20} color={pwResetSent ? C.textMuted : C.textSub} />
                    <View>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: pwResetSent ? C.textMuted : C.text }}>
                        {pwResetSent ? 'Reset email sent' : 'Reset Password'}
                      </Text>
                      <Text style={{ fontSize: 12, color: C.textMuted, marginTop: 1 }}>
                        {pwResetSent ? 'Check your inbox for the link' : 'Send a password reset link to your email'}
                      </Text>
                    </View>
                  </View>
                  {!pwResetSent && <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMuted} />}
                  {pwResetSent && <MaterialCommunityIcons name="check-circle" size={18} color={C.accentFg} />}
                </TouchableOpacity>
              </View>

            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

// ─── Dashboard styles factory ─────────────────────────────────────────────────

function makeDashStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:    { flex: 1, backgroundColor: C.bg },
    scroll:  { flex: 1 },
    content: { padding: S.lg, paddingBottom: S['5xl'] },

    // ── Greeting ──
    greetRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: S.lg },
    greetSub:  { ...T.bodyMd, color: C.textSub },
    greetName: { ...T.displaySm, color: C.text },
    greetBell: { width: 40, height: 40, borderRadius: R.xl, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },

    // ── Active vehicle card ──
    vehicleCard:  { backgroundColor: C.card, borderRadius: R.xl, marginBottom: S.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    vehicleHero:  { height: 140, position: 'relative', overflow: 'hidden', backgroundColor: C.surface },
    heroOverlay:  { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', padding: S.md, paddingTop: 48 },
    vehicleName:  { ...T.titleSm, color: '#fff' },
    vehicleYear:  { ...T.caption, color: 'rgba(255,255,255,0.72)' },
    vehicleBody:  { padding: S.md },
    battRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: S.sm },
    battLbl:      { ...T.caption, color: C.textMuted },
    batteryBig:   { ...T.displayMd, color: C.text },
    bar:          { height: 8, borderRadius: R.sm, backgroundColor: C.border, overflow: 'hidden', marginBottom: S.md },
    barFill:      { height: '100%', borderRadius: R.sm },
    rangeRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rangeLabel:   { ...T.caption, color: C.textMuted },
    rangeKm:      { ...T.titleLg, color: C.text },
    vehicleFooter:{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: S.md, paddingHorizontal: S.md },
    vehicleStat:  { flex: 1 },
    statLabelRow: { flexDirection: 'row', alignItems: 'center', gap: S.xs, marginBottom: S.xs },
    vStatLabel:   { ...T.caption, color: C.textMuted },
    vStatVal:     { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text },
    noVehicle:    { backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.lg, borderWidth: 1, borderColor: C.border },
    noVehicleTitle:{ ...T.titleSm, color: C.textSub },
    noVehicleSub: { ...T.caption, color: C.textMuted },

    // ── Quick actions ──
    quickRow:  { flexDirection: 'row', justifyContent: 'space-around', marginBottom: S.xl },
    quickItem: { alignItems: 'center', gap: S.sm },
    quickIcon: { width: 56, height: 56, borderRadius: R.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    quickLabel:{ ...T.caption, color: C.textSub, textAlign: 'center' },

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

    fleetHeader:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    addVehicleBtn:  { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
    addVehicleTxt:  { fontSize: 13, fontWeight: '700' },

    vehicleIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
    vehicleLabel:   { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 2 },
    vehicleSub:     { fontSize: 11, color: C.textMuted },
    editVehicleBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },

    noVehicleCard:  { backgroundColor: C.card, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, borderWidth: 1, borderColor: C.accentMuted },
    noVehicleText:  { fontSize: 14, fontWeight: '600', color: C.text },

    sectionTitle: { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1.2 },

    settingsCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingHorizontal: 16, marginBottom: 24 },
    settingsRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
    settingsRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    settingsLabel:   { fontSize: 14, fontWeight: '600', color: C.text },
    settingsDivider: { height: 1, backgroundColor: C.border, marginHorizontal: -16 },

    notifOverlay:    { flex: 1, backgroundColor: '#00000080', justifyContent: 'flex-end' },
    notifSheet:      { backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, borderWidth: 1, borderColor: C.border },
    notifHeader:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
    notifTitle:      { fontSize: 17, fontWeight: '700', color: C.text },
    notifItem:       { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border },
    notifIconBox:    { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    notifItemTitle:  { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 2 },
    notifItemBody:   { fontSize: 12, color: C.textMuted, lineHeight: 17 },
    notifEmpty:      { alignItems: 'center', paddingVertical: 48, gap: 8 },
    notifEmptyText:  { fontSize: 15, fontWeight: '700', color: C.textMuted },
    notifEmptySub:   { fontSize: 12, color: C.textMuted, textAlign: 'center', paddingHorizontal: 24 },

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
    sessionCost:   { fontSize: 14, fontWeight: '700', color: C.accentFg },

    // Manual log modal
    manualModal:    { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, paddingBottom: 36, gap: 12 },
    manualHandle:   { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
    manualTitle:    { fontSize: 17, fontWeight: '800' },
    manualLabel:    { fontSize: 12, fontWeight: '600' },
    manualRow:      { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
    manualInput:    { flex: 1, fontSize: 14 },
    manualUnit:     { fontSize: 12 },
    manualPreset:   { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
    manualPresetTxt:{ fontSize: 12, fontWeight: '600' },
    connChip:       { alignItems: 'center', paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
    connChipTxt:    { fontSize: 13, fontWeight: '700' },
    manualSaveBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 14, marginTop: 4 },
    manualSaveTxt:  { fontSize: 15, fontWeight: '800' },

  });
}
