import { supabase } from './supabase';
import { ForumThread, ForumReply, ForumCategory, EVVehicle, ChargingSession } from '../types';

// ─── ID generator ─────────────────────────────────────────────────────────────
function genId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ─── Row mappers (snake_case DB → camelCase TS) ────────────────────────────────
function mapThread(row: Record<string, unknown>): ForumThread {
  return {
    id:             row.id as string,
    title:          row.title as string,
    content:        row.content as string,
    category:       row.category as ForumCategory,
    authorId:       row.author_id as string,
    authorName:     row.author_name as string,
    reputationTags: (row.reputation_tags as string[]) ?? [],
    vehicleTag:     (row.vehicle_tag as string | null) ?? undefined,
    upvotes:        row.upvotes as number,
    upvotedBy:      (row.upvoted_by as string[]) ?? [],
    replyCount:     row.reply_count as number,
    isPinned:       row.is_pinned as boolean,
    isSeed:         row.is_seed as boolean,
    chargerId:      (row.charger_id as string | null) ?? undefined,
    chargerName:    (row.charger_name as string | null) ?? undefined,
    createdAt:      new Date(row.created_at as string).getTime(),
  };
}

function mapReply(row: Record<string, unknown>): ForumReply {
  return {
    id:             row.id as string,
    threadId:       row.thread_id as string,
    content:        row.content as string,
    authorId:       row.author_id as string,
    authorName:     row.author_name as string,
    reputationTags: (row.reputation_tags as string[]) ?? [],
    vehicleTag:     (row.vehicle_tag as string | null) ?? undefined,
    upvotes:        row.upvotes as number,
    upvotedBy:      (row.upvoted_by as string[]) ?? [],
    isStatusReport: row.is_status_report as boolean,
    statusValue:    (row.status_value as 'operational' | 'degraded' | 'offline' | null) ?? undefined,
    verifiedBy:     (row.verified_by as string[]) ?? [],
    createdAt:      new Date(row.created_at as string).getTime(),
  };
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

// ─── Public API ───────────────────────────────────────────────────────────────

function hotScore(thread: ForumThread): number {
  const hoursAge = (Date.now() - new Date(thread.createdAt).getTime()) / 3_600_000;
  return thread.upvotes / Math.pow(hoursAge + 2, 1.5);
}

export async function getThreads(category?: ForumCategory): Promise<ForumThread[]> {
  let query = supabase
    .from('forum_threads')
    .select('*')
    .order('is_pinned', { ascending: false });

  if (category) {
    query = query.eq('category', category);
  }

  const { data, error } = await query;
  if (error) throw error;

  const threads = (data ?? []).map(mapThread);
  const pinned    = threads.filter((t) => t.isPinned);
  const unpinned  = threads.filter((t) => !t.isPinned).sort((a, b) => hotScore(b) - hotScore(a));
  return [...pinned, ...unpinned];
}

export async function getThread(id: string): Promise<ForumThread | null> {
  const { data, error } = await supabase
    .from('forum_threads')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null; // not found
    throw error;
  }
  return data ? mapThread(data) : null;
}

export async function createThread(
  data: Omit<ForumThread, 'id' | 'upvotes' | 'upvotedBy' | 'replyCount' | 'isPinned' | 'isSeed' | 'createdAt'>
): Promise<ForumThread> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to post a thread');

  const row = {
    id:              genId(),
    title:           data.title,
    content:         data.content,
    category:        data.category,
    author_id:       data.authorId,
    author_name:     data.authorName,
    reputation_tags: data.reputationTags,
    vehicle_tag:     data.vehicleTag ?? null,
    charger_id:      data.chargerId ?? null,
    charger_name:    data.chargerName ?? null,
  };

  const { data: inserted, error } = await supabase
    .from('forum_threads')
    .insert(row)
    .select()
    .single();

  if (error) throw error;
  return mapThread(inserted);
}

export async function toggleUpvoteThread(
  threadId: string,
  userId: string
): Promise<ForumThread | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .rpc('toggle_thread_upvote', { p_thread_id: threadId, p_user_id: userId });

  if (error) throw error;
  return data ? mapThread(data) : null;
}

