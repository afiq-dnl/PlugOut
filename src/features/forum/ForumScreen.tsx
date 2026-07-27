import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, KeyboardAvoidingView, Platform, Animated,
  ActivityIndicator, Alert, Dimensions, Image, Keyboard,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { ForumThread, ForumReply, ForumCategory } from '../../core/types';
import {
  getThreads, getThread, createThread, toggleUpvoteThread,
  getReplies, createReply, toggleUpvoteReply, verifyStatusReport,
  computeReputationTags,
} from '../../core/services/forumService';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORIES: { key: ForumCategory | 'all'; label: string; icon: string; color: string }[] = [
  { key: 'all',          label: 'All',            icon: 'grid',          color: '#8b8fa8' },
  { key: 'range_anxiety',label: 'Range & Battery', icon: 'battery',       color: '#3b82f6' },
  { key: 'hardware',     label: 'Hardware Help',   icon: 'tools',          color: '#ef4444' },
  { key: 'local_updates',label: 'Local Updates',   icon: 'map-marker',       color: '#22c55e' },
  { key: 'charging_tips',label: 'Charging Tips',   icon: 'lightning-bolt',           color: '#f59e0b' },
  { key: 'general',      label: 'General',         icon: 'forum',color: '#a78bfa' },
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

// ─── Shared UI atoms ─────────────────────────────────────────────────────────

function CategoryBadge({ category }: { category: ForumCategory }) {
  const meta = CATEGORIES.find((c) => c.key === category)!;
  return (
    <View style={[atom.badge, { backgroundColor: meta.color + '20', borderColor: meta.color + '40' }]}>
      <MaterialCommunityIcons name={meta.icon as any} size={9} color={meta.color} />
      <Text style={[atom.badgeText, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

function ReputationTag({ label }: { label: string }) {
  return (
    <View style={atom.repTag}>
      <Text style={atom.repTagText}>{label}</Text>
    </View>
  );
}

function UpvoteButton({ count, voted, onPress, small }: { count: number; voted: boolean; onPress: () => void; small?: boolean }) {
  return (
    <TouchableOpacity style={[atom.upvote, voted && atom.upvoteVoted, small && atom.upvoteSmall]} onPress={onPress} activeOpacity={0.75}>
      <MaterialCommunityIcons name="arrow-up" size={small ? 12 : 14} color={voted ? '#3b82f6' : '#4b4f6a'} />
      <Text style={[atom.upvoteCount, voted && atom.upvoteCountVoted, small && atom.upvoteCountSmall]}>{count}</Text>
    </TouchableOpacity>
  );
}

const atom = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  badgeText: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  repTag: { backgroundColor: '#1e2235', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  repTagText: { fontSize: 9, color: '#4b4f6a', fontWeight: '600' },
  upvote: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#1a1d2e', borderRadius: 8, borderWidth: 1, borderColor: '#252840',
    paddingHorizontal: 10, paddingVertical: 6,
  },
  upvoteVoted:      { backgroundColor: '#3b82f618', borderColor: '#3b82f640' },
  upvoteSmall:      { paddingHorizontal: 8, paddingVertical: 5 },
  upvoteCount:      { fontSize: 13, fontWeight: '700', color: '#4b4f6a' },
  upvoteCountVoted: { color: '#3b82f6' },
  upvoteCountSmall: { fontSize: 11 },
});

// ─── Thread list card ─────────────────────────────────────────────────────────

function ThreadCard({ thread, userId, onPress, onUpvote }: {
  thread: ForumThread; userId: string; onPress: () => void; onUpvote: () => void;
}) {
  const voted = thread.upvotedBy.includes(userId);
  return (
    <TouchableOpacity style={tc.card} onPress={onPress} activeOpacity={0.85}>
      {thread.isPinned && (
        <View style={tc.pinRow}>
          <MaterialCommunityIcons name="bookmark" size={10} color="#f59e0b" />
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
          <View style={tc.authorRow}>
            <View style={tc.avatar}>
              <Text style={tc.avatarText}>{thread.authorName[0]}</Text>
            </View>
            <View>
              <Text style={tc.authorName}>{thread.authorName}</Text>
              <View style={tc.tagRow}>
                {thread.reputationTags.slice(0, 2).map((t) => <ReputationTag key={t} label={t} />)}
              </View>
            </View>
          </View>
        </View>
        <View style={tc.statsRow}>
          <View style={tc.stat}>
            <MaterialCommunityIcons name="message" size={11} color="#4b4f6a" />
            <Text style={tc.statText}>{thread.replyCount}</Text>
          </View>
          <Text style={tc.time}>{timeAgo(thread.createdAt)}</Text>
          <UpvoteButton count={thread.upvotes} voted={voted} onPress={onUpvote} small />
        </View>
      </View>
    </TouchableOpacity>
  );
}
const tc = StyleSheet.create({
  card:        { backgroundColor: '#111827', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#1e2235', gap: 8 },
  pinRow:      { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pinText:     { fontSize: 10, color: '#f59e0b', fontWeight: '600' },
  header:      { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chargerBadge:{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#22c55e18', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: '#22c55e30', maxWidth: 160 },
  chargerText: { fontSize: 9, color: '#22c55e', fontWeight: '600' },
  title:       { fontSize: 14, fontWeight: '700', color: '#e8eaf0', lineHeight: 20 },
  preview:     { fontSize: 12, color: '#4b4f6a', lineHeight: 17 },
  footer:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  authorCol:   { flex: 1 },
  authorRow:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar:      { width: 28, height: 28, borderRadius: 14, backgroundColor: '#1e2a4a', alignItems: 'center', justifyContent: 'center' },
  avatarText:  { fontSize: 12, fontWeight: '700', color: '#3b82f6' },
  authorName:  { fontSize: 11, color: '#8b8fa8', fontWeight: '600', marginBottom: 3 },
  tagRow:      { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  statsRow:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stat:        { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statText:    { fontSize: 11, color: '#4b4f6a' },
  time:        { fontSize: 10, color: '#3a3d52' },
});

// ─── Reply card ───────────────────────────────────────────────────────────────

function ReplyCard({ reply, userId, onUpvote, onVerify }: {
  reply: ForumReply; userId: string; onUpvote: () => void; onVerify: () => void;
}) {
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
        <View style={tc.authorRow}>
          <View style={[tc.avatar, { width: 24, height: 24, borderRadius: 12 }]}>
            <Text style={[tc.avatarText, { fontSize: 10 }]}>{reply.authorName[0]}</Text>
          </View>
          <View>
            <Text style={rc.authorName}>{reply.authorName}</Text>
            <View style={tc.tagRow}>
              {reply.reputationTags.slice(0, 1).map((t) => <ReputationTag key={t} label={t} />)}
            </View>
          </View>
        </View>
        <View style={tc.statsRow}>
          <Text style={tc.time}>{timeAgo(reply.createdAt)}</Text>
          <UpvoteButton count={reply.upvotes} voted={voted} onPress={onUpvote} small />
        </View>
      </View>
    </View>
  );
}
const rc = StyleSheet.create({
  card:          { backgroundColor: '#111827', borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#1e2235', gap: 10 },
  statusBanner:  { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, borderWidth: 1, padding: 8, flexWrap: 'wrap' },
  statusLabel:   { fontSize: 11, fontWeight: '700' },
  verifyCount:   { fontSize: 11, color: '#4b4f6a', flex: 1 },
  verifyBtn:     { backgroundColor: '#22c55e20', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#22c55e40' },
  verifyBtnText: { fontSize: 11, color: '#22c55e', fontWeight: '700' },
  verifiedCheck: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  verifiedCheckText: { fontSize: 10, color: '#22c55e' },
  content:       { fontSize: 13, color: '#c8cad8', lineHeight: 20 },
  footer:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  authorName:    { fontSize: 11, color: '#8b8fa8', fontWeight: '600', marginBottom: 2 },
});

// ─── Full-screen compose (New Thread) ────────────────────────────────────────

type MediaItem = { uri: string; type: 'image' | 'video' };

function ComposeScreen({ onClose, onSubmit }: {
  onClose: () => void;
  onSubmit: (title: string, content: string, category: ForumCategory, media: MediaItem[]) => Promise<void>;
}) {
  const profile = useStore((s) => s.profile);
  const [title,       setTitle]       = useState('');
  const [content,     setContent]     = useState('');
  const [category,    setCategory]    = useState<ForumCategory>('general');
  const [posting,     setPosting]     = useState(false);
  const [dropOpen,    setDropOpen]    = useState(false);
  const [media,       setMedia]       = useState<MediaItem[]>([]);
  const contentRef = useRef<TextInput>(null);

  const categories  = CATEGORIES.filter((c) => c.key !== 'all') as { key: ForumCategory; label: string; icon: string; color: string }[];
  const activeCat   = categories.find((c) => c.key === category)!;
  const canPost     = title.trim().length > 0 && content.trim().length > 0;
  const mediaCount  = media.length;

  async function handlePost() {
    if (!canPost || posting) return;
    setPosting(true);
    await onSubmit(title.trim(), content.trim(), category, media);
    setPosting(false);
  }

  async function requestPerm() {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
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
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const IP = require('expo-image-picker');
      if (!await requestPerm()) return;
      const result = await IP.launchImageLibraryAsync({
        mediaTypes: IP.MediaTypeOptions.Images,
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
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const IP = require('expo-image-picker');
      if (!await requestPerm()) return;
      const result = await IP.launchImageLibraryAsync({
        mediaTypes: IP.MediaTypeOptions.Videos,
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
    <SafeAreaView style={cs.root}>
      {/* Nav bar */}
      <View style={cs.navbar}>
        <TouchableOpacity style={cs.cancelBtn} onPress={onClose} disabled={posting}>
          <Text style={cs.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={cs.navTitle}>New thread</Text>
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

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={cs.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={cs.composeRow}>
            {/* Avatar */}
            <View style={cs.avatar}>
              <Text style={cs.avatarText}>{(profile?.name ?? 'A')[0].toUpperCase()}</Text>
            </View>

            <View style={cs.fields}>
              {/* Category dropdown */}
              <TouchableOpacity
                style={[cs.catSelector, { borderColor: activeCat.color + '60' }]}
                onPress={() => setDropOpen((v) => !v)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name={activeCat.icon as any} size={13} color={activeCat.color} />
                <Text style={[cs.catSelectorText, { color: activeCat.color }]}>{activeCat.label}</Text>
                <MaterialCommunityIcons name={dropOpen ? 'chevron-up' : 'chevron-down'} size={13} color={activeCat.color} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>

              {/* Dropdown list */}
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

              {/* Title */}
              <TextInput
                style={cs.titleInput}
                placeholder="Give your thread a title…"
                placeholderTextColor="#3a3d52"
                value={title}
                onChangeText={setTitle}
                maxLength={120}
                returnKeyType="next"
                onSubmitEditing={() => contentRef.current?.focus()}
                blurOnSubmit={false}
                autoFocus={!dropOpen}
              />
              <View style={cs.divider} />

              {/* Body */}
              <TextInput
                ref={contentRef}
                style={cs.contentInput}
                placeholder="What do you want to discuss with the community?"
                placeholderTextColor="#3a3d52"
                value={content}
                onChangeText={setContent}
                multiline
                maxLength={2000}
                textAlignVertical="top"
              />

              {/* Media thumbnails */}
              {media.length > 0 && (
                <View style={cs.imageRow}>
                  {media.map((item) => (
                    <View key={item.uri} style={cs.thumbWrap}>
                      {item.type === 'image' ? (
                        <Image source={{ uri: item.uri }} style={cs.thumb} resizeMode="cover" />
                      ) : (
                        <View style={[cs.thumb, cs.videoThumb]}>
                          <MaterialCommunityIcons name="play-circle" size={30} color="#fff" />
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

        {/* Bottom toolbar */}
        <View style={cs.toolbar}>
          <TouchableOpacity style={cs.toolbarBtn} onPress={pickImages} disabled={mediaCount >= 4} activeOpacity={0.75}>
            <MaterialCommunityIcons name="image" size={20} color={mediaCount >= 4 ? '#252840' : '#4b4f6a'} />
          </TouchableOpacity>
          <TouchableOpacity style={cs.toolbarBtn} onPress={pickVideo} disabled={mediaCount >= 4} activeOpacity={0.75}>
            <MaterialCommunityIcons name="video" size={20} color={mediaCount >= 4 ? '#252840' : '#4b4f6a'} />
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const cs = StyleSheet.create({
  root:             { flex: 1, backgroundColor: '#0a0c14' },
  navbar:           { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1e2235' },
  cancelBtn:        { paddingVertical: 4, paddingRight: 12 },
  cancelText:       { fontSize: 15, color: '#4b4f6a' },
  navTitle:         { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: '#e8eaf0' },
  postBtn:          { backgroundColor: '#1a1d2e', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7, borderWidth: 1, borderColor: '#252840' },
  postBtnReady:     { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  postBtnText:      { fontSize: 14, fontWeight: '700', color: '#4b4f6a' },
  postBtnTextReady: { color: '#fff' },
  body:             { padding: 16, paddingBottom: 32 },
  composeRow:       { flexDirection: 'row', gap: 12 },
  avatar:           { width: 38, height: 38, borderRadius: 19, backgroundColor: '#1e2a4a', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  avatarText:       { fontSize: 15, fontWeight: '700', color: '#3b82f6' },
  fields:           { flex: 1, gap: 12 },

  // Category dropdown
  catSelector:      { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#1a1d2e', borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  catSelectorText:  { fontSize: 13, fontWeight: '700' },
  dropdown:         { backgroundColor: '#111827', borderRadius: 12, borderWidth: 1, borderColor: '#1e2235', overflow: 'hidden', marginTop: -4 },
  dropItem:         { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  dropIcon:         { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dropItemText:     { fontSize: 13, fontWeight: '600', color: '#8b8fa8' },

  titleInput:       { fontSize: 18, fontWeight: '700', color: '#e8eaf0', lineHeight: 26, minHeight: 36 },
  divider:          { height: 1, backgroundColor: '#1e2235' },
  contentInput:     { fontSize: 15, color: '#c8cad8', lineHeight: 23, minHeight: 140 },

  // Media
  imageRow:         { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  thumbWrap:        { width: 80, height: 80, borderRadius: 10, backgroundColor: '#1a1d2e', borderWidth: 1, borderColor: '#1e2235', overflow: 'hidden' },
  thumb:            { width: '100%', height: '100%' },
  videoThumb:       { backgroundColor: '#0d1520', alignItems: 'center', justifyContent: 'center' },
  videoTag:         { position: 'absolute', bottom: 4, left: 4, backgroundColor: '#000000bb', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  videoTagText:     { fontSize: 8, color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
  thumbRemove:      { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: '#000000cc', alignItems: 'center', justifyContent: 'center' },

  // Bottom toolbar
  toolbar:          { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#1e2235', paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  toolbarBtn:       { padding: 4 },
  toolbarDivider:   { flex: 1 },
  charCount:        { fontSize: 11, color: '#3a3d52' },
  imageCount:       { fontSize: 11, color: '#3b82f6', fontWeight: '600' },
});

// ─── New Reply composer ───────────────────────────────────────────────────────

function ReplyComposer({ onSubmit, hasCharger }: { onSubmit: (text: string, isStatus: boolean, status?: 'operational' | 'degraded' | 'offline') => void; hasCharger: boolean }) {
  const [text,      setText]      = useState('');
  const [isStatus,  setIsStatus]  = useState(false);
  const [statusVal, setStatusVal] = useState<'operational' | 'degraded' | 'offline'>('operational');

  return (
    <View style={comp.wrap}>
      {hasCharger && (
          <View style={comp.statusToggleRow}>
            <TouchableOpacity
              style={[comp.statusToggle, isStatus && comp.statusToggleOn]}
              onPress={() => setIsStatus((v) => !v)}
            >
              <MaterialCommunityIcons name="lightning-bolt" size={11} color={isStatus ? '#f59e0b' : '#4b4f6a'} />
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
            placeholderTextColor="#3a3d52"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            style={[comp.sendBtn, !text.trim() && comp.sendBtnDisabled]}
            onPress={() => {
              if (text.trim()) {
                onSubmit(text.trim(), isStatus, isStatus ? statusVal : undefined);
                setText('');
                setIsStatus(false);
              }
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="send" size={16} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
  );
}
const comp = StyleSheet.create({
  wrap:               { backgroundColor: '#0f1117', borderTopWidth: 1, borderTopColor: '#1e2235', padding: 12, gap: 8 },
  statusToggleRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  statusToggle:       { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#1a1d2e', borderWidth: 1, borderColor: '#252840' },
  statusToggleOn:     { backgroundColor: '#f59e0b18', borderColor: '#f59e0b40' },
  statusToggleText:   { fontSize: 11, color: '#4b4f6a', fontWeight: '600' },
  statusToggleTextOn: { color: '#f59e0b' },
  statusBtns:         { flexDirection: 'row', gap: 6 },
  statusBtn:          { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#1a1d2e', borderWidth: 1, borderColor: '#252840' },
  statusBtnText:      { fontSize: 10, color: '#4b4f6a', fontWeight: '600' },
  inputRow:           { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  input:              { flex: 1, backgroundColor: '#1a1d2e', borderRadius: 12, borderWidth: 1, borderColor: '#252840', paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#e8eaf0', maxHeight: 100 },
  sendBtn:            { width: 42, height: 42, borderRadius: 12, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled:    { backgroundColor: '#1a1d2e' },
});

// ─── Thread detail view ───────────────────────────────────────────────────────

function ThreadDetailView({ threadId, userId, authorName, reputationTags, vehicleTag, onBack }: {
  threadId: string; userId: string; authorName: string; reputationTags: string[]; vehicleTag?: string; onBack: () => void;
}) {
  const [thread,         setThread]         = useState<ForumThread | null>(null);
  const [replies,        setReplies]        = useState<ForumReply[]>([]);
  const [loading,        setLoading]        = useState(true);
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
    const [t, r] = await Promise.all([getThread(threadId), getReplies(threadId)]);
    setThread(t);
    setReplies(r);
    setLoading(false);
  }, [threadId]);

  useEffect(() => { load(); }, [load]);

  async function handleUpvoteThread() {
    const updated = await toggleUpvoteThread(threadId, userId);
    if (updated) setThread(updated);
  }

  async function handleUpvoteReply(replyId: string) {
    const updated = await toggleUpvoteReply(threadId, replyId, userId);
    if (updated) setReplies((prev) => prev.map((r) => r.id === replyId ? updated : r));
  }

  async function handleVerify(replyId: string) {
    const updated = await verifyStatusReport(threadId, replyId, userId);
    if (updated) setReplies((prev) => prev.map((r) => r.id === replyId ? updated : r));
  }

  async function handleSubmitReply(content: string, isStatus: boolean, statusValue?: 'operational' | 'degraded' | 'offline') {
    const profile = thread; // we have authorName from thread context — use userId's profile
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
  }

  const voted = thread?.upvotedBy.includes(userId) ?? false;
  const catMeta = thread ? CATEGORIES.find((c) => c.key === thread.category) : null;

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Header — outside KAV so it stays fixed */}
      <View style={dv.header}>
        <TouchableOpacity style={dv.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={18} color="#e8eaf0" />
        </TouchableOpacity>
        <Text style={dv.headerTitle} numberOfLines={1}>{thread?.title ?? ''}</Text>
        {thread && (
          <UpvoteButton count={thread.upvotes} voted={voted} onPress={handleUpvoteThread} small />
        )}
      </View>

      <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
        {loading ? (
          <View style={dv.loadingWrap}><ActivityIndicator color="#3b82f6" size="large" /></View>
        ) : !thread ? (
          <View style={dv.loadingWrap}><Text style={{ color: '#4b4f6a' }}>Thread not found</Text></View>
        ) : (
          <>
            <ScrollView ref={scrollRef} style={dv.scroll} contentContainerStyle={dv.content}>
              {/* Original post */}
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
                  <View style={tc.authorRow}>
                    <View style={tc.avatar}>
                      <Text style={tc.avatarText}>{thread.authorName[0]}</Text>
                    </View>
                    <View>
                      <Text style={tc.authorName}>{thread.authorName}</Text>
                      <View style={tc.tagRow}>
                        {thread.reputationTags.map((t) => <ReputationTag key={t} label={t} />)}
                      </View>
                    </View>
                  </View>
                  <Text style={tc.time}>{timeAgo(thread.createdAt)}</Text>
                </View>
              </View>

              {/* Charger status summary (local_updates threads) */}
              {thread.category === 'local_updates' && replies.some((r) => r.isStatusReport) && (
                <View style={dv.statusSummary}>
                  <MaterialCommunityIcons name="lightning-bolt" size={12} color="#3b82f6" />
                  <Text style={dv.statusSummaryText}>
                    {replies.filter((r) => r.isStatusReport).length} community status report{replies.filter((r) => r.isStatusReport).length !== 1 ? 's' : ''} below
                  </Text>
                </View>
              )}

              {/* Replies */}
              <View style={dv.repliesHeader}>
                <Text style={dv.repliesCount}>{replies.length} {replies.length === 1 ? 'reply' : 'replies'}</Text>
              </View>
              {replies.length === 0 && (
                <View style={dv.noReplies}>
                  <MaterialCommunityIcons name="forum" size={28} color="#1e2235" />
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

            {/* Reply composer */}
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
const dv = StyleSheet.create({
  header:       { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#0f1117', borderBottomWidth: 1, borderBottomColor: '#1e2235' },
  backBtn:      { width: 36, height: 36, borderRadius: 10, backgroundColor: '#1a1d2e', alignItems: 'center', justifyContent: 'center' },
  headerTitle:  { flex: 1, fontSize: 15, fontWeight: '700', color: '#e8eaf0' },
  loadingWrap:  { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll:       { flex: 1, backgroundColor: '#0a0c14' },
  content:      { padding: 16 },
  opCard:       { backgroundColor: '#111827', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#1e2235', gap: 10 },
  opMeta:       { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  opTitle:      { fontSize: 17, fontWeight: '800', color: '#e8eaf0', lineHeight: 24 },
  opContent:    { fontSize: 14, color: '#c8cad8', lineHeight: 22 },
  opFooter:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 },
  statusSummary:{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#3b82f610', borderRadius: 8, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: '#3b82f620' },
  statusSummaryText: { fontSize: 12, color: '#3b82f6' },
  repliesHeader:{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  repliesCount: { fontSize: 11, fontWeight: '700', color: '#4b4f6a', textTransform: 'uppercase', letterSpacing: 0.8 },
  noReplies:    { alignItems: 'center', paddingVertical: 32, gap: 10 },
  noRepliesText:{ fontSize: 13, color: '#3a3d52' },
});

// ─── Forum list view ──────────────────────────────────────────────────────────

function ForumListView({ userId, authorName, reputationTags, vehicleTag, onSelectThread }: {
  userId: string; authorName: string; reputationTags: string[]; vehicleTag?: string; onSelectThread: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [threads,        setThreads]        = useState<ForumThread[]>([]);
  const [activeCategory, setActiveCategory] = useState<ForumCategory | 'all'>('all');
  const [loading,        setLoading]        = useState(true);
  const [showCompose,    setShowCompose]    = useState(false);
  const composeY = useRef(new Animated.Value(SCREEN_H)).current;

  const load = useCallback(async () => {
    setLoading(true);
    const cat = activeCategory === 'all' ? undefined : activeCategory;
    setThreads(await getThreads(cat));
    setLoading(false);
  }, [activeCategory]);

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
    const updated = await toggleUpvoteThread(threadId, userId);
    if (updated) setThreads((prev) => prev.map((t) => t.id === threadId ? updated : t));
  }

  async function handleNewThread(title: string, content: string, category: ForumCategory, _media: MediaItem[]) {
    await createThread({ title, content, category, authorId: userId, authorName, reputationTags, vehicleTag });
    closeCompose();
    await load();
  }

  const pinned  = threads.filter((t) => t.isPinned);
  const regular = threads.filter((t) => !t.isPinned);

  return (
    <View style={{ flex: 1 }}>
      {/* Category filter */}
      <View style={lv.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={lv.filterRow}>
          {CATEGORIES.map((c) => {
            const active = c.key === activeCategory;
            return (
              <TouchableOpacity
                key={c.key}
                style={[lv.chip, active && { backgroundColor: c.color + '20', borderColor: c.color }]}
                onPress={() => setActiveCategory(c.key as any)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name={c.icon as any} size={11} color={active ? c.color : '#4b4f6a'} />
                <Text style={[lv.chipText, active && { color: c.color }]}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={lv.loadingWrap}><ActivityIndicator color="#3b82f6" /></View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={lv.list}
          showsVerticalScrollIndicator={false}
        >
          {/* Community stats bar */}
          <View style={lv.statsBar}>
            <View style={lv.stat}><MaterialCommunityIcons name="account-group" size={12} color="#3b82f6" /><Text style={lv.statText}>{threads.length} threads</Text></View>
            <View style={lv.statDivider} />
            <View style={lv.stat}><MaterialCommunityIcons name="lightning-bolt" size={12} color="#22c55e" /><Text style={lv.statText}>Malaysian EV Community</Text></View>
            <View style={lv.statDivider} />
            <View style={lv.stat}><MaterialCommunityIcons name="shield" size={12} color="#a78bfa" /><Text style={lv.statText}>Crowd-verified</Text></View>
          </View>

          {/* Pinned */}
          {pinned.length > 0 && (
            <>
              <Text style={lv.sectionLabel}>📌 Pinned</Text>
              {pinned.map((t) => (
                <ThreadCard key={t.id} thread={t} userId={userId} onPress={() => onSelectThread(t.id)} onUpvote={() => handleUpvote(t.id)} />
              ))}
            </>
          )}

          {/* Regular */}
          {pinned.length > 0 && regular.length > 0 && <Text style={lv.sectionLabel}>Recent</Text>}
          {regular.map((t) => (
            <ThreadCard key={t.id} thread={t} userId={userId} onPress={() => onSelectThread(t.id)} onUpvote={() => handleUpvote(t.id)} />
          ))}

          {threads.length === 0 && (
            <View style={lv.empty}>
              <MaterialCommunityIcons name="forum" size={36} color="#1e2235" />
              <Text style={lv.emptyTitle}>No threads yet</Text>
              <Text style={lv.emptyHint}>Be the first to post in this category</Text>
            </View>
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {/* FAB — round icon button above tab bar, like Threads / X */}
      <TouchableOpacity
        style={[lv.fab, { bottom: 16 + insets.bottom }]}
        onPress={openCompose}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="pencil" size={22} color="#fff" />
      </TouchableOpacity>

      {/* Full-screen compose — slides up from bottom */}
      {showCompose && (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: composeY }], zIndex: 20 }]}>
          <ComposeScreen onClose={closeCompose} onSubmit={handleNewThread} />
        </Animated.View>
      )}
    </View>
  );
}
const lv = StyleSheet.create({
  filterWrap:  { backgroundColor: '#0a0c14', borderBottomWidth: 1, borderBottomColor: '#111827' },
  filterRow:   { paddingHorizontal: 16, paddingVertical: 10, gap: 8, flexDirection: 'row' },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, backgroundColor: '#1a1d2e', borderWidth: 1, borderColor: '#252840' },
  chipText:    { fontSize: 11, color: '#4b4f6a', fontWeight: '600' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list:        { padding: 14 },
  statsBar:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111827', borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#1e2235' },
  stat:        { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'center' },
  statText:    { fontSize: 10, color: '#4b4f6a', fontWeight: '600' },
  statDivider: { width: 1, height: 16, backgroundColor: '#1e2235' },
  sectionLabel:{ fontSize: 10, fontWeight: '700', color: '#3a3d52', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, marginTop: 4 },
  empty:       { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyTitle:  { fontSize: 15, fontWeight: '700', color: '#3a3d52' },
  emptyHint:   { fontSize: 12, color: '#252840', textAlign: 'center' },
  fab:         { position: 'absolute', bottom: 16, right: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center', shadowColor: '#3b82f6', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 12, elevation: 10 },
});

// ─── Root screen (manages list ↔ thread navigation) ───────────────────────────

export function ForumScreen() {
  const profile  = useStore((s) => s.profile);
  const vehicle  = useStore((s) => s.vehicle);
  const sessions = useStore((s) => s.chargingSessions);

  const userId         = profile?.id ?? '';
  const authorName     = profile?.name ?? 'Anonymous';
  const reputationTags = computeReputationTags(vehicle, sessions);
  const vehicleTag     = vehicle ? `${vehicle.make} ${vehicle.model}` : undefined;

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
    <View style={fs.container}>
      {/* List view — always mounted */}
      <ForumListView
        userId={userId}
        authorName={authorName}
        reputationTags={reputationTags}
        vehicleTag={vehicleTag}
        onSelectThread={navigateToThread}
      />

      {/* Thread detail — slides over the list */}
      {activeThreadId && (
        <Animated.View style={[fs.detailLayer, { transform: [{ translateX: slideX }] }]}>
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
const fs = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#0a0c14' },
  detailLayer: { ...StyleSheet.absoluteFill, backgroundColor: '#0a0c14', zIndex: 10 },
});
