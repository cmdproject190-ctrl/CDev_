import type { ManagedUser, Profile, Role } from '../types/database';
import { invokeFunction } from './functions';

export async function listUsers(): Promise<ManagedUser[]> {
  return (await invokeFunction<{ users: ManagedUser[] }>('admin-users', { action: 'list' })).users;
}

export interface NewUser { email: string; password: string; full_name: string; department: string; role: Role }

export async function createUser(u: NewUser): Promise<Profile> {
  return (await invokeFunction<{ user: Profile }>('admin-users', { action: 'create', ...u })).user;
}

export async function updateUser(userId: string, patch: { full_name?: string; department?: string | null; role?: Role }) {
  return (await invokeFunction<{ user: Profile }>('admin-users', { action: 'update', user_id: userId, ...patch })).user;
}

export async function setUserActive(userId: string, isActive: boolean) {
  return (await invokeFunction<{ user: Profile }>('admin-users', { action: 'set_active', user_id: userId, is_active: isActive })).user;
}

export async function resetUserPassword(userId: string, password: string) {
  await invokeFunction('admin-users', { action: 'reset_password', user_id: userId, password });
}
