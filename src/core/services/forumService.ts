import AsyncStorage from '@react-native-async-storage/async-storage';
import { ForumThread, ForumReply, ForumCategory, EVVehicle, ChargingSession } from '../types';
import { STORAGE_KEYS } from '../storage/keys';

const THREADS_KEY = STORAGE_KEYS.FORUM_THREADS;
const REPLIES_KEY = STORAGE_KEYS.FORUM_REPLIES;

// ─── ID generator (no UUID lib needed) ────────────────────────────────────────
function genId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ─── Reputation tag computation ───────────────────────────────────────────────
export function computeReputationTags(
  vehicle: EVVehicle | null,
  sessions: ChargingSession[],
  postedCount = 0,
  receivedUpvotes = 0
): string[] {
  const tags: string[] = [];

  if (vehicle) tags.push(`${vehicle.make} ${vehicle.model} Owner`);

  const sc = sessions.length;
  if (sc >= 50)      tags.push('Road Warrior');
  else if (sc >= 20) tags.push('Experienced EV Driver');
  else if (sc >= 5)  tags.push('EV Enthusiast');

  if (receivedUpvotes >= 50)   tags.push('Community Expert');
  else if (postedCount >= 5)   tags.push('Active Contributor');

  return tags;
}

// ─── Seed threads (shown before anyone posts) ─────────────────────────────────
// Real Malaysian EV community scenarios
const SEED_THREADS: ForumThread[] = [
  {
    id: 'seed_1',
    title: 'Tips for PLUS Highway KL→Penang on single charge?',
    content:
      'Planning my first long-distance trip from KL to Penang next month in my BYD Atto 3. Total ~370 km — the car shows 410 km range but I know real-world is different. Anyone done this route? Which charging stops do you recommend and what SoC should I target when leaving each stop?',
    category: 'range_anxiety',
    authorId: 'seed_user_1',
    authorName: 'Azman R.',
    reputationTags: ['BYD Atto 3 Owner', 'Experienced EV Driver'],
    vehicleTag: 'BYD Atto 3',
    upvotes: 34,
    upvotedBy: [],
    replyCount: 12,
    isPinned: false,
    isSeed: true,
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'seed_2',
    title: "Tesla Model 3 LR front tyre chewing — any M'sian experience?",
    content:
      'My 2022 Model 3 LR has done 28,000 km and the front tyres (Michelin PS4S) are already at 3mm. Alignment was checked and is fine. Is this normal for the Model 3? The instant torque must be killing them. Has anyone switched to EV-rated tyres and seen a difference?',
    category: 'hardware',
    authorId: 'seed_user_2',
    authorName: 'Wei Liang T.',
    reputationTags: ['Tesla Model 3 Owner', 'Road Warrior'],
    vehicleTag: 'Tesla Model 3',
    upvotes: 47,
    upvotedBy: [],
    replyCount: 19,
    isPinned: false,
    isSeed: true,
    createdAt: Date.now() - 7 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'seed_3',
    title: '⚡ STATUS UPDATE: Sunway Pyramid DC Fast chargers (all 4 working)',
    content:
      'Just left Sunway Pyramid B2 carpark. All 4 ChargEV DC fast chargers (62 kW) are operational as of today. Parking was tight but manageable on a Sunday afternoon. Queue of about 15 min during lunch hour. Bring the ChargEV app — payment only through app, no walk-in.',
    category: 'local_updates',
    authorId: 'seed_user_3',
    authorName: 'Priya M.',
    reputationTags: ['Experienced EV Driver', 'Active Contributor'],
    vehicleTag: 'Hyundai Ioniq 5',
    upvotes: 61,
    upvotedBy: [],
    replyCount: 8,
    isPinned: true,
    isSeed: true,
    chargerId: 'ocm_sunway',
    chargerName: 'Sunway Pyramid B2 — ChargEV DC',
    createdAt: Date.now() - 6 * 60 * 60 * 1000,
  },
  {
    id: 'seed_4',
    title: 'Best time to charge to minimise electricity bill (TNB ToU tariff)',
    content:
      'Under TNB\'s E1 tariff for residential, the peak rate (7am–11pm) is RM 0.571/kWh. Off-peak (11pm–7am) is RM 0.286/kWh — exactly half. If you charge a 75 kWh battery from 20% to 80% (45 kWh), you save RM 12.83 per charge just by switching to overnight charging. Over a year (assuming weekly full charges) that\'s RM 667 saved.',
    category: 'charging_tips',
    authorId: 'seed_user_4',
    authorName: 'Hafizuddin K.',
    reputationTags: ['Community Expert', 'Road Warrior'],
    vehicleTag: 'Mercedes EQC',
    upvotes: 112,
    upvotedBy: [],
    replyCount: 23,
    isPinned: true,
    isSeed: true,
    createdAt: Date.now() - 14 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'seed_5',
    title: 'ChargEV vs JomCharge vs Tesla Supercharger — honest comparison',
    content:
      'After 2 years and 45,000 km in Malaysia, here\'s my honest take:\n\n**ChargEV**: Widest coverage, mixed reliability. DC chargers mostly fine, AC wall boxes sometimes offline. App is clunky but functional.\n\n**JomCharge**: Better app UX, reliability has improved a lot in 2024. Growing network especially in Klang Valley.\n\n**Tesla Supercharger**: Best-in-class reliability and speed. Only for Tesla unless using CCS adapter. KL coverage is now solid — KLCC, The Starhill, Bangsar Shopping Centre.',
    category: 'general',
    authorId: 'seed_user_5',
    authorName: 'Suresh N.',
    reputationTags: ['Tesla Model 3 Owner', 'Road Warrior', 'Community Expert'],
    vehicleTag: 'Tesla Model 3',
    upvotes: 89,
    upvotedBy: [],
    replyCount: 31,
    isPinned: false,
    isSeed: true,
    createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'seed_6',
    title: 'Ioniq 6 sudden 12V battery drain — anyone else?',
    content:
      'Third time this month my Ioniq 6 won\'t start in the morning — the main HV battery shows 65% but the 12V auxiliary is completely dead. Hyundai service says "no fault found" after charging it. Found some posts on US forums about a software bug but no official recall in Malaysia yet. Is this covered under the 5-year warranty?',
    category: 'hardware',
    authorId: 'seed_user_6',
    authorName: 'Amirul F.',
    reputationTags: ['Hyundai Ioniq 6 Owner', 'EV Enthusiast'],
    vehicleTag: 'Hyundai Ioniq 6',
    upvotes: 28,
    upvotedBy: [],
    replyCount: 14,
    isPinned: false,
    isSeed: true,
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
  },
];

