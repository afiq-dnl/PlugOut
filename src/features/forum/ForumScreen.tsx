// Community: posts from other drivers, and EV news from Malaysian publishers.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActivityIndicator, Alert, BackHandler, FlatList, Image, KeyboardAvoidingView, Modal, Platform, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from '../../components/ui';
import {
  Btn, Chip, CircleBtn, H1, H3, Icon, List, Page, Row, Segments, Sub, TextLink, TopBar, Field, cardBg, type IconName,
} from '../../components/ui/kit';
import { T, FontFamily } from '../../theme/typography';
import { useStore } from '../../core/store';
import { getEvNews, NewsItem } from '../../core/services/newsService';
import { ForumThread, ForumReply, ForumCategory } from '../../core/types';
import {
  getThreads, getThread, createThread, toggleUpvoteThread,
  getReplies, createReply, toggleUpvoteReply, verifyStatusReport,
  computeReputationTags, onUnblock, postProblem, type PostTarget,
} from '../../core/services/forumService';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { DARK } from '../../theme/themes';
import { PostActions } from './PostActions';

const TOPICS: { key: ForumCategory; label: string }[] = [
  { key: 'charging_tips', label: 'Charging tips' },
  { key: 'local_updates', label: 'Charger updates' },
  { key: 'range_anxiety', label: 'Range' },
  { key: 'hardware',      label: 'Repairs' },
  { key: 'general',       label: 'Anything else' },
];

type Status = NonNullable<ForumReply['statusValue']>;
const STATUS: { key: Status; label: string; icon: IconName }[] = [
  { key: 'operational', label: 'Working',        icon: 'check-circle' },
  { key: 'degraded',    label: 'Partly working', icon: 'alert' },
  { key: 'offline',     label: 'Not working',    icon: 'close-circle' },
];

interface Me { userId: string; authorName: string; reputationTags: string[]; vehicleTag?: string }

function timeAgo(when: number | string): string {
  const ms = typeof when === 'number' ? when : new Date(when).getTime();
  if (!ms || isNaN(ms)) return 'Recently';
  const m = Math.floor((Date.now() - ms) / 60_000);
  if (m < 1)  return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(ms).toLocaleDateString('en-MY', { day: 'numeric', month: 'long' });
}

function Avatar({ name, size = 42 }: { name: string; size?: number }) {
  const C = useThemeColors();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[T.titleSm, { color: C.text }]}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

