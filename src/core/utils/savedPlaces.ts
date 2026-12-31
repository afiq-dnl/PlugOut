/**
 * Favourite chargers and saved places. Changes are kept on the phone at once and queued, then sent to
 * the account, so saving works without internet. No React Native in here: tested by saved-places.tests.js.
 */
export type SavedKind = 'home' | 'work' | 'place' | 'charger';
export interface SavedPlace {
  /** 'home' and 'work' are their own ids, so there is only ever one of each. Chargers are 'charger:<id>'. */
  id: string;
  kind: SavedKind;
  name: string;
  address?: string;
  coordinates: { latitude: number; longitude: number };
}
export type SavedOp = { type: 'put'; place: SavedPlace } | { type: 'del'; id: string };
export interface SavedState { places: SavedPlace[]; pending: SavedOp[] }
export interface SavedRemote {
  put: (p: SavedPlace) => Promise<void>;
  del: (id: string) => Promise<void>;
  list: () => Promise<SavedPlace[]>;
}

export const NAME_MAX = 40;
export const chargerSaveId = (chargerId: string) => `charger:${chargerId}`;
const opId = (op: SavedOp) => (op.type === 'put' ? op.place.id : op.id);

/** Applies a change to the list, and queues it. A newer change to the same item replaces the queued one. */
export function change(state: SavedState, op: SavedOp): SavedState {
  const id = opId(op);
  const at = state.places.findIndex(p => p.id === id);
  const places = op.type === 'del' ? state.places.filter(p => p.id !== id)
    : at >= 0 ? state.places.map(p => (p.id === id ? op.place : p))
    : [...state.places, op.place];
  return { places, pending: [...state.pending.filter(o => opId(o) !== id), op] };
}

/** A change the database will never accept. Dropped, or it would block every later one. */
const refused = (e: unknown) => /^(22|23)/.test(String((e as { code?: string } | null)?.code ?? ''));

/**
 * Sends the queued changes in order, then takes the account's list. If anything fails, what is left
 * stays queued and the phone keeps its own list.
 */
export async function sync(get: () => SavedState, set: (s: Partial<SavedState>) => void, remote: SavedRemote): Promise<boolean> {
  try {
    for (let op = get().pending[0]; op; op = get().pending[0]) {
      const sending = op;
      try { await (sending.type === 'put' ? remote.put(sending.place) : remote.del(sending.id)); }
      catch (e) { if (!refused(e)) return false; }
      set({ pending: get().pending.filter(o => o !== sending) });
    }
    const places = await remote.list();
    // Something saved while the list was loading is not in it yet.
    if (get().pending.length === 0) set({ places });
    return true;
  } catch { return false; }
}

/** Home, Work, then the rest in the order they were added. */
export function sortPlaces(places: SavedPlace[]): SavedPlace[] {
  const rank = (p: SavedPlace) => (p.kind === 'home' ? 0 : p.kind === 'work' ? 1 : 2);
  return places.filter(p => p.kind !== 'charger').sort((a, b) => rank(a) - rank(b));
}
