import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, KeyboardAvoidingView, Platform, Animated,
  ActivityIndicator, Alert, Dimensions, Image, Keyboard,
  RefreshControl, Modal,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { Skeleton } from '../../components/ui';
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { ForumThread, ForumReply, ForumCategory } from '../../core/types';
import {
  getThreads, getThread, createThread, toggleUpvoteThread,
  getReplies, createReply, toggleUpvoteReply, verifyStatusReport,
  computeReputationTags,
} from '../../core/services/forumService';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORIES: { key: ForumCategory | 'all'; label: string; icon: string; color: string }[] = [
  { key: 'all',          label: 'All',            icon: 'grid',          color: '#8b8fa8' },
  { key: 'range_anxiety',label: 'Range & Battery', icon: 'battery',       color: '#3b82f6' },
  { key: 'hardware',     label: 'Hardware Help',   icon: 'tools',         color: '#ef4444' },
  { key: 'local_updates',label: 'Local Updates',   icon: 'map-marker',    color: '#22c55e' },
  { key: 'charging_tips',label: 'Charging Tips',   icon: 'lightning-bolt',color: '#f59e0b' },
  { key: 'general',      label: 'General',         icon: 'forum',         color: '#a78bfa' },
];

const STATUS_META = {
  operational: { color: '#22c55e', label: 'Operational', icon: 'check-circle' },
  degraded:    { color: '#f59e0b', label: 'Degraded',    icon: 'alert' },
  offline:     { color: '#ef4444', label: 'Offline',     icon: 'close-circle' },
} as const;

// ─── Time-ago helper ──────────────────────────────────────────────────────────

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60_000);
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

// ─── Style factories ──────────────────────────────────────────────────────────

