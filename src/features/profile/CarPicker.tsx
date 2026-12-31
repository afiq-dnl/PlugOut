// Choosing a car: brand, then model. Used when signing up and when adding a car later.
import React, { useState } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { BrandLogo } from '../../components/BrandLogo';
import { Field, H1, H3, List, Page, Row, Sub, TopBar, cardBg } from '../../components/ui/kit';
import { carPhoto } from '../../core/data/carArt';
import { MALAYSIAN_EVS, type EVBrand, type EVModelSpec } from '../../core/data/malaysianEVs';
import { useThemeColors } from '../../core/hooks/useThemeColors';

const POPULAR = ['BYD', 'Tesla', 'Proton', 'BMW', 'Hyundai', 'Volvo']
  .map(m => MALAYSIAN_EVS.find(b => b.make === m)).filter((b): b is EVBrand => !!b);

export function BrandPicker({ onPick, onBack, note, inTabs }: { onPick: (b: EVBrand) => void; onBack: () => void; note?: string; inTabs?: boolean }) {
  const C = useThemeColors();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const brands = MALAYSIAN_EVS.filter(b => b.make.toLowerCase().includes(q)).sort((x, y) => x.make.localeCompare(y.make));
  return (
    <Page onBack={onBack} inTabs={inTabs}>
      <TopBar onBack={onBack} right={note ? <Sub>{note}</Sub> : undefined} />
      <H1>What do you drive?</H1>
      <View style={{ marginTop: 18 }}>
        <Field label="Search brands" value={query} onChange={setQuery} placeholder="BYD, Tesla, Proton" autoCorrect={false} />
      </View>
      {!q && (
        <View style={s.tiles}>
          {POPULAR.map(b => (
            <TouchableOpacity key={b.make} onPress={() => onPick(b)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={b.make}
              style={[s.tile, { backgroundColor: cardBg(C) }]}>
              <BrandLogo make={b.make} size={42} />
              <H3>{b.make}</H3>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {!q && <H3 style={{ marginTop: 26, marginBottom: 4 }}>All brands</H3>}
      {brands.length === 0
        ? <Sub style={{ marginTop: 20 }}>No brand called "{query.trim()}" yet.</Sub>
        : <List>{brands.map(b => <Row key={b.make} left={<BrandLogo make={b.make} size={42} />} title={b.make} sub={`${b.models.length} ${b.models.length === 1 ? 'model' : 'models'}`} chevron onPress={() => onPick(b)} />)}</List>}
    </Page>
  );
}

export function ModelPicker({ brand, onPick, onBack, note, inTabs }: { brand: EVBrand; onPick: (m: EVModelSpec) => void; onBack: () => void; note?: string; inTabs?: boolean }) {
  const C = useThemeColors();
  return (
    <Page onBack={onBack} inTabs={inTabs}>
      <TopBar onBack={onBack} right={note ? <Sub>{note}</Sub> : undefined} />
      <H1 style={{ marginBottom: 18 }}>Which {brand.make}?</H1>
      <View style={{ gap: 10 }}>
        {brand.models.map(m => (
          <TouchableOpacity key={m.model} onPress={() => onPick(m)} activeOpacity={0.75} accessibilityRole="button" style={[s.model, { backgroundColor: cardBg(C) }]}>
            <View style={{ flex: 1 }}>
              <H3>{m.model}</H3>
              <Sub>{m.rangeKm} km range, charges at up to {m.maxChargeKw} kW</Sub>
            </View>
            <Image source={carPhoto(brand.make, m.model)} style={s.photo} resizeMode="contain" accessible={false} />
          </TouchableOpacity>
        ))}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  tile:  { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, minHeight: 70 },
  model: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingLeft: 16, paddingRight: 8, paddingVertical: 10, minHeight: 92 },
  photo: { width: 132, height: 74 },
});
