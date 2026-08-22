import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Modal, Image, Linking, Pressable, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { getCarImageUrl, getBrandColor } from '../../core/utils/carImages';
import { TyreShopsScreen } from '../tyre_shops/TyreShopsScreen';
import { WorkshopsScreen } from './WorkshopsScreen';
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import { CONFIG } from '../../core/config';
import type { ColorSet } from '../../theme/themes';

function dial(number: string) {
  Linking.openURL(`tel:${number}`).catch(() =>
    Alert.alert('Call', number, [{ text: 'OK' }])
  );
}

// ─── Health gauge ─────────────────────────────────────────────────────────────

function HealthBar({ label, value, barPct, unit, color }: {
  label: string; value: number | string; barPct?: number; unit: string; color: string;
}) {
  const C = useThemeColors();
  const h = React.useMemo(() => makeHealthStyles(C), [C]);
  const fill = barPct !== undefined ? Math.min(barPct, 100) : Math.min(Number(value), 100);
  return (
    <View style={h.wrap}>
      <View style={h.top}>
        <Text style={h.label}>{label}</Text>
        <Text style={[h.val, { color }]}>{value}<Text style={h.unit}> {unit}</Text></Text>
      </View>
      <View style={h.track}>
        <View style={[h.fill, { width: `${fill}%` as any, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function makeHealthStyles(C: ColorSet) {
  return StyleSheet.create({
    wrap:  { marginBottom: 12 },
    top:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
    label: { fontSize: 13, color: C.textSub },
    val:   { fontSize: 13, fontWeight: '700' },
    unit:  { fontSize: 11, fontWeight: '400', color: C.textMuted },
    track: { height: 6, backgroundColor: C.surface, borderRadius: 3, overflow: 'hidden' },
    fill:  { height: '100%', borderRadius: 3 },
  });
}

// ─── Car image with brand-colour fallback ─────────────────────────────────────

function CarHeroImage({ make, model }: { make: string; model: string }) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeScreenStyles(C), [C]);
  const [failed, setFailed] = useState(false);
  const brandColor = getBrandColor(make);
  const uri = getCarImageUrl(make, model);

  if (!failed) {
    return (
      <Image
        source={{ uri }}
        style={[s.heroImg, { backgroundColor: brandColor + '22' }]}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View style={[s.heroImg, { backgroundColor: brandColor + '22', alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: brandColor, letterSpacing: 1 }}>
        {make.slice(0, 3).toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Shared modal primitives ───────────────────────────────────────────────────

function ModalRow({ icon, color, title, sub, action, actionLabel }: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string; title: string; sub?: string;
  action?: () => void; actionLabel?: string;
}) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  return (
    <View style={m.row}>
      <View style={[m.rowIcon, { backgroundColor: color + '22' }]}>
        <MaterialCommunityIcons name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={m.rowTitle}>{title}</Text>
        {sub ? <Text style={m.rowSub}>{sub}</Text> : null}
      </View>
      {action ? (
        <TouchableOpacity style={[m.actionBtn, { borderColor: color + '44' }]} onPress={action} activeOpacity={0.7}>
          <Text style={[m.actionTxt, { color }]}>{actionLabel ?? 'Call'}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function SectionLabel({ label }: { label: string }) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  return <Text style={m.sectionLabel}>{label}</Text>;
}

function makeModalStyles(C: ColorSet) {
  return StyleSheet.create({
    overlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    sheet:        { backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 36 },
    handleWrap:   { alignItems: 'center', paddingTop: 12, paddingBottom: 8 },
    handle:       { width: 40, height: 4, backgroundColor: C.border, borderRadius: 2 },
    titleRow:     { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 20 },
    titleBlock:   { flex: 1 },
    sheetTitle:   { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
    sheetSub:     { fontSize: 13, color: C.textMuted },
    closeBtn:     { width: 32, height: 32, borderRadius: 16, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
    sectionLabel: { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1.1, marginBottom: 10, marginTop: 16 },
    row:          { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 8 },
    rowIcon:      { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    rowTitle:     { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 2 },
    rowSub:       { fontSize: 12, color: C.textMuted },
    actionBtn:    { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1, backgroundColor: 'transparent' },
    actionTxt:    { fontSize: 13, fontWeight: '700' },
    infoBox:      { backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 8 },
    infoTitle:    { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 6 },
    infoLine:     { fontSize: 13, color: C.textSub, lineHeight: 20 },
    badge:        { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accentDim, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8, alignSelf: 'flex-start' },
    badgeTxt:     { fontSize: 12, fontWeight: '700', color: C.accent },
    stepRow:      { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
    stepNum:      { width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent + '22', alignItems: 'center', justifyContent: 'center' },
    stepNumTxt:   { fontSize: 12, fontWeight: '800', color: C.accent },
    stepTxt:      { flex: 1, fontSize: 13, color: C.textSub, lineHeight: 20 },
  });
}

// ─── Modal content per service ─────────────────────────────────────────────────

type ServiceType = 'SOS' | 'Workshop' | 'Tyre Services' | 'Road Tax' | 'Insurance';

const SERVICE_META: Record<ServiceType, { title: string; sub: string }> = {
  'SOS':          { title: 'Emergency Roadside',  sub: 'Tap a contact to call immediately' },
  'Workshop':     { title: 'EV Workshops',        sub: 'Authorised service centres near you' },
  'Tyre Services':{ title: 'Tyre Services',       sub: 'EV-rated tyres & pressure guide' },
  'Road Tax':     { title: 'Road Tax Renewal',    sub: 'Renew your JPJ road tax in-person or online' },
  'Insurance':    { title: 'EV Insurance',        sub: 'Comprehensive plans for electric vehicles' },
};

function SOSContent() {
  const C = useThemeColors();
  return (
    <>
      <SectionLabel label="Emergency Numbers" />
      <ModalRow icon="phone" color={C.red}    title="Police / Ambulance"        sub="999 · Available 24/7"               action={() => dial('999')}          actionLabel="Call" />
      <ModalRow icon="phone" color={C.red}    title="Bomba (Fire & Rescue)"     sub="994 · Available 24/7"               action={() => dial('994')}          actionLabel="Call" />
      <ModalRow icon="phone" color={C.yellow} title="PLUS Ronda (Highway)"      sub="1800-88-0000 · Toll-free"           action={() => dial('1800880000')}   actionLabel="Call" />

      <SectionLabel label="Breakdown Assist" />
      <ModalRow icon="tools"       color={C.blue}   title="AAM Breakdown Assist"      sub="1300-22-8040"                        action={() => dial('1300228040')}   actionLabel="Call" />
      <ModalRow icon="tools"       color={C.blue}   title="Allianz Road Rangers"      sub="1300-29-5500"                        action={() => dial('1300295500')}   actionLabel="Call" />
      <ModalRow icon="lightning-bolt"        color={C.accent}  title="Tesla Roadside Assist"     sub="1800-88-8818 · Tesla owners only"   action={() => dial('1800888818')}   actionLabel="Call" />
    </>
  );
}

function WorkshopContent() {
  const C = useThemeColors();
  return (
    <>
      <SectionLabel label="Tesla" />
      <ModalRow icon="tools" color={C.red}    title="Tesla Service Center KL"   sub="Jalan Ampang, Kuala Lumpur"       action={() => dial('1800888818')} actionLabel="Call" />

      <SectionLabel label="National Brands" />
      <ModalRow icon="tools" color={C.blue}   title="Proton eAutomate"          sub="Multiple locations nationwide"    action={() => dial('1800888338')} actionLabel="Call" />
      <ModalRow icon="tools" color={C.blue}   title="Perodua EV Service"        sub="Authorised dealers nationwide"    action={() => dial('1800888398')} actionLabel="Call" />

      <SectionLabel label="Chinese Brands" />
      <ModalRow icon="tools" color={C.yellow} title="BYD Authorised Service"    sub="Check dealership for location"    action={() => dial('1800220100')} actionLabel="Call" />
      <ModalRow icon="tools" color={C.yellow} title="Chery / Omoda Service"     sub="Authorised dealers in Klang Valley" action={() => dial('1800882099')} actionLabel="Call" />

      <SectionLabel label="European Brands" />
      <ModalRow icon="tools" color={C.textSub} title="Cycle & Carriage (EQ)"   sub="Mercedes-EQ Service, PJ & KL"    action={() => dial('0378030888')} actionLabel="Call" />
      <ModalRow icon="tools" color={C.textSub} title="Sime Darby (BMW / Volvo)" sub="Showrooms across Malaysia"       action={() => dial('1800880011')} actionLabel="Call" />
    </>
  );
}

function TyreContent({ vehicleMake }: { vehicleMake?: string }) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  const isTesla = vehicleMake?.toLowerCase() === 'tesla';
  return (
    <>
      <View style={m.badge}>
        <MaterialCommunityIcons name="information" size={12} color={C.accent} />
        <Text style={m.badgeTxt}>EV tyres carry extra load — check pressure weekly</Text>
      </View>

      <SectionLabel label="Recommended Tyre Pressure" />
      <View style={m.infoBox}>
        <Text style={m.infoTitle}>{vehicleMake ?? 'Your EV'} — General Guide</Text>
        <Text style={m.infoLine}>Front: {isTesla ? '42 PSI' : '36–38 PSI'}</Text>
        <Text style={m.infoLine}>Rear:  {isTesla ? '42 PSI' : '36–38 PSI'}</Text>
        <Text style={[m.infoLine, { marginTop: 6, color: C.textMuted }]}>
          Always confirm in your door jamb sticker or owner's manual.
        </Text>
      </View>

      <SectionLabel label="Tyre Chains" />
      <ModalRow icon="circle" color={C.blue}   title="Yen Lee Tyre"         sub="Multiple outlets, KL & Selangor"    action={() => dial('0378733333')} actionLabel="Call" />
      <ModalRow icon="circle" color={C.blue}   title="Speedy Tyre & Auto"   sub="Nationwide, 24hr emergency line"    action={() => dial('1800882722')} actionLabel="Call" />
      <ModalRow icon="circle" color={C.blue}   title="Bridgestone MY"       sub="Authorised dealers nationwide"      action={() => dial('0340463333')} actionLabel="Call" />
      <ModalRow icon="circle" color={C.blue}   title="Continental Tyres MY" sub="Ask for ContiEcoContact EV range"   action={() => dial('0380234800')} actionLabel="Call" />
    </>
  );
}

function RoadTaxContent() {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  const steps = [
    'Prepare your IC, vehicle grant, and valid motor insurance certificate.',
    'Log in to MyEG or visit a Pos Malaysia / JPJ counter.',
    'Select "Renew Road Tax", enter plate number, confirm details.',
    'Pay online (FPX / card). Road tax sticker arrives by post or e-sticker.',
    'Place new sticker on windscreen within 14 days of expiry.',
  ];
  return (
    <>
      <View style={m.badge}>
        <MaterialCommunityIcons name="tag" size={12} color={C.accent} />
        <Text style={m.badgeTxt}>EV road tax exemption currently applies — verify latest at JPJ</Text>
      </View>

      <SectionLabel label="How to Renew" />
      {steps.map((step, i) => (
        <View key={i} style={m.stepRow}>
          <View style={m.stepNum}><Text style={m.stepNumTxt}>{i + 1}</Text></View>
          <Text style={m.stepTxt}>{step}</Text>
        </View>
      ))}

      <SectionLabel label="Renewal Channels" />
      <ModalRow icon="web"      color={C.blue}    title="MyEG Online Portal"      sub="myeg.com.my — fastest option"         />
      <ModalRow icon="map-marker"    color={C.yellow}  title="Pos Malaysia Counter"    sub="Bring IC + insurance + grant"         />
      <ModalRow icon="map-marker"    color={C.textSub} title="JPJ Office"              sub="Walk-in, Mon–Fri 8am–5pm"             />

      <SectionLabel label="JPJ Enquiry" />
      <ModalRow icon="phone" color={C.accent}   title="JPJ Hotline"             sub="1800-88-2255"                         action={() => dial('1800882255')} actionLabel="Call" />
    </>
  );
}

function InsuranceContent() {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  return (
    <>
      <View style={m.badge}>
        <MaterialCommunityIcons name="shield" size={12} color={C.accent} />
        <Text style={m.badgeTxt}>EV plans cover battery, charging & road assist</Text>
      </View>

      <SectionLabel label="Recommended Insurers" />
      <ModalRow icon="shield" color={C.accent}   title="Allianz Motor EV"         sub="Battery cover + road assist included" action={() => dial('1300225555')} actionLabel="Call" />
      <ModalRow icon="shield" color={C.blue}    title="AIG EV Connect"           sub="EV-specific comprehensive plan"       action={() => dial('1800882011')} actionLabel="Call" />
      <ModalRow icon="shield" color={C.yellow}  title="Takaful Malaysia"         sub="Syariah-compliant motor takaful"      action={() => dial('1300888228')} actionLabel="Call" />
      <ModalRow icon="shield" color={C.textSub} title="Etiqa Insurance"          sub="Flexi EV plans via app"               action={() => dial('1300131300')} actionLabel="Call" />

      <SectionLabel label="What to Look For" />
      <View style={m.infoBox}>
        <Text style={m.infoTitle}>EV-Specific Coverage Checklist</Text>
        <Text style={m.infoLine}>✓  Battery damage & deterioration cover</Text>
        <Text style={m.infoLine}>✓  Charging equipment liability</Text>
        <Text style={m.infoLine}>✓  Roadside assistance (EV tow)</Text>
        <Text style={m.infoLine}>✓  New-for-old replacement on battery cells</Text>
        <Text style={m.infoLine}>✓  Agreed value (not market value)</Text>
      </View>
    </>
  );
}

// ─── Bottom-sheet wrapper ──────────────────────────────────────────────────────

function ServiceBottomSheet({
  type, vehicleMake, onClose,
}: { type: ServiceType | null; vehicleMake?: string; onClose: () => void }) {
  const C = useThemeColors();
  const m = React.useMemo(() => makeModalStyles(C), [C]);
  const meta = type ? SERVICE_META[type] : null;
  return (
    <Modal visible={type !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={m.overlay} onPress={onClose}>
        <Pressable style={m.sheet} onPress={() => {}}>
          <TouchableOpacity style={m.handleWrap} onPress={onClose} activeOpacity={0.6}>
            <View style={m.handle} />
          </TouchableOpacity>

          {meta && (
            <View style={m.titleRow}>
              <View style={m.titleBlock}>
                <Text style={m.sheetTitle}>{meta.title}</Text>
                <Text style={m.sheetSub}>{meta.sub}</Text>
              </View>
              <TouchableOpacity
                style={m.closeBtn}
                onPress={onClose}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialCommunityIcons name="close" size={16} color={C.textSub} />
              </TouchableOpacity>
            </View>
          )}

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {type === 'SOS'           && <SOSContent />}
            {type === 'Workshop'      && <WorkshopContent />}
            {type === 'Tyre Services' && <TyreContent vehicleMake={vehicleMake} />}
            {type === 'Road Tax'      && <RoadTaxContent />}
            {type === 'Insurance'     && <InsuranceContent />}
            <View style={{ height: 24 }} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

interface Props { onNavigateToProfile: () => void; switchTab?: (tab: 'Navigation') => void }

type ServiceTab = 'service' | 'workshops' | 'tyre_shops';

export function ServiceScreen({ onNavigateToProfile, switchTab }: Props) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeScreenStyles(C), [C]);

  const vehicle    = useStore(s => s.vehicle);
  const batteryPct = useStore(s => s.batteryPct);
  const sessions   = useStore(s => s.chargingSessions);

  const [activeModal,   setActiveModal]   = useState<ServiceType | null>(null);
  const [serviceTab,    setServiceTab]    = useState<ServiceTab>('service');

  // TILES defined here to access dynamic C
  const TILES = [
    { icon: 'circle-outline'         as const, label: 'Tyre Services',    sub: 'Find EV-rated tyres',  color: C.blue    },
    { icon: 'tools'           as const, label: 'Workshop',         sub: 'Nearby EV workshops',  color: C.yellow  },
    { icon: 'alert' as const, label: 'SOS',              sub: 'Emergency roadside',   color: C.red     },
    { icon: 'shield'         as const, label: 'Insurance',        sub: 'EV-specific plans',    color: C.accent   },
    { icon: 'file-document'      as const, label: 'Road Tax',         sub: 'Renew & check status', color: C.textSub },
    { icon: 'lightning-bolt'            as const, label: 'Charging History', sub: 'Your sessions',        color: C.accent   },
  ];

  const totalKwh    = sessions.reduce((sum, s) => sum + s.kwhAdded, 0);
  const co2Offset   = Math.round(totalKwh * CONFIG.EMISSIONS.MY_GRID_CO2_KG_PER_KWH);
  const statusLabel = batteryPct >= 60 ? 'Good' : batteryPct >= 30 ? 'Fair' : 'Low';
  const statusColor = batteryPct >= 60 ? C.accent : batteryPct >= 30 ? C.yellow : C.red;

  function handleTile(label: string) {
    if (label === 'Charging History') { onNavigateToProfile(); return; }
    if (label === 'Workshop') { setServiceTab('workshops'); return; }
    if (['SOS', 'Tyre Services', 'Road Tax', 'Insurance'].includes(label)) {
      setActiveModal(label as ServiceType);
    }
  }

  const SERVICE_TABS: { key: ServiceTab; label: string }[] = [
    { key: 'service',   label: 'Service Centre' },
    { key: 'workshops', label: 'Workshops' },
    { key: 'tyre_shops', label: 'Tyre Shops' },
  ];

  const handleNavigate = () => { switchTab?.('Navigation'); };

  if (serviceTab === 'workshops') {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.subTabBar}>
          {SERVICE_TABS.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[s.subTab, serviceTab === t.key && s.subTabActive]}
              onPress={() => setServiceTab(t.key)}
              activeOpacity={0.8}
            >
              <Text style={[s.subTabTxt, serviceTab === t.key && s.subTabTxtActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <WorkshopsScreen onNavigate={handleNavigate} />
      </SafeAreaView>
    );
  }

  if (serviceTab === 'tyre_shops') {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.subTabBar}>
          {SERVICE_TABS.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[s.subTab, serviceTab === t.key && s.subTabActive]}
              onPress={() => setServiceTab(t.key)}
              activeOpacity={0.8}
            >
              <Text style={[s.subTabTxt, serviceTab === t.key && s.subTabTxtActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TyreShopsScreen onNavigateToMap={(_coords, _label) => handleNavigate()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.subTabBar}>
        {SERVICE_TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={[s.subTab, serviceTab === t.key && s.subTabActive]}
            onPress={() => setServiceTab(t.key)}
            activeOpacity={0.8}
          >
            <Text style={[s.subTabTxt, serviceTab === t.key && s.subTabTxtActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text style={s.header}>Service Centre</Text>
        <Text style={s.sub}>Keep your EV in top condition</Text>

        {/* Vehicle hero */}
        {vehicle ? (
          <View style={s.heroCard}>
            <View style={s.heroTop}>
              <CarHeroImage make={vehicle.make} model={vehicle.model} />
              <View style={{ flex: 1 }}>
                <Text style={s.heroMake}>{vehicle.make} {vehicle.model}</Text>
                <Text style={s.heroYear}>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ''}</Text>
              </View>
              <View style={[s.statusPill, { backgroundColor: statusColor + '22' }]}>
                <View style={[s.statusDot, { backgroundColor: statusColor }]} />
                <Text style={[s.statusTxt, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </View>
            <View style={s.heroDivider} />
            <View style={s.heroStats}>
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{Math.round(batteryPct)}%</Text>
                <Text style={s.heroStatLabel}>Battery</Text>
              </View>
              <View style={s.heroStatDiv} />
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{vehicle.batteryCapacityKwh} kWh</Text>
                <Text style={s.heroStatLabel}>Capacity</Text>
              </View>
              <View style={s.heroStatDiv} />
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{Math.round(vehicle.rangeKm * batteryPct / 100)} km</Text>
                <Text style={s.heroStatLabel}>Est. Range</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={s.noVehicleCard}>
            <MaterialCommunityIcons name="alert-circle" size={28} color={C.yellow} />
            <Text style={s.noVehicleTxt}>No vehicle registered. Add one in your Profile.</Text>
          </View>
        )}

        {/* Vehicle Health */}
        {vehicle && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Vehicle Health</Text>
            <Text style={s.sectionNote}>Derived from your charging sessions</Text>
            <View style={s.healthCard}>
              <HealthBar label="Battery Level"    value={Math.round(batteryPct)} unit="%"        color={C.accent}  />
              <HealthBar label="Sessions Logged"  value={sessions.length}        unit="sessions"  color={C.blue}   barPct={Math.min(sessions.length / 10 * 100, 100)} />
              <HealthBar label="CO₂ Offset"       value={co2Offset}              unit="kg"        color={C.yellow} barPct={Math.min(co2Offset / 50 * 100, 100)} />
            </View>
          </View>
        )}

        {/* Service Tiles */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Services</Text>
          <View style={s.grid}>
            {TILES.map(t => (
              <TouchableOpacity
                key={t.label}
                style={s.tile}
                onPress={() => handleTile(t.label)}
                activeOpacity={0.7}
              >
                <View style={[s.tileIcon, { backgroundColor: t.color + '22' }]}>
                  <MaterialCommunityIcons name={t.icon} size={22} color={t.color} />
                </View>
                <Text style={s.tileLabel}>{t.label}</Text>
                <Text style={s.tileSub}>{t.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Next service reminder */}
        {vehicle?.nextServiceKm && (
          <View style={s.reminderCard}>
            <MaterialCommunityIcons name="calendar" size={18} color={C.yellow} />
            <View style={{ flex: 1 }}>
              <Text style={s.reminderTitle}>Next Service Due</Text>
              <Text style={s.reminderSub}>At {vehicle.nextServiceKm.toLocaleString()} km</Text>
            </View>
            <TouchableOpacity style={s.reminderBtn} onPress={() => setActiveModal('Workshop')}>
              <Text style={s.reminderBtnTxt}>Book</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      <ServiceBottomSheet
        type={activeModal}
        vehicleMake={vehicle?.make}
        onClose={() => setActiveModal(null)}
      />
    </SafeAreaView>
  );
}

function makeScreenStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:    { flex: 1, backgroundColor: C.bg },
    scroll:  { flex: 1 },
    content: { padding: S.lg },

    subTabBar: { flexDirection: 'row', paddingHorizontal: S.lg, paddingVertical: S.sm, gap: S.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
    subTab:       { paddingVertical: S.sm - 1, paddingHorizontal: S.lg, borderRadius: R.full, borderWidth: 1, borderColor: C.border },
    subTabActive: { backgroundColor: C.accent, borderColor: C.accent },
    subTabTxt:    { ...T.label, color: C.textSub },
    subTabTxtActive: { color: C.onAccent },

    header: { ...T.displaySm, color: C.text, marginBottom: S.xs },
    sub:    { ...T.bodyMd, color: C.textMuted, marginBottom: S.xl },

    heroCard:      { backgroundColor: C.card, borderRadius: R.xl, borderWidth: 1, borderColor: C.border, padding: S.lg, marginBottom: S.xl },
    heroTop:       { flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.md },
    heroImg:       { width: 72, height: 52, borderRadius: R.md, overflow: 'hidden' },
    heroMake:      { ...T.titleMd, color: C.text },
    heroYear:      { ...T.caption, color: C.textMuted, marginTop: 2 },
    statusPill:    { flexDirection: 'row', alignItems: 'center', gap: S.xs, backgroundColor: C.accentDim, borderRadius: R.full, paddingHorizontal: S.md, paddingVertical: S.xs },
    statusDot:     { width: 7, height: 7, borderRadius: 3.5, backgroundColor: C.accent },
    statusTxt:     { ...T.caption, fontFamily: FontFamily.poppinsMedium, color: C.accent },
    heroDivider:   { height: 1, backgroundColor: C.border, marginBottom: S.md },
    heroStats:     { flexDirection: 'row' },
    heroStat:      { flex: 1, alignItems: 'center' },
    heroStatVal:   { ...T.titleMd, color: C.text, marginBottom: 2 },
    heroStatLabel: { ...T.caption, color: C.textMuted },
    heroStatDiv:   { width: 1, backgroundColor: C.border },

    noVehicleCard: { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.lg, marginBottom: S.xl },
    noVehicleTxt:  { flex: 1, ...T.bodySm, color: C.textSub },

    section:      { marginBottom: S.xl },
    sectionTitle: { ...T.titleSm, color: C.text, marginBottom: S.xs },
    sectionNote:  { ...T.caption, color: C.textMuted, marginBottom: S.md },
    healthCard:   { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.lg },

    grid:      { flexDirection: 'row', flexWrap: 'wrap', gap: S.md - 2 },
    tile:      { width: '47%', backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.md },
    tileIcon:  { width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', marginBottom: S.md },
    tileLabel: { ...T.titleSm, color: C.text, marginBottom: S.xs },
    tileSub:   { ...T.caption, color: C.textMuted },

    reminderCard:   { flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: S.lg },
    reminderTitle:  { ...T.titleSm, color: C.text },
    reminderSub:    { ...T.caption, color: C.textMuted, marginTop: 2 },
    reminderBtn:    { backgroundColor: C.yellow + '22', borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: S.sm },
    reminderBtnTxt: { ...T.label, color: C.yellow },
  });
}