function Helpful({ count, on, onPress }: { count: number; on: boolean; onPress: () => void }) {
  const C = useThemeColors();
  return (
    <TouchableOpacity onPress={onPress} hitSlop={10} activeOpacity={0.7} style={s.meta} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Helpful, ${count}`}>
      <Icon name={on ? 'thumb-up' : 'thumb-up-outline'} size={20} color={on ? C.accentFg : C.textSub} />
      <Text style={[T.label, { color: on ? C.accentFg : C.textSub }]}>{count}</Text>
    </TouchableOpacity>
  );
}

function Problem({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <View style={{ paddingTop: 44, gap: 8 }}>
      <Text style={[T.titleLg, { color: useThemeColors().text }]}>{title}</Text>
      <Sub lead>{body}</Sub>
      {action ? <View style={{ marginTop: 12 }}>{action}</View> : null}
    </View>
  );
}

/** What this person just reported or blocked: taken off the list at once, before the next load. */
type Hidden = { posts: string[]; people: string[] };

/** Name and car, then the time. A long car name is cut short, never the time. */
function Byline({ who, when }: { who: (string | undefined)[]; when: number | string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Sub lines={1} style={{ flexShrink: 1 }}>{who.filter(Boolean).join(', ')}</Sub>
      <Sub lines={1} style={{ flexShrink: 0 }}>{timeAgo(when)}</Sub>
    </View>
  );
}

// ── Posts ────────────────────────────────────────────────────────────────────

const PostRow = React.memo(function PostRow({ thread, voted, onOpen, onUpvote }: {
  thread: ForumThread; voted: boolean; onOpen: (id: string) => void; onUpvote: (id: string) => void;
}) {
  const C = useThemeColors();
  return (
    <TouchableOpacity onPress={() => onOpen(thread.id)} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, paddingVertical: 16 }}>
      <Avatar name={thread.authorName} />
      <View style={{ flex: 1 }}>
        <Byline who={[thread.authorName, thread.vehicleTag]} when={thread.createdAt} />
        <Text numberOfLines={3} style={[T.titleSm, { color: C.text, marginTop: 2 }]}>{thread.isPinned ? 'Pinned: ' : ''}{thread.title}</Text>
        {thread.content ? <Sub lines={2} style={{ marginTop: 2 }}>{thread.content}</Sub> : null}
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 10 }}>
          <Helpful count={thread.upvotes} on={voted} onPress={() => onUpvote(thread.id)} />
          <View style={s.meta} accessible accessibilityLabel={`${thread.replyCount} replies`}>
            <Icon name="message-outline" size={20} color={C.textSub} />
            <Text style={[T.label, { color: C.textSub }]}>{thread.replyCount}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

function Posts({ me, header, onOpen, hidden }: { me: Me; header: React.ReactElement; onOpen: (id: string) => void; hidden: Hidden }) {
  const C = useThemeColors();
  const { userId, authorName, reputationTags, vehicleTag } = me;
  const [threads,        setThreads]        = useState<ForumThread[]>([]);
  const [activeCategory, setActiveCategory] = useState<ForumCategory | 'all'>('all');
  const [loading,        setLoading]        = useState(true);
  const [loadError,      setLoadError]      = useState(false);
  const [refreshing,     setRefreshing]     = useState(false);
  const [showCompose,    setShowCompose]    = useState(false);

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
  useEffect(() => onUnblock(load), [load]);

  async function handleUpvote(threadId: string) {
    try {
      const updated = await toggleUpvoteThread(threadId, userId);
      if (updated) setThreads((prev) => prev.map((t) => t.id === threadId ? updated : t));
    } catch {
      // silent — low-stakes interaction
    }
  }

  async function handleNewThread(title: string, content: string, category: ForumCategory) {
    try {
      await createThread({ title, content, category, authorId: userId, authorName, reputationTags, vehicleTag });
    } catch (e) {
      const why = postProblem(e, 'post');
      Alert.alert(why.title, why.body);
      return;
    }
    setShowCompose(false);
    load();
  }

  const shown = threads.filter(t => !hidden.posts.includes(t.id) && !hidden.people.includes(t.authorId));
  const ordered = [...shown.filter(t => t.isPinned), ...shown.filter(t => !t.isPinned)];

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={loading || loadError ? [] : ordered}
        keyExtractor={t => t.id}
        renderItem={({ item, index }) => (
          <View style={index > 0 && { borderTopWidth: 1, borderTopColor: C.border }}>
            <PostRow thread={item} voted={item.upvotedBy.includes(userId)} onOpen={onOpen} onUpvote={handleUpvote} />
          </View>
        )}
        ListHeaderComponent={<>
          {header}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {[{ key: 'all' as const, label: 'Everything' }, ...TOPICS].map(c => <Chip key={c.key} label={c.label} on={c.key === activeCategory} onPress={() => setActiveCategory(c.key)} />)}
          </ScrollView>
        </>}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={C.accentFg} style={{ marginTop: 60 }} accessibilityLabel="Loading" />
          : loadError ? <Problem title="Couldn't load the posts" body="Check your connection and try again." action={<Btn kind="quiet" label="Try again" onPress={load} />} />
          : <Problem title={activeCategory === 'all' ? 'No posts yet' : 'Nothing here yet'} body="Know a charger that keeps tripping, or a good place to eat while you wait? Tell other drivers." action={<Btn label="Write a post" icon="pencil" onPress={() => setShowCompose(true)} />} />
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={C.accentFg} />}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      />
      {shown.length > 0 && !loading && (
        <CircleBtn icon="plus" label="Write a post" size={60} bg={C.accent} color={C.onAccent} style={s.fab} onPress={() => setShowCompose(true)} />
      )}
      <Modal visible={showCompose} animationType="slide" onRequestClose={() => setShowCompose(false)}>
        <Compose onClose={() => setShowCompose(false)} onSubmit={handleNewThread} />
      </Modal>
    </View>
  );
}

function Compose({ onClose, onSubmit }: { onClose: () => void; onSubmit: (title: string, content: string, category: ForumCategory) => Promise<void> }) {
  const C = useThemeColors();
  const [title,    setTitle]    = useState('');
  const [content,  setContent]  = useState('');
  const [category, setCategory] = useState<ForumCategory>('general');
  const [posting,  setPosting]  = useState(false);
  const ready = title.trim().length > 0 && content.trim().length > 0;

  function close() {
    if (posting) return;
    if (!title.trim() && !content.trim()) { onClose(); return; }
    Alert.alert('Discard this post?', undefined, [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  }

  async function post() {
    setPosting(true);
    try { await onSubmit(title.trim(), content.trim(), category); } finally { setPosting(false); }
  }

  return (
    <Page footer={<Btn label="Post" loading={posting} disabled={!ready} onPress={post} />}>
      <TopBar onBack={close} close />
      <H1 style={{ marginBottom: 18 }}>Tell other drivers</H1>
      <Field label="Title" value={title} onChange={setTitle} placeholder="Bay 2 keeps tripping" maxLength={120} autoFocus />
      <TextInput
        value={content} onChangeText={setContent} multiline placeholder="What happened, and where?" placeholderTextColor={C.textMuted} accessibilityLabel="Your post"
        selectionColor={C.accentFg} keyboardAppearance={C === DARK ? 'dark' : 'light'}
        style={[s.body, { backgroundColor: cardBg(C), color: C.text }]}
      />
      <H3 style={{ marginTop: 20, marginBottom: 10 }}>Topic</H3>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TOPICS.map(c => <Chip key={c.key} label={c.label} on={category === c.key} onPress={() => setCategory(c.key)} />)}
      </View>
      <Sub style={{ marginTop: 18 }}>Everyone using PlugOut can see your post, your name and your car model. Abuse, spam and adult content are removed.</Sub>
    </Page>
  );
}

// ── One post and its replies ─────────────────────────────────────────────────

function Reply({ reply, userId, onUpvote, onVerify, onMore }: { reply: ForumReply; userId: string; onUpvote: () => void; onVerify: () => void; onMore: () => void }) {
  const C = useThemeColors();
  const status = reply.isStatusReport ? STATUS.find(x => x.key === reply.statusValue) : undefined;
  const confirmed = reply.verifiedBy.includes(userId);
  const tone = status?.key === 'operational' ? C.accentFg : status?.key === 'degraded' ? C.yellow : C.red;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 14 }}>
      <Avatar name={reply.authorName} size={36} />
      <View style={{ flex: 1 }}>
        <Byline who={[reply.authorName, reply.vehicleTag]} when={reply.createdAt} />
        {status && (
          <View style={[s.meta, { marginTop: 4 }]}>
            <Icon name={status.icon} size={20} color={tone} />
            <H3>{status.label}</H3>
            {reply.verifiedBy.length > 0 && <Sub>{reply.verifiedBy.length} agree</Sub>}
          </View>
        )}
        <Text style={[T.bodyLg, { color: C.text, marginTop: 2 }]}>{reply.content}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 8 }}>
          <Helpful count={reply.upvotes} on={reply.upvotedBy.includes(userId)} onPress={onUpvote} />
          {status && reply.authorId !== userId && (confirmed ? <Sub>You agreed</Sub> : <TextLink label="Same for me" onPress={onVerify} />)}
          <View style={{ flex: 1 }} />
          {reply.authorId !== userId && (
            <TouchableOpacity onPress={onMore} hitSlop={12} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Report or block ${reply.authorName}`}>
              <Icon name="dots-horizontal" size={22} color={C.textSub} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

function Thread({ threadId, me, onBack, onReported, onBlocked }: {
  threadId: string; me: Me; onBack: () => void; onReported: (postId: string) => void; onBlocked: (authorId: string) => void;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const { userId, authorName, reputationTags, vehicleTag } = me;
  const [thread,    setThread]    = useState<ForumThread | null>(null);
  const [replies,   setReplies]   = useState<ForumReply[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [text,      setText]      = useState('');
  const [status,    setStatus]    = useState<Status | null>(null);
  const [sending,   setSending]   = useState(false);
  const [actionsFor, setActionsFor] = useState<PostTarget | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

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
      return true;
    } catch (e) {
      const why = postProblem(e, 'reply');
      Alert.alert(why.title, why.body);
      return false;
    }
  }

  const canSend = text.trim().length > 0 && !sending;
  async function send() {
    if (!canSend) return;
    setSending(true);
    const ok = await handleSubmitReply(text.trim(), !!status, status ?? undefined);
    setSending(false);
    if (ok) { setText(''); setStatus(null); }
  }

  function handleReported(post: PostTarget) {
    if (post.kind === 'thread') { onReported(post.id); onBack(); }
    else setReplies(prev => prev.filter(r => r.id !== post.id));
  }

  function handleBlocked(authorId: string) {
    onBlocked(authorId);
    if (thread?.authorId === authorId) onBack();
    else setReplies(prev => prev.filter(r => r.authorId !== authorId));
  }

  const aboutCharger = !!thread && (!!thread.chargerId || thread.category === 'local_updates');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0} style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <TopBar onBack={onBack} right={thread && !loading && !loadError && thread.authorId !== userId
          ? <CircleBtn icon="dots-horizontal" label={`Report or block ${thread.authorName}`} onPress={() => setActionsFor({ kind: 'thread', id: thread.id, authorId: thread.authorId, authorName: thread.authorName })} />
          : undefined} />
        {loading ? <ActivityIndicator color={C.accentFg} style={{ marginTop: 60 }} accessibilityLabel="Loading" />
          : loadError ? <Problem title="Couldn't load this post" body="Check your connection and try again." action={<Btn kind="quiet" label="Try again" onPress={load} />} />
          : !thread ? <Problem title="This post is gone" body="It may have been removed." />
          : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={thread.authorName} />
                <View style={{ flex: 1 }}><H3 lines={1}>{thread.authorName}</H3><Sub lines={1}>{[thread.vehicleTag, timeAgo(thread.createdAt)].filter(Boolean).join(', ')}</Sub></View>
              </View>
              <Text accessibilityRole="header" style={[T.displaySm, { color: C.text, marginTop: 14 }]}>{thread.title}</Text>
              <Text style={[T.bodyLg, { color: C.text, marginTop: 8 }]}>{thread.content}</Text>
              {thread.chargerName ? <View style={[s.meta, { marginTop: 12 }]}><Icon name="ev-station" size={20} color={C.textSub} /><Sub>{thread.chargerName}</Sub></View> : null}
              <View style={{ marginTop: 16 }}><Helpful count={thread.upvotes} on={thread.upvotedBy.includes(userId)} onPress={handleUpvoteThread} /></View>
              <H3 style={{ marginTop: 26 }}>{replies.length === 0 ? 'No replies yet' : `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}</H3>
              <List>{replies.map(r => <Reply key={r.id} reply={r} userId={userId} onUpvote={() => handleUpvoteReply(r.id)} onVerify={() => handleVerify(r.id)}
                onMore={() => setActionsFor({ kind: 'reply', id: r.id, authorId: r.authorId, authorName: r.authorName })} />)}</List>
            </>
          )}
      </ScrollView>
      {thread && !loading && !loadError && (
        <View style={{ borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: 20, paddingVertical: 12, gap: 10 }}>
          {aboutCharger && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {STATUS.map(x => <Chip key={x.key} label={x.label} icon={x.icon} on={status === x.key} onPress={() => setStatus(v => (v === x.key ? null : x.key))} />)}
            </ScrollView>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <TextInput value={text} onChangeText={setText} multiline placeholder={status ? 'Add a detail' : 'Write a reply'} placeholderTextColor={C.textMuted} accessibilityLabel="Your reply"
              selectionColor={C.accentFg} keyboardAppearance={C === DARK ? 'dark' : 'light'} style={[s.reply, { backgroundColor: cardBg(C), color: C.text }]} />
            <CircleBtn icon={sending ? 'timer-sand' : 'send'} label="Send" size={50} bg={canSend ? C.accent : undefined} color={canSend ? C.onAccent : C.textMuted} disabled={!canSend} onPress={send} />
          </View>
        </View>
      )}
      <PostActions target={actionsFor} onClose={() => setActionsFor(null)} onReported={handleReported} onBlocked={handleBlocked} />
    </KeyboardAvoidingView>
  );
}

// ── News ─────────────────────────────────────────────────────────────────────

function NewsImage({ uri, style }: { uri: string | null; style: { width?: number; height: number; borderRadius: number } }) {
  const C = useThemeColors();
  const [failed, setFailed] = useState(false);
  return (
    <View style={[style, { backgroundColor: cardBg(C), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      {uri && !failed
        ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} />
        : <Icon name="newspaper-variant-outline" size={28} color={C.textMuted} />}
    </View>
  );
}

// Shows the page as soon as there is something to read; news sites keep loading adverts long after that.
function Article({ url }: { url: string }) {
  const C = useThemeColors();
  const [ready, setReady] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <WebView source={{ uri: url }} originWhitelist={['http://*', 'https://*', 'about:*']} style={{ flex: 1, backgroundColor: C.bg }}
        onLoadProgress={e => { if (e.nativeEvent.progress >= 0.5) setReady(true); }} onLoadEnd={() => setReady(true)}
        renderError={() => <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingHorizontal: 20 }]}><Problem title="Couldn't open this story" body="Check your connection and try again." /></View>} />
      {!ready && <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }]}><ActivityIndicator color={C.accentFg} accessibilityLabel="Loading" /></View>}
    </View>
  );
}

function News({ header }: { header: React.ReactElement }) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const [news, setNews]             = useState<NewsItem[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed]         = useState(false);
  const [article, setArticle]       = useState<NewsItem | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  const fetchNews = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const items = await getEvNews(isRefresh);
      if (mountedRef.current) { setNews(items); setFailed(false); }
    } catch {
      if (mountedRef.current) setFailed(true);
    } finally {
      if (mountedRef.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useEffect(() => { fetchNews(); }, [fetchNews]);

  const [lead, ...rest] = news;
  const byline = (n: NewsItem) => [n.source.name, timeAgo(n.publishedAt)].filter(Boolean).join(', ');

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 28 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchNews(true)} tintColor={C.accentFg} />}>
        {header}
        {loading ? (
          <View style={{ marginTop: 16, gap: 12 }}><Skeleton width="100%" height={196} radius={20} /><Skeleton width="85%" height={20} /><Skeleton width="50%" height={16} /></View>
        ) : !lead ? (
          <Problem title={failed ? "Couldn't load the news" : 'No EV news right now'} body={failed ? 'Check your connection and try again.' : 'Check again later.'} action={<Btn kind="quiet" label="Try again" onPress={() => fetchNews(true)} />} />
        ) : (
          <>
            <TouchableOpacity onPress={() => setArticle(lead)} activeOpacity={0.8} accessibilityRole="button" style={{ marginTop: 16, marginBottom: 8 }}>
              <NewsImage uri={lead.image} style={{ height: 196, borderRadius: 20 }} />
              <Text numberOfLines={3} style={[T.displaySm, { fontSize: 22, lineHeight: 28, color: C.text, marginTop: 12 }]}>{lead.title}</Text>
              <Sub style={{ marginTop: 4 }}>{byline(lead)}</Sub>
            </TouchableOpacity>
            <List>
              {rest.map(n => <Row key={n.url} left={<NewsImage uri={n.image} style={{ width: 84, height: 84, borderRadius: 14 }} />} title={n.title} titleLines={3} sub={byline(n)} onPress={() => setArticle(n)} />)}
            </List>
          </>
        )}
      </ScrollView>
      <Modal visible={!!article} animationType="slide" onRequestClose={() => setArticle(null)}>
        <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
            <CircleBtn icon="close" label="Close" onPress={() => setArticle(null)} />
            <H3 lines={1} style={{ flex: 1 }}>{article?.source.name || 'Article'}</H3>
          </View>
          {article && <Article url={article.url} />}
        </View>
      </Modal>
    </>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────

export function ForumScreen() {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const profile  = useStore(st => st.profile);
  const vehicle  = useStore(st => st.vehicle);
  const sessions = useStore(st => st.chargingSessions);
  const [tab, setTab]       = useState<'posts' | 'news'>('posts');
  const [openId, setOpenId] = useState<string | null>(null);
  const closeThread = useCallback(() => setOpenId(null), []);
  const [hidden, setHidden] = useState<Hidden>({ posts: [], people: [] });
  useEffect(() => onUnblock(() => setHidden(h => ({ ...h, people: [] }))), []);

  const me: Me = {
    userId:         profile?.id ?? '',
    authorName:     profile?.name ?? 'Anonymous',
    reputationTags: computeReputationTags(vehicle, sessions),
    vehicleTag:     vehicle ? `${vehicle.make} ${vehicle.model}` : undefined,
  };

  const header = (
    <View style={{ paddingTop: insets.top + 10, gap: 16 }}>
      <H1>Community</H1>
      <Segments items={[{ key: 'posts', label: 'Posts' }, { key: 'news', label: 'News' }]} value={tab} onChange={setTab} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {tab === 'posts' ? <Posts me={me} header={header} onOpen={setOpenId} hidden={hidden} /> : <News header={header} />}
      {openId && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal><Thread threadId={openId} me={me} onBack={closeThread}
        onReported={id => setHidden(h => ({ ...h, posts: [...h.posts, id] }))} onBlocked={id => setHidden(h => ({ ...h, people: [...h.people, id] }))} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  meta:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fab:   { position: 'absolute', right: 18, bottom: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 8 },
  body:  { minHeight: 150, borderRadius: 16, padding: 16, marginTop: 10, textAlignVertical: 'top', fontFamily: FontFamily.interRegular, fontSize: 17 },
  reply: { flex: 1, minHeight: 50, maxHeight: 120, borderRadius: 16, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontFamily: FontFamily.interRegular, fontSize: 17 },
});
