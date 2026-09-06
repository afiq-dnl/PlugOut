import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Modal, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../../core/store';
import { getThreads, createThread } from '../../core/services/forumService';
import { useNetworkStatus } from '../../core/hooks/useNetworkStatus';
import { ForumThread, ForumCategory } from '../../core/types';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

// ─── Tab types ────────────────────────────────────────────────────────────────

type Tab = 'All' | 'Discussion';
const TABS: Tab[] = ['All', 'Discussion'];

type MediaItem = { uri: string; type: 'image' | 'video' };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── ThreadCard ───────────────────────────────────────────────────────────────

function ThreadCard({ t }: { t: ForumThread }) {
  const C = useThemeColors();
  const tc = React.useMemo(() => makeThreadStyles(C), [C]);
  return (
    <View style={tc.card}>
      <View style={tc.top}>
        <View style={tc.avatar}>
          <Text style={tc.avatarTxt}>{t.authorName.charAt(0)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={tc.author}>{t.authorName}</Text>
          <Text style={tc.time}>{timeAgo(t.createdAt)}</Text>
        </View>
        {t.vehicleTag && <View style={tc.vehiclePill}><Text style={tc.vehicleTxt}>{t.vehicleTag}</Text></View>}
      </View>
      <Text style={tc.title} numberOfLines={2}>{t.title}</Text>
      <Text style={tc.preview} numberOfLines={2}>{t.content}</Text>
      <View style={tc.footer}>
        <View style={tc.stat}>
          <MaterialCommunityIcons name="arrow-up" size={12} color={C.accentFg} />
          <Text style={tc.statTxt}>{t.upvotes}</Text>
        </View>
        <View style={tc.stat}>
          <MaterialCommunityIcons name="forum" size={12} color={C.textMuted} />
          <Text style={tc.statTxt}>{t.replyCount}</Text>
        </View>
      </View>
    </View>
  );
}

function makeThreadStyles(C: ColorSet) {
  return StyleSheet.create({
    card:       { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 },
    top:        { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
    avatar:     { width: 34, height: 34, borderRadius: 17, backgroundColor: C.accent + '22', alignItems: 'center', justifyContent: 'center' },
    avatarTxt:  { fontSize: 14, fontWeight: '700', color: C.accentFg },
    author:     { fontSize: 13, fontWeight: '700', color: C.text },
    time:       { fontSize: 11, color: C.textMuted, marginTop: 1 },
    vehiclePill:{ backgroundColor: C.blue + '22', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
    vehicleTxt: { fontSize: 10, color: C.blue, fontWeight: '600' },
    title:      { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 4 },
    preview:    { fontSize: 13, color: C.textMuted, lineHeight: 18, marginBottom: 10 },
    footer:     { flexDirection: 'row', gap: 14 },
    stat:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
    statTxt:    { fontSize: 12, color: C.textMuted },
  });
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

function EmptyState({
  title,
  subtitle,
  onPost,
  offline,
}: {
  title: string;
  subtitle: string;
  onPost?: () => void;
  offline?: boolean;
}) {
  const C = useThemeColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 56, paddingHorizontal: 32, gap: 0 }}>
      {/* Bolt ring */}
      <View style={{
        width: 64, height: 64, borderRadius: 32,
        borderWidth: 1.5, borderColor: offline ? C.border : C.accent + '55',
        alignItems: 'center', justifyContent: 'center',
        marginBottom: 16,
      }}>
        <MaterialCommunityIcons
          name={offline ? 'wifi-off' : 'lightning-bolt'}
          size={28}
          color={offline ? C.textMuted : C.accentFg}
        />
      </View>
      <Text style={{ fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 8, textAlign: 'center' }}>
        {title}
      </Text>
      <Text style={{ fontSize: 13, color: C.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: onPost ? 24 : 0 }}>
        {subtitle}
      </Text>
      {onPost && (
        <TouchableOpacity
          onPress={onPost}
          activeOpacity={0.8}
          style={{
            backgroundColor: C.accent,
            paddingHorizontal: 22,
            paddingVertical: 11,
            borderRadius: 12,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.onAccent }}>+ New Thread</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

const CATEGORIES: { key: ForumCategory; label: string }[] = [
  { key: 'general',        label: 'General' },
  { key: 'charging_tips',  label: 'Charging Tips' },
  { key: 'range_anxiety',  label: 'Range' },
  { key: 'local_updates',  label: 'Local Updates' },
  { key: 'hardware',       label: 'Hardware' },
];

export function CommunityScreen() {
  const C = useThemeColors();
  const s  = React.useMemo(() => makeScreenStyles(C), [C]);
  const cm = React.useMemo(() => makeComposeStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const profile = useStore(s => s.profile);
  const vehicle = useStore(s => s.vehicle);
  const { isConnected } = useNetworkStatus();

  const [activeTab,  setActiveTab]  = useState<Tab>('All');
  const [threads,    setThreads]    = useState<ForumThread[]>([]);
  const [loadError,  setLoadError]  = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [postTitle,   setPostTitle]   = useState('');
  const [postBody,    setPostBody]    = useState('');
  const [postCat,     setPostCat]     = useState<ForumCategory>('general');
  const [posting,     setPosting]     = useState(false);
  const [media,       setMedia]       = useState<MediaItem[]>([]);

  function loadThreads() {
    setLoadError(false);
    getThreads().then(all => {
      const sorted = [...all].sort((a, b) => (b.upvotes + b.replyCount) - (a.upvotes + a.replyCount));
      setThreads(sorted);
    }).catch(() => setLoadError(true));
  }

  useEffect(() => { loadThreads(); }, []);

  async function requestPerm(type: 'camera' | 'mediaLibrary') {
    const fn = type === 'camera'
      ? ImagePicker.requestCameraPermissionsAsync
      : ImagePicker.requestMediaLibraryPermissionsAsync;
    const { status } = await fn();
    if (status !== 'granted') {
      Alert.alert('Permission needed', `Please allow ${type === 'camera' ? 'camera' : 'photo library'} access in Settings.`);
      return false;
    }
    return true;
  }

  async function pickImages() {
    if (!(await requestPerm('mediaLibrary'))) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.85,
      selectionLimit: 4,
    });
    if (!result.canceled) {
      const picked: MediaItem[] = result.assets.map((a: any) => ({ uri: a.uri, type: 'image' as const }));
      setMedia(prev => [...prev, ...picked].slice(0, 4));
    }
  }

  async function pickVideo() {
    if (!(await requestPerm('mediaLibrary'))) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsMultipleSelection: false,
      videoMaxDuration: 60,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setMedia(prev => [...prev, { uri: result.assets[0].uri, type: 'video' as const }].slice(0, 4));
    }
  }

  function closeCompose() {
    setComposeOpen(false);
    setPostTitle('');
    setPostBody('');
    setPostCat('general');
    setMedia([]);
  }

  async function handlePost() {
    if (!postTitle.trim() || !postBody.trim()) return;
    if (!profile?.id) return;
    setPosting(true);
    try {
      await createThread({
        title: postTitle.trim(),
        content: postBody.trim(),
        category: postCat,
        authorId: profile.id,
        authorName: profile.name ?? 'Anonymous',
        reputationTags: vehicle ? [`${vehicle.make} ${vehicle.model} Owner`] : [],
        vehicleTag: vehicle ? `${vehicle.make} ${vehicle.model}` : undefined,
      });
      closeCompose();
      loadThreads();
    } finally {
      setPosting(false);
    }
  }

  const topThread   = threads[0] ?? null;
  const allThreads  = threads;
  const discThreads = threads.filter(t => t.category !== 'local_updates');

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.topBar}>
        <Text style={s.header}>Community</Text>
      </View>

      {/* Compose Modal */}
      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeCompose}>
        <KeyboardAvoidingView style={cm.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={cm.header}>
            <TouchableOpacity onPress={closeCompose}>
              <Text style={cm.cancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={cm.title}>New Post</Text>
            <TouchableOpacity onPress={handlePost} disabled={posting || !postTitle.trim() || !postBody.trim()}>
              {posting
                ? <ActivityIndicator color={C.accentFg} />
                : <Text style={[cm.post, (!postTitle.trim() || !postBody.trim()) && { opacity: 0.4 }]}>Post</Text>
              }
            </TouchableOpacity>
          </View>
          <ScrollView style={cm.scroll} contentContainerStyle={cm.content} keyboardShouldPersistTaps="handled">
            <TextInput
              style={cm.titleInput}
              placeholder="What's on your mind? (title)"
              placeholderTextColor={C.textMuted}
              value={postTitle}
              onChangeText={setPostTitle}
              maxLength={120}
            />
            <TextInput
              style={cm.bodyInput}
              placeholder="Share your experience, tip, or question…"
              placeholderTextColor={C.textMuted}
              value={postBody}
              onChangeText={setPostBody}
              multiline
              textAlignVertical="top"
            />

            {/* Media thumbnails */}
            {media.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={cm.mediaRow}>
                {media.map((item, i) => (
                  <View key={i} style={cm.thumb}>
                    {item.type === 'image'
                      ? <Image source={{ uri: item.uri }} style={cm.thumbImg} />
                      : (
                        <View style={[cm.thumbImg, cm.videoThumb]}>
                          <MaterialCommunityIcons name="play-circle" size={24} color="#fff" />
                          <Text style={cm.vidTag}>VID</Text>
                        </View>
                      )
                    }
                    <TouchableOpacity style={cm.removeBtn} onPress={() => setMedia(prev => prev.filter((_, idx) => idx !== i))}>
                      <MaterialCommunityIcons name="close" size={10} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {/* Media toolbar */}
            <View style={cm.toolbar}>
              <TouchableOpacity style={cm.toolBtn} onPress={pickImages} disabled={media.length >= 4}>
                <MaterialCommunityIcons name="image" size={20} color={media.length >= 4 ? C.textMuted : C.accentFg} />
              </TouchableOpacity>
              <TouchableOpacity style={cm.toolBtn} onPress={pickVideo} disabled={media.length >= 4}>
                <MaterialCommunityIcons name="video" size={20} color={media.length >= 4 ? C.textMuted : C.accentFg} />
              </TouchableOpacity>
            </View>

            <Text style={cm.catLabel}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={cm.catRow}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat.key}
                  style={[cm.catChip, postCat === cat.key && cm.catChipActive]}
                  onPress={() => setPostCat(cat.key)}
                >
                  <Text style={[cm.catTxt, postCat === cat.key && cm.catTxtActive]}>{cat.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsScroll} contentContainerStyle={s.tabsContent}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab}
            style={[s.tab, activeTab === tab && s.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[s.tabTxt, activeTab === tab && s.tabTxtActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {loadError && threads.length === 0 && (
          <View style={s.offlineBox}>
            <MaterialCommunityIcons name={isConnected === false ? 'wifi-off' : 'alert-circle'} size={14} color={C.yellow} />
            <Text style={s.offlineTxt}>
              {isConnected === false
                ? 'No internet connection — discussions unavailable offline.'
                : 'Could not load discussions. Pull down to retry.'}
            </Text>
          </View>
        )}

        {activeTab === 'All' && (
          <>
            {allThreads.length === 0 && !loadError && (
              <EmptyState
                title="Start the conversation"
                subtitle="No threads yet. Be the first Malaysian EV owner to post."
                onPost={() => setComposeOpen(true)}
              />
            )}
            {topThread && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>Trending Discussion</Text>
                <ThreadCard t={topThread} />
              </View>
            )}
            {allThreads.length > 1 && (
              <View style={s.section}>
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>Recent Discussions</Text>
                  <TouchableOpacity onPress={() => setActiveTab('Discussion')}>
                    <Text style={s.seeAll}>See all</Text>
                  </TouchableOpacity>
                </View>
                {allThreads.slice(1, 4).map(t => <ThreadCard key={t.id} t={t} />)}
              </View>
            )}
          </>
        )}

        {activeTab === 'Discussion' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>{discThreads.length} Discussions</Text>
            {discThreads.length === 0 ? (
              <EmptyState
                title={loadError && isConnected === false ? 'You're offline' : 'No discussions yet'}
                subtitle={loadError && isConnected === false
                  ? 'Discussions are unavailable without a connection.'
                  : 'Be the first to post in this category.'}
                offline={loadError && isConnected === false}
                onPost={loadError && isConnected === false ? undefined : () => setComposeOpen(true)}
              />
            ) : (
              discThreads.map(t => <ThreadCard key={t.id} t={t} />)
            )}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Round FAB */}
      <TouchableOpacity
        style={[s.fab, { bottom: 16 + insets.bottom }]}
        onPress={() => setComposeOpen(true)}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="plus" size={28} color={C.onAccent} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function makeScreenStyles(C: ColorSet) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: C.bg },

    topBar:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
    header:     { fontSize: 26, fontWeight: '800', color: C.text },

    tabsScroll:   { flexShrink: 0, maxHeight: 48 },
    tabsContent:  { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
    tab:          { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
    tabActive:    { backgroundColor: C.accent, borderColor: C.accent },
    tabTxt:       { fontSize: 13, fontWeight: '600', color: C.textSub },
    tabTxtActive: { color: C.onAccent },

    scroll:  { flex: 1 },
    content: { padding: 16, paddingTop: 12 },

    section:     { marginBottom: 20 },
    sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    sectionTitle:{ fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 12 },
    seeAll:      { fontSize: 13, color: C.accentFg, fontWeight: '600' },

    offlineBox:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.yellow + '18', borderRadius: 10, borderWidth: 1, borderColor: C.yellow + '40', padding: 12, marginBottom: 8 },
    offlineTxt:  { flex: 1, fontSize: 13, color: C.yellow, lineHeight: 18 },

    fab: {
      position: 'absolute',
      right: 20,
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: C.accent,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 8,
    },
  });
}

function makeComposeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:       { flex: 1, backgroundColor: C.bg },
    header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: C.border },
    cancel:     { fontSize: 15, color: C.textSub },
    title:      { fontSize: 16, fontWeight: '700', color: C.text },
    post:       { fontSize: 15, fontWeight: '700', color: C.accentFg },
    scroll:     { flex: 1 },
    content:    { padding: 16 },
    titleInput: { fontSize: 17, fontWeight: '600', color: C.text, borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 12, marginBottom: 12 },
    bodyInput:  { fontSize: 14, color: C.text, minHeight: 120, lineHeight: 22, marginBottom: 12 },

    mediaRow:   { gap: 8, paddingBottom: 12 },
    thumb:      { width: 80, height: 80, borderRadius: 10, overflow: 'hidden' },
    thumbImg:   { width: 80, height: 80, borderRadius: 10 },
    videoThumb: { backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', gap: 4 },
    vidTag:     { fontSize: 9, fontWeight: '800', color: '#fff', letterSpacing: 1 },
    removeBtn:  { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },

    toolbar:    { flexDirection: 'row', gap: 4, marginBottom: 20, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 },
    toolBtn:    { width: 38, height: 38, borderRadius: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },

    catLabel:   { fontSize: 12, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
    catRow:     { gap: 8, paddingBottom: 8 },
    catChip:    { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
    catChipActive:{ backgroundColor: C.accent, borderColor: C.accent },
    catTxt:     { fontSize: 13, fontWeight: '600', color: C.textSub },
    catTxtActive: { color: C.onAccent },
  });
}