export async function getReplies(threadId: string): Promise<ForumReply[]> {
  const { data, error } = await supabase
    .from('forum_replies')
    .select('*')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(mapReply);
}

export async function createReply(
  data: Omit<ForumReply, 'id' | 'upvotes' | 'upvotedBy' | 'verifiedBy' | 'createdAt'>
): Promise<ForumReply> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to post a reply');

  const row = {
    id:               genId(),
    thread_id:        data.threadId,
    content:          data.content,
    author_id:        data.authorId,
    author_name:      data.authorName,
    reputation_tags:  data.reputationTags,
    vehicle_tag:      data.vehicleTag ?? null,
    is_status_report: data.isStatusReport,
    status_value:     data.statusValue ?? null,
  };

  const { data: inserted, error } = await supabase
    .from('forum_replies')
    .insert(row)
    .select()
    .single();

  if (error) throw error;
  return mapReply(inserted);
}

export async function toggleUpvoteReply(
  _threadId: string,
  replyId: string,
  userId: string
): Promise<ForumReply | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .rpc('toggle_reply_upvote', { p_reply_id: replyId, p_user_id: userId });

  if (error) throw error;
  return data ? mapReply(data) : null;
}

export async function verifyStatusReport(
  _threadId: string,
  replyId: string,
  userId: string
): Promise<ForumReply | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .rpc('verify_status_report', { p_reply_id: replyId, p_user_id: userId });

  if (error) throw error;
  return data ? mapReply(data) : null;
}

// ─── Report and block (supabase/02_moderation.sql) ────────────────────────────
// Reported posts and blocked people's posts are left out by the database, not here.

export type PostTarget = { kind: 'thread' | 'reply'; id: string; authorId: string; authorName: string };
export type ReportReason = 'abuse' | 'hate' | 'sexual' | 'violence' | 'spam' | 'false' | 'other';
export type BlockedPerson = { id: string; name: string };

const ALREADY_DONE = '23505'; // unique violation: this person already reported or blocked it

export async function reportPost(post: PostTarget, reason: ReportReason, note: string): Promise<void> {
  const { error } = await supabase.from('forum_reports').insert({
    [post.kind === 'thread' ? 'thread_id' : 'reply_id']: post.id,
    reason,
    note: note.trim() || null,
  });
  if (error && error.code !== ALREADY_DONE) throw error;
}

export async function blockPerson(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('forum_blocks').insert({ blocked_id: id, blocked_name: name });
  if (error && error.code !== ALREADY_DONE) throw error;
}

export async function getBlockedPeople(): Promise<BlockedPerson[]> {
  const { data, error } = await supabase
    .from('forum_blocks')
    .select('blocked_id, blocked_name')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(r => ({ id: r.blocked_id, name: r.blocked_name || 'Someone' }));
}

export async function unblockPerson(id: string): Promise<void> {
  const { error } = await supabase.from('forum_blocks').delete().eq('blocked_id', id);
  if (error) throw error;
  unblockListeners.forEach(fn => fn());
}

// The post list stays loaded behind other tabs, so it has to hear about an unblock in Settings.
const unblockListeners = new Set<() => void>();
export function onUnblock(fn: () => void): () => void {
  unblockListeners.add(fn);
  return () => { unblockListeners.delete(fn); };
}

/** Why a post or reply was turned down, in words for the person who wrote it. */
export function postProblem(e: unknown, what: 'post' | 'reply'): { title: string; body: string } {
  const code = (e as { message?: string } | null)?.message ?? '';
  if (code.includes('words_not_allowed')) return { title: "That can't be posted", body: 'It has a word we don\'t allow in the community. Change it and try again.' };
  if (code.includes('name_not_allowed')) return { title: "Your name can't be shown", body: 'It has a word we don\'t allow. Change your name in Settings, then try again.' };
  if (code.includes('posting_suspended')) return { title: "You can't post right now", body: 'Your posting has been suspended for breaking the community rules. Email info@plugout.app if you think this is a mistake.' };
  return { title: `Your ${what} didn't send`, body: 'Check your connection and try again.' };
}