const SEED_REPLIES: Record<string, ForumReply[]> = {
  seed_3: [
    {
      id: 'seed_reply_3_1',
      threadId: 'seed_3',
      content: 'Confirmed — was there at 3pm today. Spot 4 (leftmost) had a slightly loose connector but worked fine after re-seating. The others were all good.',
      authorId: 'seed_user_7',
      authorName: 'Kevin L.',
      reputationTags: ['Active Contributor'],
      upvotes: 18,
      upvotedBy: [],
      isStatusReport: true,
      statusValue: 'operational',
      verifiedBy: ['seed_user_8', 'seed_user_9', 'seed_user_10'],
      createdAt: Date.now() - 2 * 60 * 60 * 1000,
    },
    {
      id: 'seed_reply_3_2',
      threadId: 'seed_3',
      content: 'Tip: park in B2 near column J11, it\'s right next to the chargers and usually has spaces even when the main floor is full.',
      authorId: 'seed_user_8',
      authorName: 'Nurul H.',
      reputationTags: ['EV Enthusiast'],
      upvotes: 9,
      upvotedBy: [],
      isStatusReport: false,
      verifiedBy: [],
      createdAt: Date.now() - 1 * 60 * 60 * 1000,
    },
  ],
  seed_1: [
    {
      id: 'seed_reply_1_1',
      threadId: 'seed_1',
      content: 'Done this route 4 times in my Model Y. Leave KL with at least 80%. First stop: R&R Tapah (about 160 km) — there\'s a 50kW JomCharge there, charge to 70-75%. Second stop is optional depending on your SoC — Ipoh has a Tesla SC at Ipoh Parade if needed. You\'ll arrive Penang with ~30% which is plenty.',
      authorId: 'seed_user_5',
      authorName: 'Suresh N.',
      reputationTags: ['Tesla Model 3 Owner', 'Road Warrior', 'Community Expert'],
      upvotes: 22,
      upvotedBy: [],
      isStatusReport: false,
      verifiedBy: [],
      createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
    },
  ],
};

// ─── Load / save helpers ──────────────────────────────────────────────────────

async function loadAllThreads(): Promise<ForumThread[]> {
  try {
    const raw = await AsyncStorage.getItem(THREADS_KEY);
    const userThreads: ForumThread[] = raw ? JSON.parse(raw) : [];
    // Merge seed threads (always present) with user-created threads
    const userIds = new Set(userThreads.map((t) => t.id));
    const seeds = SEED_THREADS.filter((s) => !userIds.has(s.id));
    return [...seeds, ...userThreads].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
  } catch {
    return SEED_THREADS;
  }
}

async function saveUserThreads(threads: ForumThread[]): Promise<void> {
  const userOnly = threads.filter((t) => !t.isSeed);
  await AsyncStorage.setItem(THREADS_KEY, JSON.stringify(userOnly));
}

