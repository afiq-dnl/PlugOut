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

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) logger.error('signOut error', error);
}

export async function getSession(): Promise<AuthUser | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('name')
    .eq('id', session.user.id)
    .single();

  return {
    id:    session.user.id,
    email: session.user.email!,
    name:  profile?.name ?? '',
  };
}
