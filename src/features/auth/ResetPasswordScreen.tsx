import React, { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { updatePassword } from '../../core/services/authService';
import { Btn, Field, H1, Note, Page, Sub } from '../../components/ui/kit';

interface Props {
  onDone: () => void;
}

export function ResetPasswordScreen({ onDone }: Props) {
  const confirmRef = useRef<TextInput>(null);
  const [password,  setPassword]  = useState('');
  const [confirm,   setConfirm]   = useState('');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [done,      setDone]      = useState(false);

  async function handleSubmit() {
    setError('');
    if (password.length < 6)          { setError('Password must be at least 6 characters'); return; }
    if (password !== confirm)          { setError('The two passwords are different'); return; }

    setLoading(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (e: any) {
      setError(e?.message ?? 'Could not update password. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Page footer={done
      ? <Btn label="Continue" onPress={onDone} />
      : <Btn label="Save new password" loading={loading} onPress={handleSubmit} />}>
      <H1 style={{ marginTop: 54 }}>{done ? 'Password changed' : 'Set a new password'}</H1>
      <Sub lead style={{ marginTop: 8 }}>{done ? 'Use your new password the next time you sign in.' : 'Use 6 characters or more.'}</Sub>
      {!done && (
        <View style={{ marginTop: 24, gap: 12 }}>
          <Field label="New password" value={password} onChange={setPassword} secure autoFocus autoCapitalize="none" autoComplete="new-password" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => confirmRef.current?.focus()} />
          <Field label="Type it again" value={confirm} onChange={setConfirm} secure inputRef={confirmRef} autoCapitalize="none" autoComplete="new-password" returnKeyType="go" onSubmitEditing={handleSubmit} />
        </View>
      )}
      {error ? <Note text={error} /> : null}
    </Page>
  );
}
