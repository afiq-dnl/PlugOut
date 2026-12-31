/**
 * Where to? Its own component so that typing redraws only this page and not the map behind it,
 * which was slow enough to lose letters. Saved places are added, renamed and removed here too.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { GeoResult, searchPlaces } from '../../core/services/geocodingService';
import { getRecentDestinations } from '../../core/services/recentDestinations';
import type { Coordinates, EVCharger } from '../../core/types';
import { fmtKm, isRestricted, nameMatches, placeName } from '../../core/utils/chargers';
import { chargerSaveId, NAME_MAX, sortPlaces, type SavedPlace } from '../../core/utils/savedPlaces';
import { useSaved } from '../../core/store/saved';
import { haversineKm, uuidv4 } from '../../core/utils';
import { Btn, CircleBtn, Field, H3, List, Page, Row, Sheet, Sub, type IconName } from '../../components/ui/kit';
import { useThemeColors } from '../../core/hooks/useThemeColors';

/** The place being looked up: a new one, or a saved one getting a new address. */
type Finding = Pick<SavedPlace, 'id' | 'kind' | 'name'>;
const HOME: Finding = { id: 'home', kind: 'home', name: 'Home' };
const WORK: Finding = { id: 'work', kind: 'work', name: 'Work' };
const ICONS: Record<SavedPlace['kind'], IconName> = { home: 'home', work: 'briefcase-outline', place: 'bookmark-outline', charger: 'heart' };

