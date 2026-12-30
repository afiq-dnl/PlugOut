/**
 * Where to? Its own component so that typing redraws only this page and not the map behind it,
 * which was slow enough to lose letters.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { GeoResult, searchPlaces } from '../../core/services/geocodingService';
import { getRecentDestinations } from '../../core/services/recentDestinations';
import type { Coordinates, EVCharger } from '../../core/types';
import { fmtKm, isRestricted, nameMatches, placeName } from '../../core/utils/chargers';
import { haversineKm } from '../../core/utils';
import { CircleBtn, Field, H3, List, Page, Row, Sub } from '../../components/ui/kit';
import { useThemeColors } from '../../core/hooks/useThemeColors';

export default function SearchPage({ chargers, from, onClose, onPlace, onCharger }: {
  chargers: EVCharger[];
  from: Coordinates | null;
  onClose: () => void;
  onPlace: (place: GeoResult) => void;
  onCharger: (charger: EVCharger) => void;
}) {
  const C = useThemeColors();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ q: string; places: GeoResult[] }>({ q: '', places: [] });
  const [recent, setRecent] = useState<GeoResult[]>([]);
  const latest = useRef('');
  const q = text.trim();
  latest.current = q;

  useEffect(() => { getRecentDestinations().then(setRecent).catch(() => {}); }, []);

  // Look places up once typing pauses. An answer to an older question is dropped.
  useEffect(() => {
    if (!q) return;
    const timer = setTimeout(async () => {
      const places = await searchPlaces(q).catch(() => [] as GeoResult[]);
      if (latest.current === q) setFound({ q, places });
    }, 500);
    return () => clearTimeout(timer);
  }, [q]);

  const loading = q !== '' && found.q !== q;
  const matches = useMemo(() => {
    if (q.length < 2) return [];
    const hits = chargers.filter(c => nameMatches(c.name, q));
    if (from) hits.sort((a, b) => haversineKm(from, a.coordinates) - haversineKm(from, b.coordinates));
    return hits.slice(0, 4);
  }, [q, chargers, from]);

  const choose = (go: () => void) => { Keyboard.dismiss(); go(); };
  const back = () => choose(onClose);

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]} accessibilityViewIsModal>
      <Page onBack={back} inTabs>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <CircleBtn icon="chevron-left" label="Back" onPress={back} />
          <View style={{ flex: 1 }}>
            <Field label="Where to?" value={text} onChange={setText} autoFocus autoCorrect={false} returnKeyType="search" placeholder="Place, address or charger"
              right={loading ? <ActivityIndicator color={C.accentFg} /> : text ? <CircleBtn icon="close" label="Clear" size={32} bg="transparent" onPress={() => setText('')} /> : undefined} />
          </View>
        </View>
        {q ? (
          <List>
            {matches.map(c => (
              <Row key={c.id} icon="lightning-bolt" title={placeName(c)} titleLines={1}
                sub={[isRestricted(c) ? 'Charger, restricted access' : 'Charger', from ? fmtKm(haversineKm(from, c.coordinates)) : null].filter(Boolean).join(', ')}
                onPress={() => choose(() => onCharger(c))} />
            ))}
            {found.places.map((r, i) => <Row key={`r${i}`} icon="map-marker" title={r.label} onPress={() => choose(() => onPlace(r))} />)}
            {!loading && found.places.length === 0 && matches.length === 0 && q.length > 2
              ? <Sub style={{ paddingVertical: 16 }}>Nothing found yet. Try the street, building or town.</Sub> : null}
          </List>
        ) : recent.length > 0 ? (
          <>
            <H3 style={{ marginTop: 10 }}>Recent</H3>
            <List>{recent.map((r, i) => <Row key={i} icon="history" title={r.label} titleLines={1} onPress={() => choose(() => onPlace(r))} />)}</List>
          </>
        ) : <Sub style={{ marginTop: 14 }}>Places you go to will show up here.</Sub>}
      </Page>
    </View>
  );
}
