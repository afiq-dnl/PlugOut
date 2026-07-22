import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Modal, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { getThreads, createThread } from '../../core/services/forumService';
import { ForumThread, ForumCategory } from '../../core/types';
import { C } from '../../theme/colors';

// ─── Static placeholder data ──────────────────────────────────────────────────

const STATIC_REVIEWS = [
  { id: 'r1', charger: 'MesaRaya ENEGEM PJ', rating: 4.5, comment: 'Fast 50kW charger, usually available. Parking can be tight on weekdays.', author: 'Faiz R.', vehicle: 'BYD Atto 3', date: '2 days ago' },
  { id: 'r2', charger: 'IONIQ Charging KLCC', rating: 5,   comment: 'Super clean and well-maintained. Air-conditioned waiting lounge is a bonus.', author: 'Nadia T.', vehicle: 'Tesla Model 3', date: '5 days ago' },
  { id: 'r3', charger: 'TNB Recharger Cheras', rating: 3.5, comment: 'One of the two units was down when I visited. Support was responsive though.', author: 'Amir K.', vehicle: 'Volvo XC40 Recharge', date: '1 week ago' },
];

const STATIC_CLUBS = [
  { id: 'c1', name: 'Malaysia EV Owners',   members: 4210, icon: '⚡' },
  { id: 'c2', name: 'Tesla Malaysia Community', members: 1830, icon: '🚘' },
  { id: 'c3', name: 'BYD Club MY',           members: 920,  icon: '🔋' },
  { id: 'c4', name: 'Proton Saga EV Owners', members: 670,  icon: '🇲🇾' },
  { id: 'c5', name: 'KL EV Carpool',         members: 340,  icon: '🚗' },
];

const STATIC_EVENTS = [
  { id: 'e1', title: 'EV Road Trip: KL → Penang',     date: 'Aug 3, 2026',  location: 'Starts KLCC',       spots: 12 },
  { id: 'e2', title: 'Free Charging Weekend – PJCity', date: 'Jul 26, 2026', location: 'PJ City Mall',      spots: 0  },
  { id: 'e3', title: 'EV Maintenance Talk (Zoom)',     date: 'Jul 28, 2026', location: 'Online',            spots: 48 },
  { id: 'e4', title: 'Charging Network Forum',         date: 'Aug 10, 2026', location: 'MACC, Putrajaya',  spots: 30 },
];

// ─── Tab types ────────────────────────────────────────────────────────────────

type Tab = 'All' | 'Discussion' | 'Reviews' | 'Clubs' | 'Events';
const TABS: Tab[] = ['All', 'Discussion', 'Reviews', 'Clubs', 'Events'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function Stars({ n }: { n: number }) {
  const full = Math.floor(n);
  const half = n - full >= 0.5;
  return (
    <View style={{ flexDirection: 'row' }}>
      {Array.from({ length: 5 }, (_, i) => {
        const filled = i < full || (i === full && half);
        return (
          <Text key={i} style={{ fontSize: 14, color: filled ? C.yellow : C.border, lineHeight: 16 }}>
            {filled ? '★' : '☆'}
          </Text>
        );
      })}
    </View>
  );
}

// ─── Section components ───────────────────────────────────────────────────────

function ThreadCard({ t }: { t: ForumThread }) {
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
          <Feather name="arrow-up" size={12} color={C.green} />
          <Text style={tc.statTxt}>{t.upvotes}</Text>
        </View>
        <View style={tc.stat}>
          <Feather name="message-circle" size={12} color={C.textMuted} />
          <Text style={tc.statTxt}>{t.replyCount}</Text>
        </View>
      </View>
    </View>
  );
}