async function loadReplies(threadId: string): Promise<ForumReply[]> {
  try {
    const raw = await AsyncStorage.getItem(REPLIES_KEY(threadId));
    const userReplies: ForumReply[] = raw ? JSON.parse(raw) : [];
    const seedReplies: ForumReply[] = SEED_REPLIES[threadId] ?? [];
    const userIds = new Set(userReplies.map((r) => r.id));
    const seeds = seedReplies.filter((r) => !userIds.has(r.id));
    return [...seeds, ...userReplies].sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return SEED_REPLIES[threadId] ?? [];
  }
}

async function saveUserReplies(threadId: string, replies: ForumReply[]): Promise<void> {
  const userOnly = replies.filter((r) =>
    !(SEED_REPLIES[threadId] ?? []).some((s) => s.id === r.id)
  );
  await AsyncStorage.setItem(REPLIES_KEY(threadId), JSON.stringify(userOnly));
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getThreads(category?: ForumCategory): Promise<ForumThread[]> {
  const all = await loadAllThreads();
  return category ? all.filter((t) => t.category === category) : all;
}

export async function getThread(id: string): Promise<ForumThread | null> {
  const all = await loadAllThreads();
  return all.find((t) => t.id === id) ?? null;
}

export async function createThread(
  data: Omit<ForumThread, 'id' | 'upvotes' | 'upvotedBy' | 'replyCount' | 'isPinned' | 'isSeed' | 'createdAt'>
): Promise<ForumThread> {
  const thread: ForumThread = {
    ...data,
    id: genId(),
    upvotes: 0,
    upvotedBy: [],
    replyCount: 0,
    isPinned: false,
    isSeed: false,
    createdAt: Date.now(),
  };
  const all = await loadAllThreads();
  const updated = [thread, ...all];
  await saveUserThreads(updated);
  return thread;
}

export async function toggleUpvoteThread(
  threadId: string,
  userId: string
): Promise<ForumThread | null> {
  const all = await loadAllThreads();
  const idx = all.findIndex((t) => t.id === threadId);
  if (idx === -1) return null;

  const t = { ...all[idx] };
  if (t.upvotedBy.includes(userId)) {
    t.upvotedBy = t.upvotedBy.filter((id) => id !== userId);
    t.upvotes = Math.max(0, t.upvotes - 1);
  } else {
    t.upvotedBy = [...t.upvotedBy, userId];
    t.upvotes += 1;
  }
  all[idx] = t;
  await saveUserThreads(all);
  return t;
}

export async function getReplies(threadId: string): Promise<ForumReply[]> {
  return loadReplies(threadId);
}

export async function createReply(
  data: Omit<ForumReply, 'id' | 'upvotes' | 'upvotedBy' | 'verifiedBy' | 'createdAt'>
): Promise<ForumReply> {
  const reply: ForumReply = {
    ...data,
    id: genId(),
    upvotes: 0,
    upvotedBy: [],
    verifiedBy: [],
    createdAt: Date.now(),
  };
  const replies = await loadReplies(data.threadId);
  const updated = [...replies, reply];
  await saveUserReplies(data.threadId, updated);

  // Increment reply count on the thread
  const all = await loadAllThreads();
  const idx = all.findIndex((t) => t.id === data.threadId);
  if (idx !== -1 && !all[idx].isSeed) {
    all[idx] = { ...all[idx], replyCount: all[idx].replyCount + 1 };
    await saveUserThreads(all);
  }
  return reply;
}

export async function toggleUpvoteReply(
  threadId: string,
  replyId: string,
  userId: string
): Promise<ForumReply | null> {
  const replies = await loadReplies(threadId);
  const idx = replies.findIndex((r) => r.id === replyId);
  if (idx === -1) return null;

  const r = { ...replies[idx] };
  if (r.upvotedBy.includes(userId)) {
    r.upvotedBy = r.upvotedBy.filter((id) => id !== userId);
    r.upvotes = Math.max(0, r.upvotes - 1);
  } else {
    r.upvotedBy = [...r.upvotedBy, userId];
    r.upvotes += 1;
  }
  replies[idx] = r;
  await saveUserReplies(threadId, replies);
  return r;
}

export async function verifyStatusReport(
  threadId: string,
  replyId: string,
  userId: string
): Promise<ForumReply | null> {
  const replies = await loadReplies(threadId);
  const idx = replies.findIndex((r) => r.id === replyId);
  if (idx === -1) return null;

  const r = { ...replies[idx] };
  if (!r.verifiedBy.includes(userId)) {
    r.verifiedBy = [...r.verifiedBy, userId];
    r.upvotes += 1;
    r.upvotedBy = [...r.upvotedBy, userId];
  }
  replies[idx] = r;
  await saveUserReplies(threadId, replies);
  return r;
}