export default function SearchPage({ chargers, from, onClose, onPlace, onSaved, onCharger }: {
  chargers: EVCharger[];
  from: Coordinates | null;
  onClose: () => void;
  onPlace: (place: GeoResult) => void;
  onSaved: (place: SavedPlace) => void;
  onCharger: (charger: EVCharger) => void;
}) {
  const C = useThemeColors();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ q: string; places: GeoResult[] }>({ q: '', places: [] });
  const [recent, setRecent] = useState<GeoResult[]>([]);
  const [finding, setFinding] = useState<Finding | null>(null);
  const [naming, setNaming] = useState<{ place: SavedPlace; isNew: boolean } | null>(null);
  const [name, setName] = useState('');
  const saved = useSaved(s => s.places);
  const put = useSaved(s => s.put);
  const remove = useSaved(s => s.remove);
  const latest = useRef('');
  const q = text.trim();
  latest.current = q;

  useEffect(() => {
    getRecentDestinations().then(setRecent).catch(() => {});
    useSaved.getState().refresh();
  }, []);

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
  const places = useMemo(() => sortPlaces(saved), [saved]);
  const home = places.find(p => p.kind === 'home');
  const work = places.find(p => p.kind === 'work');
  const favourites = useMemo(() => {
    const byId = new Map(chargers.map(c => [chargerSaveId(c.id), c]));
    return saved.filter(p => p.kind === 'charger').map(place => ({ place, charger: byId.get(place.id) }));
  }, [saved, chargers]);
  const savedMatches = q ? places.filter(p => nameMatches(p.name, q)) : [];

  const choose = (go: () => void) => { Keyboard.dismiss(); go(); };
  const find = (f: Finding | null) => { setText(''); setFinding(f); };
  const back = () => (finding ? find(null) : choose(onClose));

  function openNaming(place: SavedPlace, isNew: boolean) {
    Keyboard.dismiss();
    setName(place.name);
    setNaming({ place, isNew });
  }

  // Home, Work and a saved place's new address need no name. A new place does.
  function pick(coordinates: Coordinates, address?: string) {
    if (!finding) return;
    const place: SavedPlace = { ...finding, address: address?.slice(0, 400), coordinates };
    if (!finding.name) { openNaming(place, true); return; }
    Keyboard.dismiss();
    put(place);
    find(null);
  }

  function saveName() {
    if (!naming || !name.trim()) return;
    put({ ...naming.place, name: name.trim() });
    setNaming(null);
    find(null);
  }

  const savedRow = (p: SavedPlace) => (
    <Row key={p.id} icon={ICONS[p.kind]} title={p.name} titleLines={1} sub={p.address ?? 'Where you were when you saved it'}
      onPress={() => choose(() => onSaved(p))}
      actions={<CircleBtn icon="pencil-outline" label={`Edit ${p.name}`} onPress={() => openNaming(p, false)} />} />
  );
  const addRow = (f: Finding, title: string) => <Row key={f.id} icon={f.kind === 'place' ? 'plus' : ICONS[f.kind]} title={title} onPress={() => find(f)} />;
  const nothing = !loading && found.places.length === 0 && q.length > 2;
  const renaming = naming && naming.place.kind === 'place';

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]} accessibilityViewIsModal>
      <Page onBack={back} inTabs>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <CircleBtn icon="chevron-left" label="Back" onPress={back} />
          <View style={{ flex: 1 }}>
            <Field key={finding ? 'find' : 'go'} label={!finding ? 'Where to?' : finding.name ? `Where is ${finding.kind === 'place' ? finding.name : finding.name.toLowerCase()}?` : 'Which place?'}
              value={text} onChange={setText} autoFocus autoCorrect={false} returnKeyType="search" placeholder={finding ? 'Address, building or area' : 'Place, address or charger'}
              right={loading ? <ActivityIndicator color={C.accentFg} /> : text ? <CircleBtn icon="close" label="Clear" size={32} bg="transparent" onPress={() => setText('')} /> : undefined} />
          </View>
        </View>
        {finding ? (
          <List>
            {!q && from ? <Row icon="crosshairs-gps" title="Use where I am now" onPress={() => pick(from)} /> : null}
            {(q ? found.places : recent).map((r, i) => <Row key={`f${i}`} icon={q ? 'map-marker' : 'history'} title={r.label} onPress={() => pick(r.coordinates, r.label)} />)}
            {nothing ? <Sub style={{ paddingVertical: 16 }}>Nothing found yet. Try the street, building or town.</Sub> : null}
          </List>
        ) : q ? (
          <List>
            {savedMatches.map(savedRow)}
            {matches.map(c => (
              <Row key={c.id} icon="lightning-bolt" title={placeName(c)} titleLines={1}
                sub={[isRestricted(c) ? 'Charger, restricted access' : 'Charger', from ? fmtKm(haversineKm(from, c.coordinates)) : null].filter(Boolean).join(', ')}
                onPress={() => choose(() => onCharger(c))} />
            ))}
            {found.places.map((r, i) => <Row key={`r${i}`} icon="map-marker" title={r.label} onPress={() => choose(() => onPlace(r))} />)}
            {nothing && matches.length === 0 && savedMatches.length === 0
              ? <Sub style={{ paddingVertical: 16 }}>Nothing found yet. Try the street, building or town.</Sub> : null}
          </List>
        ) : (
          <>
            <H3 style={{ marginTop: 10 }}>Saved places</H3>
            <List>
              {home ? savedRow(home) : addRow(HOME, 'Add home')}
              {work ? savedRow(work) : addRow(WORK, 'Add work')}
              {places.filter(p => p.kind === 'place').map(savedRow)}
              {addRow({ id: uuidv4(), kind: 'place', name: '' }, 'Add another place')}
            </List>
            <H3 style={{ marginTop: 18 }}>Favourite chargers</H3>
            {favourites.length > 0 ? (
              <List>
                {favourites.map(({ place, charger }) => (
                  <Row key={place.id} icon="heart" title={place.name} titleLines={1}
                    sub={[from ? fmtKm(haversineKm(from, place.coordinates)) : null, charger?.status === 'offline' ? 'out of service' : null].filter(Boolean).join(', ') || undefined}
                    onPress={() => choose(() => (charger ? onCharger(charger) : onSaved(place)))} />
                ))}
              </List>
            ) : <Sub style={{ marginTop: 6 }}>Tap the heart on a charger to keep it here.</Sub>}
            {recent.length > 0 && (
              <>
                <H3 style={{ marginTop: 18 }}>Recent</H3>
                <List>{recent.map((r, i) => <Row key={i} icon="history" title={r.label} titleLines={1} onPress={() => choose(() => onPlace(r))} />)}</List>
              </>
            )}
          </>
        )}
      </Page>

      <Sheet visible={!!naming} onClose={() => setNaming(null)} title={naming?.isNew ? 'Name this place' : naming?.place.name}
        footer={renaming ? <Btn label="Save" disabled={!name.trim()} onPress={saveName} /> : undefined}>
        {naming?.place.address ? <Sub style={{ marginBottom: 12 }}>{naming.place.address}</Sub> : null}
        {renaming ? (
          <Field onSheet label="Name" value={name} onChange={setName} autoFocus={naming.isNew} maxLength={NAME_MAX} placeholder="Gym, Mum's house, office" returnKeyType="done" onSubmitEditing={saveName} />
        ) : null}
        {naming && !naming.isNew ? (
          <List style={{ marginTop: 6 }}>
            <Row icon="map-marker" title="Change address" chevron onPress={() => { const { id, kind, name: n } = naming.place; setNaming(null); find({ id, kind, name: n }); }} />
            <Row icon="delete-outline" title="Remove" danger onPress={() => { remove(naming.place.id); setNaming(null); }} />
          </List>
        ) : null}
      </Sheet>
    </View>
  );
}