const tc = StyleSheet.create({
  card:       { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 },
  top:        { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar:     { width: 34, height: 34, borderRadius: 17, backgroundColor: C.green + '22', alignItems: 'center', justifyContent: 'center' },
  avatarTxt:  { fontSize: 14, fontWeight: '700', color: C.green },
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

// ─── Main screen ──────────────────────────────────────────────────────────────

const CATEGORIES: { key: ForumCategory; label: string }[] = [
  { key: 'general',        label: 'General' },
  { key: 'charging_tips',  label: 'Charging Tips' },
  { key: 'range_anxiety',  label: 'Range' },
  { key: 'local_updates',  label: 'Local Updates' },
  { key: 'hardware',       label: 'Hardware' },
];

export function CommunityScreen() {
  const profile = useStore(s => s.profile);
  const vehicle = useStore(s => s.vehicle);

  const [activeTab, setActiveTab] = useState<Tab>('All');
  const [threads, setThreads] = useState<ForumThread[]>([]);

  const [composeOpen, setComposeOpen] = useState(false);
  const [postTitle,   setPostTitle]   = useState('');
  const [postBody,    setPostBody]    = useState('');
  const [postCat,     setPostCat]     = useState<ForumCategory>('general');
  const [posting,     setPosting]     = useState(false);

  function loadThreads() {
    getThreads().then(all => {
      const sorted = [...all].sort((a, b) => (b.upvotes + b.replyCount) - (a.upvotes + a.replyCount));
      setThreads(sorted);
    }).catch(() => {});
  }

  useEffect(() => { loadThreads(); }, []);

  async function handlePost() {
    if (!postTitle.trim() || !postBody.trim()) return;
    if (!profile) return;
    setPosting(true);
    try {
      await createThread({
        title: postTitle.trim(),
        content: postBody.trim(),
        category: postCat,
        authorId: profile.id ?? 'anon',
        authorName: profile.name ?? 'Anonymous',
        reputationTags: vehicle ? [`${vehicle.make} ${vehicle.model} Owner`] : [],
        vehicleTag: vehicle ? `${vehicle.make} ${vehicle.model}` : undefined,
      });
      setPostTitle('');
      setPostBody('');
      setPostCat('general');
      setComposeOpen(false);
      loadThreads();
    } finally {
      setPosting(false);
    }
  }

  const topThread   = threads[0] ?? null;
  const allThreads  = threads;
  const discThreads = threads;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.topBar}>
        <Text style={s.header}>Community</Text>
        <TouchableOpacity style={s.composeBtn} onPress={() => setComposeOpen(true)}>
          <Feather name="edit-2" size={16} color={C.green} />
        </TouchableOpacity>
      </View>

      {/* Compose Modal */}
      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setComposeOpen(false)}>
        <KeyboardAvoidingView style={cm.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={cm.header}>
            <TouchableOpacity onPress={() => setComposeOpen(false)}>
              <Text style={cm.cancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={cm.title}>New Post</Text>
            <TouchableOpacity onPress={handlePost} disabled={posting || !postTitle.trim() || !postBody.trim()}>
              {posting
                ? <ActivityIndicator color={C.green} />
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

        {/* ALL tab */}
        {activeTab === 'All' && (
          <>
            {/* Trending discussion */}
            {topThread && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>Trending Discussion</Text>
                <ThreadCard t={topThread} />
              </View>
            )}

            {/* Top Reviews */}
            <View style={s.section}>
              <View style={s.sectionRow}>
                <Text style={s.sectionTitle}>Top Charger Reviews</Text>
                <TouchableOpacity onPress={() => setActiveTab('Reviews')}>
                  <Text style={s.seeAll}>See all</Text>
                </TouchableOpacity>
              </View>
              {STATIC_REVIEWS.slice(0, 2).map(r => (
                <View key={r.id} style={s.reviewCard}>
                  <View style={s.reviewTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.reviewCharger}>{r.charger}</Text>
                      <Stars n={r.rating} />
                    </View>
                    <Text style={s.reviewDate}>{r.date}</Text>
                  </View>
                  <Text style={s.reviewComment} numberOfLines={2}>{r.comment}</Text>
                  <Text style={s.reviewAuthor}>{r.author} · {r.vehicle}</Text>
                </View>
              ))}
            </View>

            {/* EV Clubs */}
            <View style={s.section}>
              <View style={s.sectionRow}>
                <Text style={s.sectionTitle}>EV Clubs</Text>
                <TouchableOpacity onPress={() => setActiveTab('Clubs')}>
                  <Text style={s.seeAll}>See all</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.clubsRow}>
                {STATIC_CLUBS.map(c => (
                  <TouchableOpacity key={c.id} style={s.clubCard}>
                    <Text style={s.clubIcon}>{c.icon}</Text>
                    <Text style={s.clubName} numberOfLines={2}>{c.name}</Text>
                    <Text style={s.clubMembers}>{c.members.toLocaleString()} members</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Upcoming Events */}
            <View style={s.section}>
              <View style={s.sectionRow}>
                <Text style={s.sectionTitle}>Upcoming Events</Text>
                <TouchableOpacity onPress={() => setActiveTab('Events')}>
                  <Text style={s.seeAll}>See all</Text>
                </TouchableOpacity>
              </View>
              {STATIC_EVENTS.slice(0, 2).map(e => <EventCard key={e.id} e={e} />)}
            </View>
          </>
        )}

        {/* DISCUSSION tab */}
        {activeTab === 'Discussion' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>{discThreads.length} Discussions</Text>
            {discThreads.length === 0 ? (
              <EmptyState icon="message-circle" msg="No discussions yet. Start one!" />
            ) : (
              discThreads.map(t => <ThreadCard key={t.id} t={t} />)
            )}
          </View>
        )}

        {/* REVIEWS tab */}
        {activeTab === 'Reviews' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Charger Reviews</Text>
            {STATIC_REVIEWS.map(r => (
              <View key={r.id} style={s.reviewCard}>
                <View style={s.reviewTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.reviewCharger}>{r.charger}</Text>
                    <Stars n={r.rating} />
                  </View>
                  <Text style={s.reviewDate}>{r.date}</Text>
                </View>
                <Text style={s.reviewComment}>{r.comment}</Text>
                <Text style={s.reviewAuthor}>{r.author} · {r.vehicle}</Text>
              </View>
            ))}
          </View>
        )}

        {/* CLUBS tab */}
        {activeTab === 'Clubs' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>EV Clubs in Malaysia</Text>
            {STATIC_CLUBS.map(c => (
              <TouchableOpacity key={c.id} style={s.clubRow}>
                <View style={s.clubRowIcon}><Text style={{ fontSize: 24 }}>{c.icon}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.clubName}>{c.name}</Text>
                  <Text style={s.clubMembers}>{c.members.toLocaleString()} members</Text>
                </View>
                <Feather name="chevron-right" size={16} color={C.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* EVENTS tab */}
        {activeTab === 'Events' && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Upcoming Events</Text>
            {STATIC_EVENTS.map(e => <EventCard key={e.id} e={e} />)}
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function EventCard({ e }: { e: typeof STATIC_EVENTS[0] }) {
  return (
    <View style={ev.card}>
      <View style={ev.dateBox}>
        <Text style={ev.dateTxt}>{e.date.split(',')[0].split(' ')[1]}</Text>
        <Text style={ev.monthTxt}>{e.date.split(' ')[0]}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={ev.title} numberOfLines={2}>{e.title}</Text>
        <View style={ev.locRow}>
          <Feather name="map-pin" size={11} color={C.textMuted} />
          <Text style={ev.loc}>{e.location}</Text>
        </View>
      </View>
      {e.spots === 0 ? (
        <View style={ev.fullPill}><Text style={ev.fullTxt}>Full</Text></View>
      ) : (
        <View style={ev.spotsPill}><Text style={ev.spotsTxt}>{e.spots} spots</Text></View>
      )}
    </View>
  );
}

const ev = StyleSheet.create({
  card:     { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 },
  dateBox:  { width: 44, height: 44, borderRadius: 10, backgroundColor: C.green + '22', alignItems: 'center', justifyContent: 'center' },
  dateTxt:  { fontSize: 17, fontWeight: '800', color: C.green, lineHeight: 20 },
  monthTxt: { fontSize: 9, fontWeight: '600', color: C.green, textTransform: 'uppercase' },
  title:    { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 3 },
  locRow:   { flexDirection: 'row', alignItems: 'center', gap: 4 },
  loc:      { fontSize: 11, color: C.textMuted },
  fullPill: { backgroundColor: C.red + '22', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  fullTxt:  { fontSize: 11, fontWeight: '700', color: C.red },
  spotsPill:{ backgroundColor: C.green + '22', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  spotsTxt: { fontSize: 11, fontWeight: '700', color: C.green },
});

function EmptyState({ icon, msg }: { icon: 'message-circle'; msg: string }) {
  return (
    <View style={em.wrap}>
      <Feather name={icon} size={36} color={C.textMuted} />
      <Text style={em.txt}>{msg}</Text>
    </View>
  );
}

const em = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  txt:  { fontSize: 14, color: C.textMuted },
});

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },

  topBar:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  header:     { fontSize: 26, fontWeight: '800', color: C.text },
  composeBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.greenDim, alignItems: 'center', justifyContent: 'center' },

  tabsScroll:   { flexShrink: 0, maxHeight: 48 },
  tabsContent:  { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  tab:          { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  tabActive:    { backgroundColor: C.green, borderColor: C.green },
  tabTxt:       { fontSize: 13, fontWeight: '600', color: C.textSub },
  tabTxtActive: { color: '#fff' },

  scroll:  { flex: 1 },
  content: { padding: 16, paddingTop: 12 },

  section:     { marginBottom: 20 },
  sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle:{ fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 12 },
  seeAll:      { fontSize: 13, color: C.green, fontWeight: '600' },

  reviewCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 },
  reviewTop:     { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  reviewCharger: { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 4 },
  reviewComment: { fontSize: 13, color: C.textSub, lineHeight: 18, marginBottom: 6 },
  reviewAuthor:  { fontSize: 11, color: C.textMuted },
  reviewDate:    { fontSize: 11, color: C.textMuted },

  clubsRow: { gap: 10, paddingBottom: 4 },
  clubCard: { width: 110, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, alignItems: 'center', gap: 6 },
  clubIcon: { fontSize: 28 },
  clubName: { fontSize: 12, fontWeight: '700', color: C.text, textAlign: 'center' },
  clubMembers:{ fontSize: 11, color: C.textMuted },

  clubRow:    { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 10 },
  clubRowIcon:{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
});

const cm = StyleSheet.create({
  root:       { flex: 1, backgroundColor: C.bg },
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: C.border },
  cancel:     { fontSize: 15, color: C.textSub },
  title:      { fontSize: 16, fontWeight: '700', color: C.text },
  post:       { fontSize: 15, fontWeight: '700', color: C.green },
  scroll:     { flex: 1 },
  content:    { padding: 16 },
  titleInput: { fontSize: 17, fontWeight: '600', color: C.text, borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 12, marginBottom: 12 },
  bodyInput:  { fontSize: 14, color: C.text, minHeight: 120, lineHeight: 22, marginBottom: 20 },
  catLabel:   { fontSize: 12, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  catRow:     { gap: 8, paddingBottom: 8 },
  catChip:    { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  catChipActive:{ backgroundColor: C.green, borderColor: C.green },
  catTxt:     { fontSize: 13, fontWeight: '600', color: C.textSub },
  catTxtActive: { color: '#fff' },
});
