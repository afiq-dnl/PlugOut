import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, Modal, FlatList, SafeAreaView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import type { EVVehicle } from '../../core/types';

interface Props {
  selectedId?: string;
  onSelect: (vehicle: EVVehicle) => void;
}

export function VehicleSelector({ selectedId, onSelect }: Props) {
  const C = useThemeColors();
  const fleet   = useStore(s => s.fleet);
  const vehicle = useStore(s => s.vehicle);
  const [open, setOpen] = useState(false);

  const effectiveId = selectedId ?? vehicle?.id;
  const selected = fleet.find(v => v.id === effectiveId) ?? vehicle;

  if (!fleet.length && !vehicle) return null;

  const vehicles = fleet.length ? fleet : vehicle ? [vehicle] : [];

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: S.sm,
          paddingVertical: S.sm,
          paddingHorizontal: S.md,
          borderRadius: R.full,
          borderWidth: 1,
          borderColor: C.border,
          backgroundColor: C.card,
          alignSelf: 'flex-start',
        }}
      >
        <MaterialCommunityIcons name="car-electric" size={15} color={C.accentFg} />
        <Text style={[T.label, { color: C.text }]} numberOfLines={1}>
          {selected ? `${selected.make} ${selected.model}` : 'Select vehicle'}
        </Text>
        {vehicles.length > 1 && (
          <MaterialCommunityIcons name="chevron-down" size={14} color={C.textMuted} />
        )}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: '#00000060' }}
          activeOpacity={1}
          onPress={() => setOpen(false)}
        />
        <SafeAreaView style={{ backgroundColor: C.surface }}>
          <View style={{ padding: S.lg, borderBottomWidth: 1, borderColor: C.border }}>
            <Text style={[T.titleSm, { color: C.text }]}>Select Vehicle</Text>
          </View>
          <FlatList
            data={vehicles}
            keyExtractor={v => v.id}
            renderItem={({ item }) => {
              const isActive = item.id === effectiveId;
              return (
                <TouchableOpacity
                  onPress={() => { onSelect(item); setOpen(false); }}
                  activeOpacity={0.8}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: S.md,
                    padding: S.lg,
                    borderBottomWidth: 1,
                    borderColor: C.border,
                    backgroundColor: isActive ? C.accentDim : 'transparent',
                  }}
                >
                  <MaterialCommunityIcons
                    name="car-electric"
                    size={22}
                    color={isActive ? C.accentFg : C.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[T.titleSm, { color: C.text }]}>
                      {item.make} {item.model}
                    </Text>
                    <Text style={[T.caption, { color: C.textMuted }]}>
                      {item.year} · {item.batteryCapacityKwh} kWh
                    </Text>
                  </View>
                  {isActive && (
                    <MaterialCommunityIcons name="check-circle" size={18} color={C.accentFg} />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}
