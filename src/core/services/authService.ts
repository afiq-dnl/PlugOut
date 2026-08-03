import { supabase } from './supabase';
import { logger } from '../logger';

export const EMAIL_CONFIRMATION_REQUIRED = 'EMAIL_CONFIRMATION_REQUIRED';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export async function signUp(email: string, password: string, name: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: 'evnavigator://confirm-email',
    },
  });
  if (error) throw error;
  if (!data.user) throw new Error('Sign up failed');

  if (!data.session) {
    const err: any = new Error(EMAIL_CONFIRMATION_REQUIRED);
    err.code = EMAIL_CONFIRMATION_REQUIRED;
    throw err;
  }

  return { id: data.user.id, email: data.user.email!, name };
}

export async function resendConfirmationEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (error) throw error;
}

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
    name:  profile?.name ?? '',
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

// ── Phone OTP sign-up flow ────────────────────────────────────────────────────

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('60')) return `+${digits}`;
  if (digits.startsWith('0'))  return `+6${digits}`;
  return `+60${digits}`;
}

export async function sendPhoneOtp(phone: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
}

export async function verifyPhoneOtp(phone: string, token: string): Promise<{ id: string }> {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  if (!data.user) throw new Error('Verification failed');
  return { id: data.user.id };
}

export async function completePhoneSignUp(
  email: string,
  password: string,
  name: string,
): Promise<AuthUser> {
  const { data, error } = await supabase.auth.updateUser({
    email,
    password,
    data: { name },
  });
  if (error) throw error;
  if (!data.user) throw new Error('Profile update failed');
  return { id: data.user.id, email, name };
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) logger.error('signOut error', error);
}

export async function getSession(): Promise<AuthUser | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;

  // Phone-only session — user didn't finish profile step, force them to redo sign-up
  if (!session.user.email) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('name')
    .eq('id', session.user.id)
    .single();

  return {
    id:    session.user.id,
    email: session.user.email,
    name:  profile?.name ?? session.user.user_metadata?.name ?? '',
  };
}
