import { supabase } from './supabase';
import { logger } from '../logger';

export const EMAIL_CONFIRMATION_REQUIRED = 'EMAIL_CONFIRMATION_REQUIRED';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

// ── Email OTP sign-up flow ────────────────────────────────────────────────────

export async function sendEmailOtp(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(email: string, token: string): Promise<{ id: string }> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  if (!data.user) throw new Error('Verification failed');
  return { id: data.user.id };
}

export async function completeSignUp(password: string, name: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.updateUser({
    password,
    data: { name },
  });
  if (error) throw error;
  if (!data.user) throw new Error('Profile update failed');
  return { id: data.user.id, email: data.user.email!, name };
}

// ── Sign in ───────────────────────────────────────────────────────────────────

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.user) throw new Error('Sign in failed');

  const { data: profile } = await supabase
    .from('profiles')
    .select('name')
    .eq('id', data.user.id)
    .single();

  return {
    id:    data.user.id,
    email: data.user.email!,
    name:  profile?.name ?? data.user.user_metadata?.name ?? '',
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: 'evnavigator://reset-password',
  });
  if (error) throw error;
}

export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) logger.error('signOut error', error);
}

export async function getSession(): Promise<AuthUser | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;
  if (!session.user.email) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('name')
    .eq('id', session.user.id)
    .single();

  const name = profile?.name ?? session.user.user_metadata?.name ?? '';

  // Incomplete sign-up — user verified email but never set name/password
  if (!name) return null;

  return { id: session.user.id, email: session.user.email, name };
}