function makeAtomStyles(C: ColorSet) {
  return StyleSheet.create({
    badge:            { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
    badgeText:        { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
    repTag:           { backgroundColor: C.border, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
    repTagText:       { fontSize: 9, color: C.textMuted, fontWeight: '600' },
    upvote:           { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.surface, borderRadius: 8, borderWidth: 1, borderColor: C.border, paddingHorizontal: 10, paddingVertical: 6 },
    upvoteVoted:      { backgroundColor: C.accent + '18', borderColor: C.accentFg + '40' },
    upvoteSmall:      { paddingHorizontal: 8, paddingVertical: 5 },
    upvoteCount:      { fontSize: 13, fontWeight: '700', color: C.textMuted },
    upvoteCountVoted: { color: C.accentFg },
    upvoteCountSmall: { fontSize: 11 },
  });
}

function makeSharedCardStyles(C: ColorSet) {
  return StyleSheet.create({
    authorRow:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
    avatar:     { width: 28, height: 28, borderRadius: 14, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 12, fontWeight: '700', color: C.accentFg },
    authorName: { fontSize: 11, color: C.textSub, fontWeight: '600', marginBottom: 3 },
    tagRow:     { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
    statsRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
    time:       { fontSize: 10, color: C.textMuted },
    stat:       { flexDirection: 'row', alignItems: 'center', gap: 3 },
    statText:   { fontSize: 11, color: C.textMuted },
  });
}

function makeThreadCardStyles(C: ColorSet) {
  return StyleSheet.create({
    card:        { backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: C.border, gap: 8 },
    pinRow:      { flexDirection: 'row', alignItems: 'center', gap: 4 },
    pinText:     { fontSize: 10, color: C.yellow, fontWeight: '600' },
    header:      { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    chargerBadge:{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#22c55e18', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: '#22c55e30', maxWidth: 160 },
    chargerText: { fontSize: 9, color: '#22c55e', fontWeight: '600' },
    title:       { fontSize: 14, fontWeight: '700', color: C.text, lineHeight: 20 },
    preview:     { fontSize: 12, color: C.textMuted, lineHeight: 17 },
    footer:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
    authorCol:   { flex: 1 },
  });
}

function makeReplyCardStyles(C: ColorSet) {
  return StyleSheet.create({
    card:              { backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: C.border, gap: 10 },
    statusBanner:      { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, borderWidth: 1, padding: 8, flexWrap: 'wrap' },
    statusLabel:       { fontSize: 11, fontWeight: '700' },
    verifyCount:       { fontSize: 11, color: C.textMuted, flex: 1 },
    verifyBtn:         { backgroundColor: '#22c55e20', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#22c55e40' },
    verifyBtnText:     { fontSize: 11, color: '#22c55e', fontWeight: '700' },
    verifiedCheck:     { flexDirection: 'row', alignItems: 'center', gap: 3 },
    verifiedCheckText: { fontSize: 10, color: '#22c55e' },
    content:           { fontSize: 13, color: C.textSub, lineHeight: 20 },
    footer:            { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
    authorName:        { fontSize: 11, color: C.textSub, fontWeight: '600', marginBottom: 2 },
  });
}

function makeComposeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:             { flex: 1, backgroundColor: C.bg },
    navbar:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
    cancelBtn:        { paddingVertical: 6, paddingRight: 8 },
    cancelText:       { fontSize: 16, color: C.text, fontWeight: '400' },
    postBtn:          { backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 8 },
    postBtnReady:     { backgroundColor: C.accent },
    postBtnText:      { fontSize: 14, fontWeight: '700', color: C.textMuted },
    postBtnTextReady: { color: C.onAccent },
    body:             { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32 },
    composeRow:       { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    avatar:           { width: 42, height: 42, borderRadius: 21, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
    avatarText:       { fontSize: 16, fontWeight: '700', color: C.accentFg },
    fields:           { flex: 1, gap: 10 },
    catChip:          { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: C.border },
    catChipText:      { fontSize: 12, fontWeight: '600', color: C.textSub },
    dropdown:         { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, overflow: 'hidden', marginTop: 2 },
    dropItem:         { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
    dropIcon:         { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
    dropItemText:     { fontSize: 13, fontWeight: '600', color: C.textSub },
    titleInput:       { fontSize: 18, fontWeight: '700', color: C.text, lineHeight: 26, minHeight: 34, paddingTop: 0, paddingBottom: 0 },
    contentInput:     { fontSize: 15, color: C.textSub, lineHeight: 23, minHeight: 120, paddingTop: 0, paddingBottom: 0 },
    imageRow:         { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    thumbWrap:        { width: 80, height: 80, borderRadius: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    thumb:            { width: '100%', height: '100%' },
    videoThumb:       { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
    videoTag:         { position: 'absolute', bottom: 4, left: 4, backgroundColor: '#000000bb', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
    videoTagText:     { fontSize: 8, color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
    thumbRemove:      { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: '#000000cc', alignItems: 'center', justifyContent: 'center' },
    toolbar:          { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border, paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
    toolbarBtn:       { padding: 4 },
    toolbarDivider:   { flex: 1 },
    charCount:        { fontSize: 11, color: C.textMuted },
    imageCount:       { fontSize: 11, color: C.accentFg, fontWeight: '600' },
  });
}

function makeComposerStyles(C: ColorSet) {
  return StyleSheet.create({
    wrap:               { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border, padding: 12, gap: 8 },
    statusToggleRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    statusToggle:       { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    statusToggleOn:     { backgroundColor: C.yellow + '18', borderColor: C.yellow + '40' },
    statusToggleText:   { fontSize: 11, color: C.textMuted, fontWeight: '600' },
    statusToggleTextOn: { color: C.yellow },
    statusBtns:         { flexDirection: 'row', gap: 6 },
    statusBtn:          { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    statusBtnText:      { fontSize: 10, color: C.textMuted, fontWeight: '600' },
    inputRow:           { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
    input:              { flex: 1, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: C.text, maxHeight: 100 },
    sendBtn:            { width: 42, height: 42, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    sendBtnDisabled:    { backgroundColor: C.surface },
  });
}

function makeDetailStyles(C: ColorSet) {
  return StyleSheet.create({
    header:            { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.border },
    backBtn:           { width: 36, height: 36, borderRadius: 10, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
    headerTitle:       { flex: 1, fontSize: 15, fontWeight: '700', color: C.text },
    loadingWrap:       { flex: 1, alignItems: 'center', justifyContent: 'center' },
    scroll:            { flex: 1, backgroundColor: C.bg },
    content:           { padding: 16 },
    opCard:            { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: C.border, gap: 10 },
    opMeta:            { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    opTitle:           { fontSize: 17, fontWeight: '800', color: C.text, lineHeight: 24 },
    opContent:         { fontSize: 14, color: C.textSub, lineHeight: 22 },
    opFooter:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 },
    statusSummary:     { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accent + '10', borderRadius: 8, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: C.accentFg + '20' },
    statusSummaryText: { fontSize: 12, color: C.accentFg },
    repliesHeader:     { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    repliesCount:      { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
    noReplies:         { alignItems: 'center', paddingVertical: 32, gap: 10 },
    noRepliesText:     { fontSize: 13, color: C.textMuted },
  });
}

function makeListStyles(C: ColorSet) {
  return StyleSheet.create({
    filterWrap:  { backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.card },
    filterRow:   { paddingHorizontal: 16, paddingVertical: 10, gap: 8, alignItems: 'center' },
    filterFade:  { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48 },
    chip:        { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    chipText:    { fontSize: 11, color: C.textMuted, fontWeight: '600' },
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list:        { padding: 14 },
    statsBar:    { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: C.border },
    stat:        { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'center' },
    statText:    { fontSize: 10, color: C.textMuted, fontWeight: '600' },
    statDivider: { width: 1, height: 16, backgroundColor: C.border },
    sectionLabel:{ fontSize: 10, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, marginTop: 4 },
    empty:       { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32, gap: 12 },
    emptyRing:   { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: C.accent + '55', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    emptyTitle:  { fontSize: 17, fontWeight: '800', color: C.text, textAlign: 'center' },
    emptyHint:   { fontSize: 13, color: C.textMuted, textAlign: 'center', lineHeight: 20 },
    emptyBtn:    { backgroundColor: C.accent, paddingHorizontal: 22, paddingVertical: 11, borderRadius: 12, marginTop: 4 },
    emptyBtnTxt: { fontSize: 14, fontWeight: '700', color: C.onAccent },
    fab:         { position: 'absolute', bottom: 16, right: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: C.charcoal, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 10 },
  });
}

// ─── Shared UI atoms ──────────────────────────────────────────────────────────

function CategoryBadge({ category }: { category: ForumCategory }) {
  const C = useThemeColors();
  const atom = React.useMemo(() => makeAtomStyles(C), [C]);
  const meta = CATEGORIES.find((c) => c.key === category)!;
  return (
    <View style={[atom.badge, { backgroundColor: meta.color + '20', borderColor: meta.color + '40' }]}>
      <MaterialCommunityIcons name={meta.icon as any} size={9} color={meta.color} />
      <Text style={[atom.badgeText, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

function ReputationTag({ label }: { label: string }) {
  const C = useThemeColors();
  const atom = React.useMemo(() => makeAtomStyles(C), [C]);
  return (
    <View style={atom.repTag}>
      <Text style={atom.repTagText}>{label}</Text>
    </View>
  );
}

function UpvoteButton({ count, voted, onPress, small }: { count: number; voted: boolean; onPress: () => void; small?: boolean }) {
  const C = useThemeColors();
  const atom = React.useMemo(() => makeAtomStyles(C), [C]);
  return (
    <TouchableOpacity style={[atom.upvote, voted && atom.upvoteVoted, small && atom.upvoteSmall]} onPress={onPress} activeOpacity={0.75}>
      <MaterialCommunityIcons name="arrow-up" size={small ? 12 : 14} color={voted ? C.accentFg : C.textMuted} />
      <Text style={[atom.upvoteCount, voted && atom.upvoteCountVoted, small && atom.upvoteCountSmall]}>{count}</Text>
    </TouchableOpacity>
  );
}

// ─── Thread list card ─────────────────────────────────────────────────────────

function ThreadCard({ thread, userId, onPress, onUpvote }: {
  thread: ForumThread; userId: string; onPress: () => void; onUpvote: () => void;
}) {
  const C = useThemeColors();
  const tc = React.useMemo(() => makeThreadCardStyles(C), [C]);
  const sh = React.useMemo(() => makeSharedCardStyles(C), [C]);
  const voted = thread.upvotedBy.includes(userId);
  return (
    <TouchableOpacity style={tc.card} onPress={onPress} activeOpacity={0.85}>
      {thread.isPinned && (
        <View style={tc.pinRow}>
          <MaterialCommunityIcons name="bookmark" size={10} color={C.yellow} />
          <Text style={tc.pinText}>Pinned</Text>
        </View>
      )}
      <View style={tc.header}>
        <CategoryBadge category={thread.category} />
        {thread.chargerName && (
          <View style={tc.chargerBadge}>
            <MaterialCommunityIcons name="lightning-bolt" size={9} color="#22c55e" />
            <Text style={tc.chargerText} numberOfLines={1}>{thread.chargerName}</Text>
          </View>
        )}
      </View>
      <Text style={tc.title} numberOfLines={2}>{thread.title}</Text>
      <Text style={tc.preview} numberOfLines={2}>{thread.content}</Text>
      <View style={tc.footer}>
        <View style={tc.authorCol}>
          <View style={sh.authorRow}>
            <View style={sh.avatar}>
              <Text style={sh.avatarText}>{thread.authorName[0]}</Text>
            </View>
            <View>
              <Text style={sh.authorName}>{thread.authorName}</Text>
              <View style={sh.tagRow}>
                {thread.reputationTags.slice(0, 2).map((t) => <ReputationTag key={t} label={t} />)}
              </View>
            </View>
          </View>
        </View>
        <View style={sh.statsRow}>
          <View style={sh.stat}>
            <MaterialCommunityIcons name="message" size={11} color={C.textMuted} />
            <Text style={sh.statText}>{thread.replyCount}</Text>
          </View>
          <Text style={sh.time}>{timeAgo(thread.createdAt)}</Text>
          <UpvoteButton count={thread.upvotes} voted={voted} onPress={onUpvote} small />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Reply card ───────────────────────────────────────────────────────────────

function ReplyCard({ reply, userId, onUpvote, onVerify }: {
  reply: ForumReply; userId: string; onUpvote: () => void; onVerify: () => void;
}) {
  const C = useThemeColors();
  const rc = React.useMemo(() => makeReplyCardStyles(C), [C]);
  const sh = React.useMemo(() => makeSharedCardStyles(C), [C]);
  const voted    = reply.upvotedBy.includes(userId);
  const verified = reply.verifiedBy.includes(userId);
  const statusMeta = reply.statusValue ? STATUS_META[reply.statusValue] : null;

  return (
    <View style={rc.card}>
      {reply.isStatusReport && statusMeta && (
        <View style={[rc.statusBanner, { backgroundColor: statusMeta.color + '18', borderColor: statusMeta.color + '40' }]}>
          <MaterialCommunityIcons name={statusMeta.icon as any} size={13} color={statusMeta.color} />
          <Text style={[rc.statusLabel, { color: statusMeta.color }]}>{statusMeta.label}</Text>
          <Text style={rc.verifyCount}>· {reply.verifiedBy.length} confirmed</Text>
          {!verified && (
            <TouchableOpacity style={rc.verifyBtn} onPress={onVerify} activeOpacity={0.8}>
              <Text style={rc.verifyBtnText}>Confirm</Text>
            </TouchableOpacity>
          )}
          {verified && (
            <View style={rc.verifiedCheck}>
              <MaterialCommunityIcons name="check" size={10} color="#22c55e" />
              <Text style={rc.verifiedCheckText}>You confirmed</Text>
            </View>
          )}
        </View>
      )}
      <Text style={rc.content}>{reply.content}</Text>
      <View style={rc.footer}>
        <View style={sh.authorRow}>
          <View style={[sh.avatar, { width: 24, height: 24, borderRadius: 12 }]}>
            <Text style={[sh.avatarText, { fontSize: 10 }]}>{reply.authorName[0]}</Text>
          </View>
          <View>
            <Text style={rc.authorName}>{reply.authorName}</Text>
            <View style={sh.tagRow}>
              {reply.reputationTags.slice(0, 1).map((t) => <ReputationTag key={t} label={t} />)}
            </View>
          </View>
        </View>
        <View style={sh.statsRow}>
          <Text style={sh.time}>{timeAgo(reply.createdAt)}</Text>
          <UpvoteButton count={reply.upvotes} voted={voted} onPress={onUpvote} small />
        </View>
      </View>
    </View>
  );
}

// ─── Full-screen compose (New Thread) ────────────────────────────────────────

const COMPOSE_TOOLBAR_ID = 'plugout-compose-toolbar';

type MediaItem = { uri: string; type: 'image' | 'video' };

function ComposeScreen({ onClose, onSubmit }: {
  onClose: () => void;
  onSubmit: (title: string, content: string, category: ForumCategory, media: MediaItem[]) => Promise<void>;
}) {
  const C = useThemeColors();
  const cs = React.useMemo(() => makeComposeStyles(C), [C]);
  const profile = useStore((s) => s.profile);
  const [title,    setTitle]    = useState('');
  const [content,  setContent]  = useState('');
  const [category, setCategory] = useState<ForumCategory>('general');
  const [posting,  setPosting]  = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [media,    setMedia]    = useState<MediaItem[]>([]);
  const contentRef = useRef<TextInput>(null);

  const [isContentFocused, setIsContentFocused] = useState(false);
  const [keyboardHeight,   setKeyboardHeight]   = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent  = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const willShow = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const willHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => { willShow.remove(); willHide.remove(); };
  }, []);

  const categories = CATEGORIES.filter((c) => c.key !== 'all') as { key: ForumCategory; label: string; icon: string; color: string }[];
  const activeCat  = categories.find((c) => c.key === category)!;
  const canPost    = title.trim().length > 0 && content.trim().length > 0;
  const mediaCount = media.length;
  const mediaDisabled = !isContentFocused || mediaCount >= 4;

  async function handlePost() {
    if (!canPost || posting) return;
    setPosting(true);
    try {
      await onSubmit(title.trim(), content.trim(), category, media);
    } finally {
      setPosting(false);
    }
  }

  async function requestPerm() {
    const IP = require('expo-image-picker');
    const perm = await IP.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission required', 'Please allow photo/video access in Settings.');
      return false;
    }
    return true;
  }

  async function pickImages() {
    try {
      const IP = require('expo-image-picker');
      if (!await requestPerm()) return;
      const result = await IP.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.8,
        selectionLimit: 4 - mediaCount,
      });
      if (!result.canceled) {
        const items: MediaItem[] = result.assets.map((a: any) => ({ uri: a.uri, type: 'image' as const }));
        setMedia((prev) => [...prev, ...items].slice(0, 4));
      }
    } catch {
      Alert.alert('Not available', 'Requires a development build (EAS).');
    }
  }

  async function pickVideo() {
    try {
      const IP = require('expo-image-picker');
      if (!await requestPerm()) return;
      const result = await IP.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsMultipleSelection: false,
        videoMaxDuration: 60,
      });
      if (!result.canceled) {
        const item: MediaItem = { uri: result.assets[0].uri, type: 'video' };
        setMedia((prev) => [...prev, item].slice(0, 4));
      }
    } catch {
      Alert.alert('Not available', 'Requires a development build (EAS).');
    }
  }

  function removeMedia(uri: string) {
    setMedia((prev) => prev.filter((m) => m.uri !== uri));
  }

  return (
    <View style={cs.root}>
      <View style={cs.navbar}>
        <TouchableOpacity style={cs.cancelBtn} onPress={onClose} disabled={posting}>
          <Text style={cs.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[cs.postBtn, canPost && cs.postBtnReady]}
          onPress={handlePost}
          disabled={!canPost || posting}
          activeOpacity={0.8}
        >
          {posting
            ? <ActivityIndicator size="small" color="#fff" style={{ width: 46 }} />
            : <Text style={[cs.postBtnText, canPost && cs.postBtnTextReady]}>Post</Text>
          }
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[cs.body, { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 60 : 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={cs.composeRow}>
            <View style={cs.avatar}>
              <Text style={cs.avatarText}>{(profile?.name ?? 'A')[0].toUpperCase()}</Text>
            </View>

            <View style={cs.fields}>
              <TouchableOpacity
                style={[cs.catChip, { borderColor: C.accent + '50' }]}
                onPress={() => setDropOpen((v) => !v)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name={activeCat.icon as any} size={11} color={C.accent} />
                <Text style={[cs.catChipText, { color: C.accent }]}>{activeCat.label}</Text>
                <MaterialCommunityIcons name={dropOpen ? 'chevron-up' : 'chevron-down'} size={11} color={C.accent} />
              </TouchableOpacity>

              {dropOpen && (
                <View style={cs.dropdown}>
                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.key}
                      style={[cs.dropItem, category === c.key && { backgroundColor: c.color + '15' }]}
                      onPress={() => { setCategory(c.key); setDropOpen(false); }}
                      activeOpacity={0.75}
                    >
                      <View style={[cs.dropIcon, { backgroundColor: c.color + '20' }]}>
                        <MaterialCommunityIcons name={c.icon as any} size={13} color={c.color} />
                      </View>
                      <Text style={[cs.dropItemText, category === c.key && { color: c.color }]}>{c.label}</Text>
                      {category === c.key && <MaterialCommunityIcons name="check" size={13} color={c.color} style={{ marginLeft: 'auto' }} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <TextInput
                style={cs.titleInput}
                placeholder="Thread title"
                placeholderTextColor={C.textMuted}
                value={title}
                onChangeText={setTitle}
                maxLength={120}
                returnKeyType="next"
                onSubmitEditing={() => contentRef.current?.focus()}
                blurOnSubmit={false}
                autoFocus={!dropOpen}
                onFocus={() => setIsContentFocused(false)}
              />

              <TextInput
                ref={contentRef}
                style={cs.contentInput}
                placeholder="What's on your mind?"
                placeholderTextColor={C.textMuted}
                value={content}
                onChangeText={setContent}
                multiline
                maxLength={2000}
                textAlignVertical="top"
                onFocus={() => setIsContentFocused(true)}
                onBlur={() => setIsContentFocused(false)}
              />

              {media.length > 0 && (
                <View style={cs.imageRow}>
                  {media.map((item) => (
                    <View key={item.uri} style={cs.thumbWrap}>
                      {item.type === 'image' ? (
                        <Image source={{ uri: item.uri }} style={cs.thumb} resizeMode="cover" />
                      ) : (
                        <View style={[cs.thumb, cs.videoThumb]}>
                          <MaterialCommunityIcons name="play-circle" size={30} color={C.textMuted} />
                        </View>
                      )}
                      {item.type === 'video' && (
                        <View style={cs.videoTag}>
                          <Text style={cs.videoTagText}>VID</Text>
                        </View>
                      )}
                      <TouchableOpacity style={cs.thumbRemove} onPress={() => removeMedia(item.uri)}>
                        <MaterialCommunityIcons name="close" size={10} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        </ScrollView>

      </View>

      {keyboardHeight > 0 && (
        <View style={[cs.toolbar, {
          position: 'absolute',
          left: 0, right: 0,
          bottom: keyboardHeight,
          backgroundColor: C.bg,
        }]}>
          <TouchableOpacity style={cs.toolbarBtn} onPress={pickImages} disabled={mediaDisabled} activeOpacity={0.75}>
            <MaterialCommunityIcons name="image" size={20} color={mediaDisabled ? C.textMuted : C.accentFg} />
          </TouchableOpacity>
          <TouchableOpacity style={cs.toolbarBtn} onPress={pickVideo} disabled={mediaDisabled} activeOpacity={0.75}>
            <MaterialCommunityIcons name="video" size={20} color={mediaDisabled ? C.textMuted : C.accentFg} />
          </TouchableOpacity>
          <View style={cs.toolbarDivider} />
          <Text style={cs.charCount}>{content.length > 0 ? `${content.length}/2000` : ''}</Text>
          {mediaCount > 0 && (
            <Text style={cs.imageCount}>
              {media.filter(m => m.type === 'image').length > 0 && `${media.filter(m => m.type === 'image').length} photo${media.filter(m => m.type === 'image').length > 1 ? 's' : ''}`}
              {media.filter(m => m.type === 'image').length > 0 && media.filter(m => m.type === 'video').length > 0 && '  '}
              {media.filter(m => m.type === 'video').length > 0 && `${media.filter(m => m.type === 'video').length} video`}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

// ─── New Reply composer ───────────────────────────────────────────────────────

function ReplyComposer({ onSubmit, hasCharger }: { onSubmit: (text: string, isStatus: boolean, status?: 'operational' | 'degraded' | 'offline') => void; hasCharger: boolean }) {
  const C = useThemeColors();
  const comp = React.useMemo(() => makeComposerStyles(C), [C]);
  const [text,      setText]      = useState('');
  const [isStatus,  setIsStatus]  = useState(false);
  const [statusVal, setStatusVal] = useState<'operational' | 'degraded' | 'offline'>('operational');
  const [posting,   setPosting]   = useState(false);

  return (
    <View style={comp.wrap}>
      {hasCharger && (
        <View style={comp.statusToggleRow}>
          <TouchableOpacity
            style={[comp.statusToggle, isStatus && comp.statusToggleOn]}
            onPress={() => setIsStatus((v) => !v)}
          >
            <MaterialCommunityIcons name="lightning-bolt" size={11} color={isStatus ? C.yellow : C.textMuted} />
            <Text style={[comp.statusToggleText, isStatus && comp.statusToggleTextOn]}>
              Status report
            </Text>
          </TouchableOpacity>
          {isStatus && (
            <View style={comp.statusBtns}>
              {(['operational', 'degraded', 'offline'] as const).map((s) => {
                const m = STATUS_META[s];
                return (
                  <TouchableOpacity
                    key={s}
                    style={[comp.statusBtn, statusVal === s && { backgroundColor: m.color + '20', borderColor: m.color }]}
                    onPress={() => setStatusVal(s)}
                  >
                    <Text style={[comp.statusBtnText, statusVal === s && { color: m.color }]}>{m.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}
      <View style={comp.inputRow}>
        <TextInput
          style={comp.input}
          placeholder="Add a reply…"
          placeholderTextColor={C.textMuted}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={1000}
        />
        <TouchableOpacity
          style={[comp.sendBtn, (posting || !text.trim()) && comp.sendBtnDisabled]}
          disabled={posting || !text.trim()}
          onPress={() => {
            if (!text.trim() || posting) return;
            setPosting(true);
            Promise.resolve(onSubmit(text.trim(), isStatus, isStatus ? statusVal : undefined))
              .then(() => {
                setText('');
                setIsStatus(false);
              })
              .finally(() => setPosting(false));
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name="send" size={16} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Thread detail view ───────────────────────────────────────────────────────

function ThreadDetailView({ threadId, userId, authorName, reputationTags, vehicleTag, onBack }: {
  threadId: string; userId: string; authorName: string; reputationTags: string[]; vehicleTag?: string; onBack: () => void;
}) {
  const C = useThemeColors();
  const dv = React.useMemo(() => makeDetailStyles(C), [C]);
  const sh = React.useMemo(() => makeSharedCardStyles(C), [C]);
  const tc = React.useMemo(() => makeThreadCardStyles(C), [C]);

  const [thread,         setThread]         = useState<ForumThread | null>(null);
  const [replies,        setReplies]        = useState<ForumReply[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [loadError,      setLoadError]      = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates.height));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [t, r] = await Promise.all([getThread(threadId), getReplies(threadId)]);
      setThread(t);
      setReplies(r);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => { load(); }, [load]);

  async function handleUpvoteThread() {
    try {
      const updated = await toggleUpvoteThread(threadId, userId);
      if (updated) setThread(updated);
    } catch {
      // silent — low-stakes interaction
    }
  }

  async function handleUpvoteReply(replyId: string) {
    try {
      const updated = await toggleUpvoteReply(threadId, replyId, userId);
      if (updated) setReplies((prev) => prev.map((r) => r.id === replyId ? updated : r));
    } catch {
      // silent — low-stakes interaction
    }
  }

  async function handleVerify(replyId: string) {
    try {
      const updated = await verifyStatusReport(threadId, replyId, userId);
      if (updated) setReplies((prev) => prev.map((r) => r.id === replyId ? updated : r));
    } catch {
      // silent — low-stakes interaction
    }
  }

  async function handleSubmitReply(content: string, isStatus: boolean, statusValue?: 'operational' | 'degraded' | 'offline') {
    try {
      const reply = await createReply({
        threadId,
        content,
        authorId: userId,
        authorName,
        reputationTags,
        vehicleTag,
        isStatusReport: isStatus,
        statusValue,
      });
      setReplies((prev) => [...prev, reply]);
      if (thread) setThread({ ...thread, replyCount: thread.replyCount + 1 });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch {
      Alert.alert('Reply failed', 'Could not post your reply. Please try again.');
    }
  }

  const voted = thread?.upvotedBy.includes(userId) ?? false;

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={dv.header}>
        <TouchableOpacity style={dv.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={18} color={C.text} />
        </TouchableOpacity>
        <Text style={dv.headerTitle} numberOfLines={1}>{thread?.title ?? ''}</Text>
        {thread && (
          <UpvoteButton count={thread.upvotes} voted={voted} onPress={handleUpvoteThread} small />
        )}
      </View>

      <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
        {loading ? (
          <View style={dv.loadingWrap}><ActivityIndicator color={C.accentFg} size="large" /></View>
        ) : loadError ? (
          <View style={dv.loadingWrap}>
            <MaterialCommunityIcons name="wifi-off" size={28} color={C.textMuted} />
            <Text style={{ color: C.textMuted, marginTop: 10 }}>Failed to load thread</Text>
            <TouchableOpacity onPress={load} style={{ marginTop: 12 }}>
              <Text style={{ color: C.accentFg, fontWeight: '600' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : !thread ? (
          <View style={dv.loadingWrap}><Text style={{ color: C.textMuted }}>Thread not found</Text></View>
        ) : (
          <>
            <ScrollView ref={scrollRef} style={dv.scroll} contentContainerStyle={dv.content}>
              <View style={dv.opCard}>
                <View style={dv.opMeta}>
                  <CategoryBadge category={thread.category} />
                  {thread.chargerName && (
                    <View style={[tc.chargerBadge, { maxWidth: 200 }]}>
                      <MaterialCommunityIcons name="lightning-bolt" size={9} color="#22c55e" />
                      <Text style={tc.chargerText}>{thread.chargerName}</Text>
                    </View>
                  )}
                </View>
                <Text style={dv.opTitle}>{thread.title}</Text>
                <Text style={dv.opContent}>{thread.content}</Text>
                <View style={dv.opFooter}>
                  <View style={sh.authorRow}>
                    <View style={sh.avatar}>
                      <Text style={sh.avatarText}>{thread.authorName[0]}</Text>
                    </View>
                    <View>
                      <Text style={sh.authorName}>{thread.authorName}</Text>
                      <View style={sh.tagRow}>
                        {thread.reputationTags.map((t) => <ReputationTag key={t} label={t} />)}
                      </View>
                    </View>
                  </View>
                  <Text style={sh.time}>{timeAgo(thread.createdAt)}</Text>
                </View>
              </View>

              {thread.category === 'local_updates' && replies.some((r) => r.isStatusReport) && (
                <View style={dv.statusSummary}>
                  <MaterialCommunityIcons name="lightning-bolt" size={12} color={C.accentFg} />
                  <Text style={dv.statusSummaryText}>
                    {replies.filter((r) => r.isStatusReport).length} community status report{replies.filter((r) => r.isStatusReport).length !== 1 ? 's' : ''} below
                  </Text>
                </View>
              )}

              <View style={dv.repliesHeader}>
                <Text style={dv.repliesCount}>{replies.length} {replies.length === 1 ? 'reply' : 'replies'}</Text>
              </View>
              {replies.length === 0 && (
                <View style={dv.noReplies}>
                  <MaterialCommunityIcons name="forum" size={28} color={C.border} />
                  <Text style={dv.noRepliesText}>No replies yet — be the first</Text>
                </View>
              )}
              {replies.map((reply) => (
                <ReplyCard
                  key={reply.id}
                  reply={reply}
                  userId={userId}
                  onUpvote={() => handleUpvoteReply(reply.id)}
                  onVerify={() => handleVerify(reply.id)}
                />
              ))}
              <View style={{ height: 16 }} />
            </ScrollView>

            <ReplyComposer
              onSubmit={handleSubmitReply}
              hasCharger={!!thread.chargerId || thread.category === 'local_updates'}
            />
          </>
        )}
      </View>
    </View>
  );
}

// ─── Forum list view ──────────────────────────────────────────────────────────

function ForumListView({ userId, authorName, reputationTags, vehicleTag, onSelectThread }: {
  userId: string; authorName: string; reputationTags: string[]; vehicleTag?: string; onSelectThread: (id: string) => void;
}) {
  const C = useThemeColors();
  const lv = React.useMemo(() => makeListStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const [threads,        setThreads]        = useState<ForumThread[]>([]);
  const [activeCategory, setActiveCategory] = useState<ForumCategory | 'all'>('all');
  const [filterAtEnd,    setFilterAtEnd]    = useState(false);
  const [loading,        setLoading]        = useState(true);
  const [loadError,      setLoadError]      = useState(false);
  const [refreshing,     setRefreshing]     = useState(false);
  const [showCompose,    setShowCompose]    = useState(false);
  const composeY = useRef(new Animated.Value(SCREEN_H)).current;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const cat = activeCategory === 'all' ? undefined : activeCategory;
    try {
      setThreads(await getThreads(cat));
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [activeCategory]);

  async function handleRefresh() {
    setRefreshing(true);
    const cat = activeCategory === 'all' ? undefined : activeCategory;
    try {
      setThreads(await getThreads(cat));
    } catch {
      // silent on pull-to-refresh failure
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => { load(); }, [load]);

  function openCompose() {
    setShowCompose(true);
    composeY.setValue(SCREEN_H);
    Animated.spring(composeY, { toValue: 0, useNativeDriver: true, tension: 70, friction: 14 }).start();
  }

  function closeCompose() {
    Animated.timing(composeY, { toValue: SCREEN_H, duration: 240, useNativeDriver: true }).start(() => {
      setShowCompose(false);
    });
  }

  async function handleUpvote(threadId: string) {
    try {
      const updated = await toggleUpvoteThread(threadId, userId);
      if (updated) setThreads((prev) => prev.map((t) => t.id === threadId ? updated : t));
    } catch {
      // silent — low-stakes interaction
    }
  }

  async function handleNewThread(title: string, content: string, category: ForumCategory, _media: MediaItem[]) {
    try {
      await createThread({ title, content, category, authorId: userId, authorName, reputationTags, vehicleTag });
      closeCompose();
    } catch {
      Alert.alert('Post failed', 'Could not submit your post. Please try again.');
      return;
    }
    try {
      await load();
    } catch {
      // silent — thread was created, reload failure is non-fatal
    }
  }

  const pinned  = threads.filter((t) => t.isPinned);
  const regular = threads.filter((t) => !t.isPinned);

  return (
    <View style={{ flex: 1 }}>
      <View style={lv.filterWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={lv.filterRow}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            setFilterAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 8);
          }}
        >
          {CATEGORIES.map((c) => {
            const active = c.key === activeCategory;
            return (
              <TouchableOpacity
                key={c.key}
                style={[lv.chip, active && { backgroundColor: c.color + '20', borderColor: c.color }]}
                onPress={() => setActiveCategory(c.key as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name={c.icon as any} size={11} color={active ? c.color : C.textMuted} />
                <Text style={[lv.chipText, active && { color: c.color }]}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {!filterAtEnd && (
          <LinearGradient
            colors={['transparent', C.bg]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={lv.filterFade}
            pointerEvents="none"
          />
        )}
      </View>

      {loading ? (
        <View style={lv.loadingWrap}><ActivityIndicator color={C.accentFg} /></View>
      ) : loadError ? (
        <View style={lv.loadingWrap}>
          <MaterialCommunityIcons name="wifi-off" size={28} color={C.textMuted} />
          <Text style={{ color: C.textMuted, marginTop: 10 }}>Failed to load threads</Text>
          <TouchableOpacity onPress={load} style={{ marginTop: 12 }}>
            <Text style={{ color: C.accentFg, fontWeight: '600' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={lv.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={C.accentFg} />}
        >
          <View style={lv.statsBar}>
            <View style={lv.stat}><MaterialCommunityIcons name="account-group" size={12} color={C.accentFg} /><Text style={lv.statText}>{threads.length} threads</Text></View>
            <View style={lv.statDivider} />
            <View style={lv.stat}><MaterialCommunityIcons name="lightning-bolt" size={12} color="#22c55e" /><Text style={lv.statText}>Malaysian EV Community</Text></View>
            <View style={lv.statDivider} />
            <View style={lv.stat}><MaterialCommunityIcons name="shield" size={12} color="#a78bfa" /><Text style={lv.statText}>Crowd-verified</Text></View>
          </View>

          {pinned.length > 0 && (
            <>
              <Text style={lv.sectionLabel}>📌 Pinned</Text>
              {pinned.map((t) => (
                <ThreadCard key={t.id} thread={t} userId={userId} onPress={() => onSelectThread(t.id)} onUpvote={() => handleUpvote(t.id)} />
              ))}
            </>
          )}

          {pinned.length > 0 && regular.length > 0 && <Text style={lv.sectionLabel}>Recent</Text>}
          {regular.map((t) => (
            <ThreadCard key={t.id} thread={t} userId={userId} onPress={() => onSelectThread(t.id)} onUpvote={() => handleUpvote(t.id)} />
          ))}

          {threads.length === 0 && (
            <View style={lv.empty}>
              <View style={lv.emptyRing}>
                <MaterialCommunityIcons name="lightning-bolt" size={28} color={C.accentFg} />
              </View>
              <Text style={lv.emptyTitle}>Start the conversation</Text>
              <Text style={lv.emptyHint}>
                {activeCategory === 'all'
                  ? 'No threads yet. Be the first Malaysian EV owner to post.'
                  : `No threads in this category yet. Open the discussion.`}
              </Text>
              <TouchableOpacity style={lv.emptyBtn} onPress={openCompose} activeOpacity={0.8}>
                <Text style={lv.emptyBtnTxt}>+ New Thread</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {threads.length > 0 && (
        <TouchableOpacity
          style={[lv.fab, { bottom: 16 + insets.bottom }]}
          onPress={openCompose}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons name="pencil" size={22} color={C.accent} />
        </TouchableOpacity>
      )}

      {showCompose && (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: composeY }], zIndex: 20 }]}>
          <ComposeScreen onClose={closeCompose} onSubmit={handleNewThread} />
        </Animated.View>
      )}
    </View>
  );
}

// ─── News types & helpers ─────────────────────────────────────────────────────

interface NewsItem {
  title: string;
  source: { name: string };
  publishedAt: string;
  image: string | null;
  url: string;
}

function newsTimeAgo(dateStr: string): string {
  const ms = new Date(dateStr).getTime();
  if (!dateStr || isNaN(ms)) return 'Recently';
  const diff = Date.now() - ms;
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (h < 1)  return 'Just now';
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

// ─── News feed view ───────────────────────────────────────────────────────────

function NewsView({ C }: { C: ReturnType<typeof useThemeColors> }) {
  const s = React.useMemo(() => makeNewsStyles(C), [C]);
  const insets = useSafeAreaInsets();
  const [news, setNews]               = useState<NewsItem[]>([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [webViewUrl, setWebViewUrl]   = useState<string | null>(null);
  const [webViewTitle, setWebViewTitle] = useState('');
  const [webLoading, setWebLoading]   = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => { return () => { mountedRef.current = false; }; }, []);

  const fetchNews = useCallback((isRefresh = false) => {
    const key = process.env.EXPO_PUBLIC_GNEWS_API_KEY;
    if (!key) { setLoading(false); return; }
    isRefresh ? setRefreshing(true) : setLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch(`https://gnews.io/api/v4/search?q=electric+vehicle+malaysia+EV&lang=en&max=10&apikey=${key}`, { signal: controller.signal })
      .then(r => r.json())
      .then(j => { if (mountedRef.current && j.articles?.length) setNews(j.articles.slice(0, 10)); })
      .catch(() => {})
      .finally(() => { clearTimeout(timeout); if (mountedRef.current) { setLoading(false); setRefreshing(false); } });
  }, []);

  useEffect(() => { fetchNews(); }, [fetchNews]);

  return (
    <>
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={s.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchNews(true)} tintColor={C.accentFg} />}
    >
      {/* Header row */}
      <View style={s.headerRow}>
        <Text style={s.headerTitle}>EV News</Text>
        <TouchableOpacity
          style={s.viewAllBtn}
          onPress={() => WebBrowser.openBrowserAsync('https://news.google.com/search?q=EV+Malaysia+electric+car')}
        >
          <Text style={s.viewAllTxt}>View All</Text>
          <MaterialCommunityIcons name="open-in-new" size={12} color={C.accentFg} />
        </TouchableOpacity>
      </View>

      {loading ? (
        [0, 1, 2].map(i => (
          <View key={i} style={s.card}>
            <Skeleton width="100%" height={160} radius={R.lg} />
            <View style={{ gap: S.sm, paddingTop: S.md }}>
              <Skeleton width="85%" height={14} />
              <Skeleton width="60%" height={14} />
              <Skeleton width="40%" height={11} />
            </View>
          </View>
        ))
      ) : news.length === 0 ? (
        <View style={s.empty}>
          <MaterialCommunityIcons name="newspaper-variant-outline" size={40} color={C.textMuted} />
          <Text style={s.emptyTitle}>No news available</Text>
          <Text style={s.emptySub}>Add a GNews API key to enable the news feed</Text>
        </View>
      ) : (
        news.map((item, i) => (
          <TouchableOpacity
            key={i}
            style={s.card}
            activeOpacity={0.8}
            onPress={() => {
              if (item.url) {
                setWebViewTitle(item.source.name || 'Article');
                setWebViewUrl(item.url);
              }
            }}
          >
            <View style={s.cardThumb}>
              {item.image ? (
                <Image source={{ uri: item.image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <View style={s.cardThumbFallback}>
                  <MaterialCommunityIcons name="newspaper-variant" size={32} color={C.textMuted} />
                </View>
              )}
              <View style={s.sourcePill}>
                <Text style={s.sourcePillTxt} numberOfLines={1}>{item.source.name}</Text>
              </View>
            </View>
            <View style={s.cardBody}>
              <Text style={s.cardTitle} numberOfLines={3}>{item.title}</Text>
              <View style={s.cardMeta}>
                <MaterialCommunityIcons name="clock-outline" size={11} color={C.textMuted} />
                <Text style={s.cardMetaTxt}>{newsTimeAgo(item.publishedAt)}</Text>
                <MaterialCommunityIcons name="book-open-outline" size={11} color={C.textMuted} style={{ marginLeft: 'auto' }} />
              </View>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>

    {/* In-app article reader */}
    <Modal
      visible={!!webViewUrl}
      animationType="slide"
      transparent={false}
      onRequestClose={() => setWebViewUrl(null)}
    >
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {/* Header */}
        <View style={{
          paddingTop: insets.top,
          borderBottomWidth: 1,
          borderBottomColor: C.border,
          backgroundColor: C.bg,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
            <TouchableOpacity onPress={() => setWebViewUrl(null)} style={{ padding: 8, marginRight: 4 }} activeOpacity={0.7}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
            </TouchableOpacity>
            <Text style={{ ...T.labelLg, color: C.text, flex: 1 }} numberOfLines={1}>{webViewTitle}</Text>
            {webLoading && <ActivityIndicator size="small" color={C.accentFg} style={{ marginRight: 8 }} />}
          </View>
        </View>
        {/* WebView */}
        {webViewUrl && (
          <WebView
            source={{ uri: webViewUrl }}
            style={{ flex: 1 }}
            onLoadStart={() => setWebLoading(true)}
            onLoadEnd={() => setWebLoading(false)}
            startInLoadingState={true}
            renderLoading={() => (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg }}>
                <ActivityIndicator size="large" color={C.accentFg} />
              </View>
            )}
          />
        )}
        {/* Bottom safe area */}
        <View style={{ height: insets.bottom, backgroundColor: C.bg }} />
      </View>
    </Modal>
    </>
  );
}

function makeNewsStyles(C: ReturnType<typeof useThemeColors>) {
  return StyleSheet.create({
    scroll:       { paddingHorizontal: S.lg, paddingTop: S.md, paddingBottom: S['4xl'] },
    headerRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: S.lg },
    headerTitle:  { ...T.titleMd, color: C.text },
    viewAllBtn:   { flexDirection: 'row', alignItems: 'center', gap: S.xs },
    viewAllTxt:   { ...T.label, color: C.accentFg },

    card:         { backgroundColor: C.card, borderRadius: R.xl, borderWidth: 1, borderColor: C.border, overflow: 'hidden', marginBottom: S.md },
    cardThumb:    { height: 160, backgroundColor: C.surface, position: 'relative' },
    cardThumbFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    sourcePill:   { position: 'absolute', bottom: S.sm, left: S.sm, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: R.full, paddingHorizontal: S.sm, paddingVertical: 3, maxWidth: '70%' },
    sourcePillTxt:{ fontSize: 10, fontFamily: FontFamily.poppinsMedium, color: '#fff', letterSpacing: 0.2 },
    cardBody:     { padding: S.md, gap: S.sm },
    cardTitle:    { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text, lineHeight: 20 },
    cardMeta:     { flexDirection: 'row', alignItems: 'center', gap: S.xs },
    cardMetaTxt:  { ...T.caption, color: C.textMuted },

    empty:        { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80, gap: S.md },
    emptyTitle:   { ...T.titleSm, color: C.textSub },
    emptySub:     { ...T.caption, color: C.textMuted, textAlign: 'center', maxWidth: 240 },
  });
}

// ─── Root screen ──────────────────────────────────────────────────────────────

export function ForumScreen() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeShellStyles(C), [C]);

  const profile  = useStore((st) => st.profile);
  const vehicle  = useStore((st) => st.vehicle);
  const sessions = useStore((st) => st.chargingSessions);

  const userId         = profile?.id ?? '';
  const authorName     = profile?.name ?? 'Anonymous';
  const reputationTags = computeReputationTags(vehicle, sessions);
  const vehicleTag     = vehicle ? `${vehicle.make} ${vehicle.model}` : undefined;

  const [communityTab, setCommunityTab] = useState<'forum' | 'news'>('forum');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const slideX = useRef(new Animated.Value(SCREEN_W)).current;

  function navigateToThread(id: string) {
    setActiveThreadId(id);
    slideX.setValue(SCREEN_W);
    Animated.spring(slideX, { toValue: 0, useNativeDriver: true, tension: 70, friction: 14 }).start();
  }

  function navigateBack() {
    Animated.timing(slideX, { toValue: SCREEN_W, duration: 220, useNativeDriver: true }).start(() => {
      setActiveThreadId(null);
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Tab switcher */}
      <View style={s.tabBar}>
        {(['forum', 'news'] as const).map((key) => (
          <TouchableOpacity
            key={key}
            style={[s.tab, communityTab === key && s.tabActive]}
            onPress={() => setCommunityTab(key)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name={key === 'forum' ? 'forum-outline' : 'newspaper-variant-outline'}
              size={15}
              color={communityTab === key ? C.onAccent : C.textSub}
            />
            <Text style={[s.tabTxt, communityTab === key && s.tabTxtActive]}>
              {key === 'forum' ? 'Forum' : 'EV News'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {communityTab === 'forum' ? (
        <ForumListView
          userId={userId}
          authorName={authorName}
          reputationTags={reputationTags}
          vehicleTag={vehicleTag}
          onSelectThread={navigateToThread}
        />
      ) : (
        <NewsView C={C} />
      )}

      {activeThreadId && (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 10, transform: [{ translateX: slideX }] }]}>
          <ThreadDetailView
            threadId={activeThreadId}
            userId={userId}
            authorName={authorName}
            reputationTags={reputationTags}
            vehicleTag={vehicleTag}
            onBack={navigateBack}
          />
        </Animated.View>
      )}
    </View>
  );
}

function makeShellStyles(C: ReturnType<typeof useThemeColors>) {
  return StyleSheet.create({
    tabBar:       { flexDirection: 'row', paddingHorizontal: S.lg, paddingVertical: S.sm, gap: S.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
    tab:          { flexDirection: 'row', alignItems: 'center', gap: S.xs, paddingVertical: S.sm - 1, paddingHorizontal: S.md, borderRadius: R.full, borderWidth: 1, borderColor: C.border },
    tabActive:    { backgroundColor: C.accent, borderColor: C.accent },
    tabTxt:       { ...T.label, color: C.textSub },
    tabTxtActive: { color: C.onAccent },
  });
}
