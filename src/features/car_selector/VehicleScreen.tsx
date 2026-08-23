import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, TextInput,
} from 'react-native';
import type { ScrollView as ScrollViewType } from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { EVVehicle } from '../../core/types';
import { CONNECTOR_LABELS } from '../../core/constants';
import { batteryColor } from '../../core/utils';

// ─── Full Malaysia EV catalogue, grouped by manufacturer ───────────────────
const EV_CATALOGUE: { make: string; vehicles: EVVehicle[] }[] = [
  {
    make: 'Tesla',
    vehicles: [
      { id: 'tesla-m3-lr',   make: 'Tesla', model: 'Model 3 Long Range',   year: 2024, batteryCapacityKwh: 82,   rangeKm: 576, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.3, maxChargeRateKw: 250 },
      { id: 'tesla-m3-perf', make: 'Tesla', model: 'Model 3 Performance',  year: 2024, batteryCapacityKwh: 82,   rangeKm: 528, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.5, maxChargeRateKw: 250 },
      { id: 'tesla-my-lr',   make: 'Tesla', model: 'Model Y Long Range',   year: 2024, batteryCapacityKwh: 82,   rangeKm: 533, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.4, maxChargeRateKw: 250 },
      { id: 'tesla-my-perf', make: 'Tesla', model: 'Model Y Performance',  year: 2024, batteryCapacityKwh: 82,   rangeKm: 514, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 16.0, maxChargeRateKw: 250 },
    ],
  },
  {
    make: 'BYD',
    vehicles: [
      { id: 'byd-dolphin-std',  make: 'BYD', model: 'Dolphin Standard',   year: 2024, batteryCapacityKwh: 44.9, rangeKm: 340, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 13.2, maxChargeRateKw: 60  },
      { id: 'byd-dolphin-ext',  make: 'BYD', model: 'Dolphin Extended',   year: 2024, batteryCapacityKwh: 60.4, rangeKm: 427, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.1, maxChargeRateKw: 88  },
      { id: 'byd-atto3',        make: 'BYD', model: 'Atto 3',             year: 2024, batteryCapacityKwh: 60.5, rangeKm: 420, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.4, maxChargeRateKw: 88  },
      { id: 'byd-seal-rwd',     make: 'BYD', model: 'Seal RWD',           year: 2024, batteryCapacityKwh: 82.5, rangeKm: 570, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.5, maxChargeRateKw: 150 },
      { id: 'byd-seal-awd',     make: 'BYD', model: 'Seal AWD',           year: 2024, batteryCapacityKwh: 82.5, rangeKm: 520, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.9, maxChargeRateKw: 150 },
      { id: 'byd-han',          make: 'BYD', model: 'Han',                year: 2024, batteryCapacityKwh: 85.4, rangeKm: 521, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 16.4, maxChargeRateKw: 120 },
    ],
  },
  {
    make: 'Hyundai',
    vehicles: [
      { id: 'ioniq5-std',  make: 'Hyundai', model: 'IONIQ 5 Standard Range', year: 2024, batteryCapacityKwh: 58,   rangeKm: 385, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.1, maxChargeRateKw: 220 },
      { id: 'ioniq5-lr',   make: 'Hyundai', model: 'IONIQ 5 Long Range',     year: 2024, batteryCapacityKwh: 77.4, rangeKm: 481, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 16.1, maxChargeRateKw: 220 },
      { id: 'ioniq6',      make: 'Hyundai', model: 'IONIQ 6',               year: 2024, batteryCapacityKwh: 77.4, rangeKm: 614, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 12.6, maxChargeRateKw: 350 },
      { id: 'kona-ev',     make: 'Hyundai', model: 'Kona Electric',          year: 2024, batteryCapacityKwh: 64.8, rangeKm: 490, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 13.2, maxChargeRateKw: 100 },
    ],
  },
  {
    make: 'Kia',
    vehicles: [
      { id: 'ev6-std',  make: 'Kia', model: 'EV6 Standard Range',  year: 2024, batteryCapacityKwh: 58,   rangeKm: 394, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.7, maxChargeRateKw: 220 },
      { id: 'ev6-lr',   make: 'Kia', model: 'EV6 Long Range RWD',  year: 2024, batteryCapacityKwh: 77.4, rangeKm: 528, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.7, maxChargeRateKw: 240 },
      { id: 'ev6-gt',   make: 'Kia', model: 'EV6 GT-Line AWD',     year: 2024, batteryCapacityKwh: 77.4, rangeKm: 506, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.3, maxChargeRateKw: 240 },
    ],
  },
  {
    make: 'BMW',
    vehicles: [
      { id: 'bmw-i4-40',    make: 'BMW', model: 'i4 eDrive40',      year: 2024, batteryCapacityKwh: 83.9,  rangeKm: 590, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.2, maxChargeRateKw: 205 },
      { id: 'bmw-ix-40',    make: 'BMW', model: 'iX xDrive40',      year: 2024, batteryCapacityKwh: 76.6,  rangeKm: 425, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 18.0, maxChargeRateKw: 150 },
      { id: 'bmw-ix-50',    make: 'BMW', model: 'iX xDrive50',      year: 2024, batteryCapacityKwh: 111.5, rangeKm: 630, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 17.7, maxChargeRateKw: 200 },
      { id: 'bmw-ix1',      make: 'BMW', model: 'iX1 xDrive30',     year: 2024, batteryCapacityKwh: 64.7,  rangeKm: 440, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.7, maxChargeRateKw: 130 },
      { id: 'bmw-i5-40',    make: 'BMW', model: 'i5 eDrive40',      year: 2024, batteryCapacityKwh: 84.4,  rangeKm: 582, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.5, maxChargeRateKw: 205 },
    ],
  },
  {
    make: 'Mercedes-Benz',
    vehicles: [
      { id: 'eqa-250',  make: 'Mercedes-Benz', model: 'EQA 250',      year: 2024, batteryCapacityKwh: 66.5,  rangeKm: 426, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.6, maxChargeRateKw: 100 },
      { id: 'eqb-300',  make: 'Mercedes-Benz', model: 'EQB 300',      year: 2024, batteryCapacityKwh: 66.5,  rangeKm: 419, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.9, maxChargeRateKw: 100 },
      { id: 'eqc-400',  make: 'Mercedes-Benz', model: 'EQC 400',      year: 2024, batteryCapacityKwh: 80,    rangeKm: 430, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 18.6, maxChargeRateKw: 110 },
      { id: 'eqe-350',  make: 'Mercedes-Benz', model: 'EQE 350+',     year: 2024, batteryCapacityKwh: 90.6,  rangeKm: 660, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 13.7, maxChargeRateKw: 170 },
      { id: 'eqs-450',  make: 'Mercedes-Benz', model: 'EQS 450+',     year: 2024, batteryCapacityKwh: 107.8, rangeKm: 784, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 13.7, maxChargeRateKw: 200 },
    ],
  },
  {
    make: 'Volvo',
    vehicles: [
      { id: 'volvo-xc40',  make: 'Volvo', model: 'XC40 Recharge',  year: 2024, batteryCapacityKwh: 82,   rangeKm: 533, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.4, maxChargeRateKw: 150 },
      { id: 'volvo-c40',   make: 'Volvo', model: 'C40 Recharge',   year: 2024, batteryCapacityKwh: 82,   rangeKm: 530, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.5, maxChargeRateKw: 150 },
      { id: 'volvo-ex30',  make: 'Volvo', model: 'EX30',           year: 2024, batteryCapacityKwh: 69,   rangeKm: 480, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.4, maxChargeRateKw: 153 },
      { id: 'volvo-ex40',  make: 'Volvo', model: 'EX40',           year: 2025, batteryCapacityKwh: 82,   rangeKm: 533, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.4, maxChargeRateKw: 150 },
    ],
  },
  {
    make: 'Audi',
    vehicles: [
      { id: 'audi-q4-40',   make: 'Audi', model: 'Q4 e-tron 40',     year: 2024, batteryCapacityKwh: 77,   rangeKm: 520, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.8, maxChargeRateKw: 135 },
      { id: 'audi-etron-gt', make: 'Audi', model: 'e-tron GT',        year: 2024, batteryCapacityKwh: 93.4, rangeKm: 487, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 19.2, maxChargeRateKw: 270 },
      { id: 'audi-rs-gt',   make: 'Audi', model: 'RS e-tron GT',      year: 2024, batteryCapacityKwh: 93.4, rangeKm: 472, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 19.8, maxChargeRateKw: 270 },
    ],
  },
  {
    make: 'Porsche',
    vehicles: [
      { id: 'taycan-rwd',  make: 'Porsche', model: 'Taycan RWD',       year: 2024, batteryCapacityKwh: 93.4, rangeKm: 484, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 19.3, maxChargeRateKw: 270 },
      { id: 'taycan-4s',   make: 'Porsche', model: 'Taycan 4S',        year: 2024, batteryCapacityKwh: 93.4, rangeKm: 463, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 20.2, maxChargeRateKw: 270 },
      { id: 'taycan-ct',   make: 'Porsche', model: 'Taycan Cross Turismo', year: 2024, batteryCapacityKwh: 93.4, rangeKm: 456, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 20.5, maxChargeRateKw: 270 },
    ],
  },
  {
    make: 'Proton / e.MAS',
    vehicles: [
      { id: 'emas7',  make: 'Proton', model: 'e.MAS 7',  year: 2024, batteryCapacityKwh: 92.6, rangeKm: 530, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 17.5, maxChargeRateKw: 120 },
    ],
  },
  {
    make: 'Chery / Omoda',
    vehicles: [
      { id: 'omoda-e5',  make: 'Chery', model: 'Omoda E5',  year: 2024, batteryCapacityKwh: 61, rangeKm: 430, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.2, maxChargeRateKw: 80 },
    ],
  },
  {
    make: 'Ora',
    vehicles: [
      { id: 'ora-03',  make: 'Ora', model: 'Good Cat 03',  year: 2024, batteryCapacityKwh: 63, rangeKm: 420, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.0, maxChargeRateKw: 80 },
    ],
  },
  {
    make: 'Zeekr',
    vehicles: [
      { id: 'zeekr-001',  make: 'Zeekr', model: '001',  year: 2024, batteryCapacityKwh: 100, rangeKm: 620, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 16.1, maxChargeRateKw: 200 },
      { id: 'zeekr-x',    make: 'Zeekr', model: 'X',    year: 2024, batteryCapacityKwh: 66,  rangeKm: 440, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 15.0, maxChargeRateKw: 150 },
    ],
  },
  {
    make: 'GAC Aion',
    vehicles: [
      { id: 'aion-y',  make: 'GAC Aion', model: 'Y Plus',  year: 2024, batteryCapacityKwh: 70.99, rangeKm: 501, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.2, maxChargeRateKw: 80 },
    ],
  },
  {
    make: 'Mini',
    vehicles: [
      { id: 'mini-se',          make: 'Mini', model: 'Cooper SE',       year: 2024, batteryCapacityKwh: 32.6, rangeKm: 234, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 13.9, maxChargeRateKw: 50  },
      { id: 'mini-countryman',  make: 'Mini', model: 'Countryman SE',   year: 2024, batteryCapacityKwh: 64.7, rangeKm: 462, connectorTypes: ['CCS', 'Type2'], efficiencyKwhPer100km: 14.0, maxChargeRateKw: 95  },
    ],
  },
  {
    make: 'Nissan',
    vehicles: [
      { id: 'nissan-leaf',  make: 'Nissan', model: 'Leaf e+',  year: 2022, batteryCapacityKwh: 62, rangeKm: 385, connectorTypes: ['CHAdeMO', 'Type1'], efficiencyKwhPer100km: 16.1, maxChargeRateKw: 100 },
    ],
  },
];

