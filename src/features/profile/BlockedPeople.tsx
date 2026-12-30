// Settings page: people whose posts are hidden, with a way to undo it.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Btn, H1, List, Page, Row, Sub, TextLink, TopBar } from '../../components/ui/kit';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { getBlockedPeople, unblockPerson, type BlockedPerson } from '../../core/services/forumService';

export function BlockedPeople({ onBack }: { onBack: () => void }) {
  const C = useThemeColors();
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try { setPeople(await getBlockedPeople()); } catch { setFailed(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function unblock(p: BlockedPerson) {
    setBusyId(p.id);
    try { await unblockPerson(p.id); setPeople(list => (list ?? []).filter(x => x.id !== p.id)); }
    catch { Alert.alert(`Couldn't unblock ${p.name}`, 'Check your connection and try again.'); }
    finally { setBusyId(null); }
  }

  return (
    <Page onBack={onBack} inTabs>
      <TopBar onBack={onBack} />
      <H1>Blocked people</H1>
      <Sub lead style={{ marginTop: 6, marginBottom: 12 }}>
        {people?.length === 0 ? "You haven't blocked anyone. To block someone, open their post in Community and tap the three dots." : "You don't see their posts or replies in Community."}
      </Sub>
      {failed ? (
        <View style={{ gap: 14 }}><Sub>Couldn't load the list. Check your connection.</Sub><Btn kind="quiet" label="Try again" onPress={load} /></View>
      ) : !people ? <ActivityIndicator color={C.accentFg} style={{ marginTop: 30 }} accessibilityLabel="Loading" /> : (
        <List>
          {people.map(p => <Row key={p.id} icon="account-outline" title={p.name} titleLines={1} right={<TextLink label="Unblock" disabled={busyId === p.id} onPress={() => unblock(p)} />} />)}
        </List>
      )}
    </Page>
  );
}
