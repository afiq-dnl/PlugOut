// Settings page: who took the car photos. The photo licences ask for this.
import React from 'react';
import { Linking } from 'react-native';
import { H1, List, Page, Row, Sub, TopBar } from '../../components/ui/kit';
import { PHOTO_CREDITS } from '../../core/data/carArt';

export function PhotoCredits({ onBack }: { onBack: () => void }) {
  return (
    <Page onBack={onBack} inTabs>
      <TopBar onBack={onBack} />
      <H1>Photo credits</H1>
      <Sub lead style={{ marginTop: 6, marginBottom: 12 }}>
        Car photos are from Wikimedia Commons. We cut out the background and blurred number plates. You can reuse our versions under the same licence as the original. Brand logos belong to their owners.
      </Sub>
      <List>
        {PHOTO_CREDITS.map(p => <Row key={p.page} title={p.car} titleLines={1} sub={`${p.author}, ${p.licence}`} chevron onPress={() => { Linking.openURL(p.page).catch(() => {}); }} />)}
      </List>
    </Page>
  );
}
