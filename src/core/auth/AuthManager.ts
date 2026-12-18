import { apiClient } from '../api/ApiClient';
import { TokenManager } from './TokenManager';
import type { AuthSession, LoginRequest, LoginResponse } from './auth.types';

export class AuthManager {
  static async login(credentials: LoginRequest): Promise<AuthSession> {
    const response = await apiClient.post<LoginResponse>('/api/partner/auth/login', credentials);
    const identity = response.partner ?? response.user;

    if (!response.accessToken || !identity?.chefId || !(response.partner?.id ?? response.user?.partnerId)) throw new Error('Incomplete partner identity. Please sign in again.');
    const session: AuthSession = {
      accessToken: response.accessToken,
      partnerId: response.partner?.id ?? response.user?.partnerId,
      chefId: identity?.chefId,
      username: identity?.username,
      isAuthenticated: true,
    };

    await TokenManager.saveSession(session);
    return session;
  }

  static async restoreSession(): Promise<AuthSession | null> {
    const session = await TokenManager.getSession();
    if (!session?.accessToken) return null;

    if (!session.partnerId || !session.chefId) {
      await TokenManager.clearSession();
      return null;
    }
    return session;
  }

  static async logout() {
    await TokenManager.clearSession();
  }

  static async refreshToken() {
    const session = await TokenManager.getSession();
    if (!session?.accessToken) {
      throw new Error('No active session to refresh');
    }

    const response = await apiClient.post<{ accessToken: string }>('/api/partner/auth/refresh');

    const nextSession: AuthSession = {
      ...session,
      accessToken: response.accessToken,
      isAuthenticated: true,
    };

    await TokenManager.saveSession(nextSession);
    return nextSession;
  }
}