export function VehicleScreen() {
  const vehicle           = useStore((s) => s.vehicle);
  const fleet             = useStore((s) => s.fleet);
  const batteryPct        = useStore((s) => s.batteryPct);
  const vehicleBatteries  = useStore((s) => s.vehicleBatteries);
  const setVehicle        = useStore((s) => s.setVehicle);
  const addFleetVehicle   = useStore((s) => s.addFleetVehicle);
  const setBatteryPct     = useStore((s) => s.setBatteryPct);
  const setVehicleBattery = useStore((s) => s.setVehicleBattery);

  const scrollRef = useRef<ScrollViewType>(null);
  const [pendingVehicle, setPendingVehicle] = useState<EVVehicle | null>(null);
  const [sliderValue, setSliderValue] = useState(
    vehicle ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct) : batteryPct
  );
  const [searchText, setSearchText] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const displayVehicle = pendingVehicle ?? vehicle;
  const estRangeKm = displayVehicle
    ? Math.round(displayVehicle.rangeKm * (sliderValue / 100) * 0.85)
    : 0;

  function handleConfirm() {
    const savedVehicle = pendingVehicle ?? vehicle;
    const pct = Math.round(sliderValue);
    if (pendingVehicle) {
      setVehicle(pendingVehicle);
      const alreadyInFleet = fleet.some(
        (v) => v.make === pendingVehicle.make && v.model === pendingVehicle.model
      );
      if (!alreadyInFleet) addFleetVehicle(pendingVehicle, pct);
    }
    setBatteryPct(pct);
    if (savedVehicle) setVehicleBattery(savedVehicle.make + ':' + savedVehicle.model, pct);
    setPendingVehicle(null);
    Alert.alert('Saved', `${savedVehicle?.make} ${savedVehicle?.model} · ${pct}% battery set.`);
  }

  const isDirty = pendingVehicle !== null || Math.round(sliderValue) !== batteryPct;
  const color   = batteryColor(sliderValue);

  const filtered = searchText.trim()
    ? EV_CATALOGUE.map((g) => ({
        ...g,
        vehicles: g.vehicles.filter(
          (v) =>
            v.make.toLowerCase().includes(searchText.toLowerCase()) ||
            v.model.toLowerCase().includes(searchText.toLowerCase())
        ),
      })).filter((g) => g.vehicles.length > 0)
    : EV_CATALOGUE;

  function toggleCollapse(make: string) {
    setCollapsed((prev) => ({ ...prev, [make]: !prev[make] }));
  }

  return (
    <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.content}>

      {/* ── Active vehicle card ── */}
      {displayVehicle ? (
        <View style={styles.activeCard}>
          <View style={styles.activeHeader}>
            <View style={styles.vehicleIconBox}>
              <MaterialCommunityIcons name="battery-charging" size={22} color="#3b82f6" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vehicleName}>{displayVehicle.make} {displayVehicle.model}</Text>
              <Text style={styles.vehicleYear}>{displayVehicle.year}</Text>
            </View>
            {pendingVehicle && (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>Unsaved</Text>
              </View>
            )}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{displayVehicle.batteryCapacityKwh} kWh</Text>
              <Text style={styles.statLabel}>Battery</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{displayVehicle.rangeKm} km</Text>
              <Text style={styles.statLabel}>Full range</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{displayVehicle.maxChargeRateKw} kW</Text>
              <Text style={styles.statLabel}>Max charge</Text>
            </View>
          </View>

          <View style={styles.connectorRow}>
            {displayVehicle.connectorTypes.map((ct) => (
              <View key={ct} style={styles.connChip}>
                <Text style={styles.connChipText}>{CONNECTOR_LABELS[ct] ?? ct}</Text>
              </View>
            ))}
          </View>

          {/* Battery slider */}
          <View style={styles.batterySection}>
            <View style={styles.batteryLabelRow}>
              <Text style={styles.batteryLabel}>Current battery</Text>
              <Text style={[styles.batteryValue, { color }]}>{Math.round(sliderValue)}%</Text>
            </View>
            <Slider
              style={styles.slider}
              minimumValue={1}
              maximumValue={100}
              step={1}
              value={sliderValue}
              onValueChange={setSliderValue}
              minimumTrackTintColor={color}
              maximumTrackTintColor="#252840"
              thumbTintColor={color}
            />
            <View style={styles.sliderLabels}>
              <Text style={styles.sliderLabelText}>1%</Text>
              <View style={styles.rangeEstimate}>
                <MaterialCommunityIcons name="navigation-variant" size={11} color="#8b8fa8" />
                <Text style={styles.rangeEstimateText}>~{estRangeKm} km range</Text>
              </View>
              <Text style={styles.sliderLabelText}>100%</Text>
            </View>
          </View>

          {isDirty ? (
            <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
              <MaterialCommunityIcons name="check" size={16} color="#fff" />
              <Text style={styles.confirmBtnText}>
                Save {pendingVehicle ? `${pendingVehicle.make} ${pendingVehicle.model}` : 'Battery'} · {Math.round(sliderValue)}%
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.savedRow}>
              <MaterialCommunityIcons name="check-circle" size={13} color="#22c55e" />
              <Text style={styles.savedText}>{vehicle?.make} {vehicle?.model} · {batteryPct}% saved</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.noVehicleBox}>
          <MaterialCommunityIcons name="battery" size={40} color="#4b4f6a" style={{ marginBottom: 12 }} />
          <Text style={styles.noVehicleText}>Select your EV to enable range tracking and smart route analysis.</Text>
        </View>
      )}

      {/* ── Search ── */}
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={14} color="#8b8fa8" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search make or model…"
          placeholderTextColor="#4b4f6a"
          value={searchText}
          onChangeText={setSearchText}
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText('')}>
            <MaterialCommunityIcons name="close" size={14} color="#8b8fa8" />
          </TouchableOpacity>
        )}
      </View>

      {/* ── Manufacturer groups ── */}
      {filtered.map((group) => (
        <View key={group.make} style={styles.group}>
          <TouchableOpacity style={styles.groupHeader} onPress={() => toggleCollapse(group.make)}>
            <Text style={styles.groupMake}>{group.make}</Text>
            <View style={styles.groupRight}>
              <Text style={styles.groupCount}>{group.vehicles.length} model{group.vehicles.length !== 1 ? 's' : ''}</Text>
              <MaterialCommunityIcons name={collapsed[group.make] ? 'chevron-down' : 'chevron-up'} size={15} color="#4b4f6a" />
            </View>
          </TouchableOpacity>

          {!collapsed[group.make] && group.vehicles.map((v) => {
            const isActive  = vehicle?.id === v.id && !pendingVehicle;
            const isPending = pendingVehicle?.id === v.id;
            return (
              <TouchableOpacity
                key={v.id}
                style={[styles.vehicleRow, isActive && styles.vehicleRowActive, isPending && styles.vehicleRowPending]}
                onPress={() => {
                  if (vehicle?.id === v.id && !pendingVehicle) return;
                  setPendingVehicle(v);
                  scrollRef.current?.scrollTo({ y: 0, animated: true });
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.vehicleRowName}>{v.model}</Text>
                  <Text style={styles.vehicleRowSub}>{v.rangeKm} km · {v.batteryCapacityKwh} kWh · {v.maxChargeRateKw} kW max</Text>
                  <View style={styles.connectorRowSm}>
                    {v.connectorTypes.map((ct) => (
                      <View key={ct} style={styles.connChipSm}>
                        <Text style={styles.connChipSmText}>{ct}</Text>
                      </View>
                    ))}
                  </View>
                </View>
                {isActive  && <MaterialCommunityIcons name="check-circle" size={18} color="#22c55e" />}
                {isPending && <MaterialCommunityIcons name="circle-outline" size={18} color="#3b82f6" />}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      <View style={{ height: 20 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#0f1117' },
  content: { padding: 16, paddingBottom: 48 },

  activeCard: {
    backgroundColor: '#1a1d2e', borderRadius: 16, padding: 18, marginBottom: 20,
    borderWidth: 1, borderColor: '#3b82f630',
  },
  activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  vehicleIconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#3b82f618', alignItems: 'center', justifyContent: 'center' },
  vehicleName: { fontSize: 17, fontWeight: '700', color: '#e8eaf0' },
  vehicleYear: { fontSize: 12, color: '#8b8fa8', marginTop: 1 },
  pendingBadge: {
    backgroundColor: '#f59e0b18', borderColor: '#f59e0b44', borderWidth: 1,
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  pendingBadgeText: { fontSize: 10, color: '#fbbf24', fontWeight: '700' },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: '#252840', borderRadius: 10, padding: 10, alignItems: 'center' },
  statValue: { fontSize: 14, fontWeight: '700', color: '#e8eaf0' },
  statLabel: { fontSize: 10, color: '#8b8fa8', marginTop: 2 },

  connectorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16 },
  connChip: { backgroundColor: '#3b82f618', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  connChipText: { color: '#60a5fa', fontSize: 11, fontWeight: '600' },

  batterySection: { marginBottom: 14 },
  batteryLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  batteryLabel: { color: '#8b8fa8', fontSize: 13 },
  batteryValue: { fontSize: 22, fontWeight: '800' },
  slider: { width: '100%', height: 40 },
  sliderLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -6 },
  sliderLabelText: { fontSize: 10, color: '#4b4f6a' },
  rangeEstimate: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#252840', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  rangeEstimateText: { fontSize: 11, color: '#e8eaf0', fontWeight: '600' },

  confirmBtn: { backgroundColor: '#3b82f6', borderRadius: 12, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  confirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  savedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  savedText: { fontSize: 12, color: '#22c55e' },

  noVehicleBox: {
    backgroundColor: '#1a1d2e', borderRadius: 16, padding: 24,
    alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#1e2235',
  },
  noVehicleText: { fontSize: 13, color: '#8b8fa8', textAlign: 'center', lineHeight: 20 },

  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#1a1d2e', borderRadius: 12, borderWidth: 1, borderColor: '#1e2235',
    paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16,
  },
  searchInput: { flex: 1, color: '#e8eaf0', fontSize: 14 },

  group: { marginBottom: 8 },
  groupHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, paddingHorizontal: 4, marginBottom: 4,
  },
  groupMake: { fontSize: 13, fontWeight: '700', color: '#e8eaf0', letterSpacing: 0.3 },
  groupRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupCount: { fontSize: 11, color: '#4b4f6a' },

  vehicleRow: {
    backgroundColor: '#1a1d2e', borderRadius: 12, padding: 14, marginBottom: 6,
    borderWidth: 1, borderColor: '#1e2235', flexDirection: 'row', alignItems: 'center',
  },
  vehicleRowActive:   { borderColor: '#22c55e44', backgroundColor: '#22c55e08' },
  vehicleRowPending:  { borderColor: '#3b82f644', backgroundColor: '#3b82f608' },
  vehicleRowName: { fontSize: 14, fontWeight: '600', color: '#e8eaf0', marginBottom: 3 },
  vehicleRowSub:  { fontSize: 11, color: '#8b8fa8', marginBottom: 6 },
  connectorRowSm: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  connChipSm: { backgroundColor: '#252840', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  connChipSmText: { color: '#8b8fa8', fontSize: 9, fontWeight: '600' },
});
