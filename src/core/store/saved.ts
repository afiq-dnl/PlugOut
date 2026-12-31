import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../services/supabase';
import { change, chargerSaveId, sync, type SavedOp, type SavedPlace, type SavedRemote } from '../utils/savedPlaces';

/** One list per account, so nobody sees another person's home on a shared phone. */
export const SAVED_KEY_PREFIX = '@plugout/saved_places_v1:';

const remoteFor = (uid: string): SavedRemote => ({
  put: async p => {
    const { error } = await supabase.from('saved_places').upsert({
      user_id: uid, id: p.id, kind: p.kind, name: p.name, address: p.address ?? null,
      latitude: p.coordinates.latitude, longitude: p.coordinates.longitude,
    }, { onConflict: 'user_id,id' });
    if (error) throw error;
  },
  del: async id => {
    const { error } = await supabase.from('saved_places').delete().eq('user_id', uid).eq('id', id);
    if (error) throw error;
  },
  list: async () => {
    const { data, error } = await supabase.from('saved_places')
      .select('id, kind, name, address, latitude, longitude').eq('user_id', uid).order('created_at');
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, kind: r.kind, name: r.name, address: r.address ?? undefined,
      coordinates: { latitude: r.latitude, longitude: r.longitude },
    }));
  },
});

interface SavedStore {
  uid: string | null;
  places: SavedPlace[];
  pending: SavedOp[];
  /** Call when the signed-in person changes. */
  start: (uid: string | null) => Promise<void>;
  refresh: () => void;
  put: (p: SavedPlace) => void;
  remove: (id: string) => void;
}

let running = false;
let again = false;

export const useSaved = create<SavedStore>((set, get) => {
  const keep = () => {
    const { uid, places, pending } = get();
    if (uid) AsyncStorage.setItem(SAVED_KEY_PREFIX + uid, JSON.stringify({ places, pending })).catch(() => {});
  };
  // One at a time. Asked for again meanwhile (a new change, another account): run once more afterwards.
  const refresh = () => {
    const uid = get().uid;
    if (!uid) return;
    if (running) { again = true; return; }
    running = true;
    const mine = () => get().uid === uid;
    sync(
      () => (mine() ? get() : { places: [], pending: [] }),
      s => { if (mine()) { set(s); keep(); } },
      remoteFor(uid),
    ).then(ok => {
      running = false;
      const more = again || (ok && get().pending.length > 0);
      again = false;
      if (more) refresh();
    });
  };
  const apply = (op: SavedOp) => { set(change(get(), op)); keep(); refresh(); };

  return {
    uid: null, places: [], pending: [],
    start: async uid => {
      if (uid === get().uid) return;
      const old = get();
      // Signed out: the list is in the account, so it leaves the phone, unless some of it was never sent.
      if (old.uid && old.pending.length === 0) AsyncStorage.removeItem(SAVED_KEY_PREFIX + old.uid).catch(() => {});
      set({ uid, places: [], pending: [] });
      if (!uid) return;
      try {
        const raw = await AsyncStorage.getItem(SAVED_KEY_PREFIX + uid);
        const was = raw ? JSON.parse(raw) as Pick<SavedStore, 'places' | 'pending'> : null;
        if (was && get().uid === uid) {
          // Anything saved in the moment before this finished loading goes on top.
          const early = get().pending;
          set(early.reduce(change, { places: was.places ?? [], pending: was.pending ?? [] }));
        }
      } catch { /* start with an empty list */ }
      refresh();
    },
    refresh,
    put: place => apply({ type: 'put', place }),
    remove: id => apply({ type: 'del', id }),
  };
});

/** Adds a charger to the favourites, or takes it off. */
export function toggleFavourite(charger: { id: string; coordinates: SavedPlace['coordinates'] }, name: string, address?: string) {
  const { places, put, remove } = useSaved.getState();
  const id = chargerSaveId(charger.id);
  if (places.some(p => p.id === id)) remove(id);
  else put({ id, kind: 'charger', name: name.slice(0, 200), address: address?.slice(0, 400) || undefined, coordinates: charger.coordinates });
}
