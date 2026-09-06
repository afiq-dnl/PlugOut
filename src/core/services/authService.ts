import { supabase } from './supabase';
import { logger } from '../logger';

export const EMAIL_CONFIRMATION_REQUIRED = 'EMAIL_CONFIRMATION_REQUIRED';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  termsAcceptedAt: string | null;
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
  return { id: data.user.id, email: data.user.email!, name, termsAcceptedAt: null };
}

// ── Sign in ───────────────────────────────────────────────────────────────────

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.user) throw new Error('Sign in failed');

  const { data: profile } = await supabase
    .from('profiles')
    .select('name, terms_accepted_at')
    .eq('id', data.user.id)
    .single();

  return {
    id:              data.user.id,
    email:           data.user.email!,
    name:            profile?.name ?? data.user.user_metadata?.name ?? '',
    termsAcceptedAt: profile?.terms_accepted_at ?? null,
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: 'plugout://reset-password',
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

export async function deleteAccount(): Promise<void> {
  // delete_account() is a SECURITY DEFINER Postgres function that wipes all
  // user rows across tables and then removes the auth.users record so the
  // user can never sign in again.
  const { error } = await supabase.rpc('delete_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

// ── Vehicles ──────────────────────────────────────────────────────────────────

export interface VehicleInput {
  make: string;
  model: string;
  year: number;
  batteryCapacityKwh: number;
  rangeKm: number;
  maxChargeRateKw: number;
  connectorTypes: string[];
  efficiencyKwhPer100km?: number;
}

export async function updateProfileName(userId: string, name: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ name }).eq('id', userId);
  if (error) throw error;
}

export async function updateEmail(newEmail: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: newEmail });
  if (error) throw error;
}

export async function saveVehicles(userId: string, vehicles: VehicleInput[]): Promise<void> {
  const rows = vehicles.map(v => ({
    user_id:                  userId,
    make:                     v.make,
    model:                    v.model,
    year:                     v.year,
    battery_capacity_kwh:     v.batteryCapacityKwh,
    range_km:                 v.rangeKm,
    max_charge_rate_kw:       v.maxChargeRateKw,
    connector_types:          v.connectorTypes,
    efficiency_kwh_per_100km: v.efficiencyKwhPer100km,
  }));
  const { error } = await supabase.from('ev_fleet').insert(rows);
  if (error) throw error;
}

export async function getSession(): Promise<AuthUser | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;
  if (!session.user.email) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('name, terms_accepted_at')
    .eq('id', session.user.id)
    .single();

  const name = profile?.name ?? session.user.user_metadata?.name ?? '';

  // Incomplete sign-up — user verified email but never set name/password
  if (!name) return null;

  return {
    id:              session.user.id,
    email:           session.user.email,
    name,
    termsAcceptedAt: profile?.terms_accepted_at ?? null,
  };
}

export async function acceptTerms(userId: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ terms_accepted_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) throw error;
}
