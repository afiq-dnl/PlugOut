// Report a post or reply, or block the person who wrote it.
import React, { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Btn, Field, List, Note, Row, Sheet, Sub } from '../../components/ui/kit';
import { blockPerson, reportPost, type PostTarget, type ReportReason } from '../../core/services/forumService';

const REASONS: { key: ReportReason; label: string }[] = [
  { key: 'abuse',    label: 'Rude or bullying' },
  { key: 'hate',     label: 'Hateful' },
  { key: 'sexual',   label: 'Sexual' },
  { key: 'violence', label: 'Threats or violence' },
  { key: 'spam',     label: 'Spam or advertising' },
  { key: 'false',    label: 'Wrong or dangerous advice' },
  { key: 'other',    label: 'Something else' },
];

export function PostActions({ target, onClose, onReported, onBlocked }: {
  target: PostTarget | null; onClose: () => void;
  onReported: (post: PostTarget) => void; onBlocked: (authorId: string) => void;
}) {
  // Keeps the words in place while the sheet fades out.
  const last = useRef<PostTarget | null>(null);
  if (target) last.current = target;
  const post = last.current;

  const [step, setStep]     = useState<'menu' | 'report' | 'sent'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote]     = useState('');
  const [busy, setBusy]     = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (target) { setStep('menu'); setReason(null); setNote(''); setFailed(false); }
  }, [target]);

  if (!post) return null;
  const word = post.kind === 'thread' ? 'post' : 'reply';

  function close() {
    if (busy) return;
    onClose();
    if (step === 'sent' && post) onReported(post);
  }

  async function send() {
    if (!post || !reason) return;
    setBusy(true); setFailed(false);
    try { await reportPost(post, reason, note); setStep('sent'); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  function askBlock() {
    if (!post) return;
    Alert.alert(`Block ${post.authorName}?`, "You won't see their posts or replies. They won't be told. You can unblock them in Settings.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        setBusy(true);
        try { await blockPerson(post.authorId, post.authorName); onClose(); onBlocked(post.authorId); }
        catch { Alert.alert(`Couldn't block ${post.authorName}`, 'Check your connection and try again.'); }
        finally { setBusy(false); }
      } },
    ]);
  }

  const blockRow = <Row icon="account-cancel-outline" title={`Block ${post.authorName}`} titleLines={1} sub="Hide everything they post" busy={busy && step !== 'report'} onPress={askBlock} />;

  return (
    <Sheet visible={!!target} onClose={close}
      title={step === 'menu' ? undefined : step === 'report' ? `What's wrong with this ${word}?` : 'Thanks for telling us'}
      footer={step === 'report' ? <Btn label="Send report" loading={busy} disabled={!reason} onPress={send} /> : step === 'sent' ? <Btn label="Done" onPress={close} /> : undefined}>
      {step === 'menu' ? (
        <List>
          <Row icon="flag-outline" title={`Report this ${word}`} sub="Tell us if it breaks the rules" onPress={() => setStep('report')} />
          {blockRow}
        </List>
      ) : step === 'report' ? (
        <>
          <List>
            {REASONS.map(r => <Row key={r.key} icon={reason === r.key ? 'check-circle' : 'circle-outline'} title={r.label} selected={reason === r.key} onPress={() => setReason(r.key)} />)}
          </List>
          <View style={{ marginTop: 10 }}>
            <Field label="Anything to add? (optional)" value={note} onChange={setNote} maxLength={500} onSheet />
          </View>
          <Sub style={{ marginTop: 12 }}>We won't tell {post.authorName} who reported it.</Sub>
          {failed && <Note text="Your report didn't send. Check your connection and try again." />}
        </>
      ) : (
        <>
          <Sub lead style={{ marginBottom: 8 }}>We'll check this {word} and remove it if it breaks the rules. You won't see it again.</Sub>
          {blockRow}
        </>
      )}
    </Sheet>
  );
}
