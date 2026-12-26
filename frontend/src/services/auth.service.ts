import api from './api';
import type { AuthResponse, ApiResponse, LoginData, RegisterData, User } from '../types';

export interface OtpDispatchResult {
  email?: string;
  maskedEmail?: string;
  expiresInSeconds?: number;
  emailDelivered?: boolean;
  smsDelivered?: boolean;
  devOtpCode?: string;
  message?: string;
}

async function postWithColdStartRetry<T>(url: string, body: unknown, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await api.post<ApiResponse<T>>(url, body, { timeout: 60000 });
      return response.data.data;
    } catch (err: any) {
      lastError = err;
      const status = err?.response?.status;
      const isTransient = !err?.response || status === 502 || status === 503 || status === 504;
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  throw lastError;
}

export const authService = {
  async login(data: LoginData): Promise<AuthResponse> {
    const authData = await postWithColdStartRetry<AuthResponse>('/auth/login', data);
    if (authData.token) {
      localStorage.setItem('token', authData.token);
      localStorage.setItem('user', JSON.stringify(authData.user));
    }
    return authData;
  },

  async sendOtpLoginCode(identifier: string): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/otp-login/send', { identifier });
    return response.data.data;
  },

  async verifyOtpLogin(identifier: string, code: string): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/otp-login/verify', { identifier, code });
    const authData = response.data.data;
    if (authData.token) {
      localStorage.setItem('token', authData.token);
      localStorage.setItem('user', JSON.stringify(authData.user));
    }
    return authData;
  },

  async sendForgotPasswordCode(identifier: string): Promise<OtpDispatchResult> {
    return postWithColdStartRetry<OtpDispatchResult>('/auth/forgot-password/send', { identifier });
  },

  async resetPassword(identifier: string, code: string, newPassword: string): Promise<void> {
    await postWithColdStartRetry<void>('/auth/forgot-password/reset', { identifier, code, newPassword });
  },

  async sendPreRegistrationEmailOtp(identifier: string): Promise<OtpDispatchResult> {
    return postWithColdStartRetry<OtpDispatchResult>('/auth/register/send-email-otp', { identifier });
  },

  async verifyPreRegistrationEmailOtp(
    identifier: string,
    code: string
  ): Promise<{ email: string; verified: boolean; message: string }> {
    return postWithColdStartRetry<{ email: string; verified: boolean; message: string }>(
      '/auth/register/verify-email-otp',
      { identifier, code }
    );
  },

  async sendRegistrationOtp(data: RegisterData): Promise<OtpDispatchResult> {
    return postWithColdStartRetry<OtpDispatchResult>('/auth/register/send-otp', data);
  },

  async loginWithGoogle(credential: string): Promise<AuthResponse> {
    const authData = await postWithColdStartRetry<AuthResponse>('/auth/google', { credential });
    if (authData.token) {
      localStorage.setItem('token', authData.token);
      localStorage.setItem('user', JSON.stringify(authData.user));
    }
    return authData;
  },

  async verifyTwoFactor(email: string, code: string): Promise<AuthResponse> {
    const authData = await postWithColdStartRetry<AuthResponse>('/auth/verify-2fa', { email, code });
    if (authData.token) {
      localStorage.setItem('token', authData.token);
      localStorage.setItem('user', JSON.stringify(authData.user));
    }
    return authData;
  },

  async toggleTwoFactor(enabled: boolean, twoFactorType: string = 'SMS_OTP'): Promise<User> {
    const response = await api.post<ApiResponse<User>>('/auth/toggle-2fa', { enabled, twoFactorType });
    const updatedUser = response.data.data;
    localStorage.setItem('user', JSON.stringify(updatedUser));
    return updatedUser;
  },

  async verifyEmail(email: string, code: string): Promise<boolean> {
    const response = await api.post<ApiResponse<boolean>>('/auth/verify-email', { email, code });
    return response.data.data;
  },

  async sendVerificationEmail(email: string): Promise<OtpDispatchResult> {
    const response = await api.post<ApiResponse<OtpDispatchResult>>(
      `/auth/send-verification-email?email=${encodeURIComponent(email)}`
    );
    return response.data.data;
  },

  async register(data: RegisterData): Promise<AuthResponse> {
    const authData = await postWithColdStartRetry<AuthResponse>('/auth/register', data);
    if (authData.token) {
      localStorage.setItem('token', authData.token);
      localStorage.setItem('user', JSON.stringify(authData.user));
    }
    return authData;
  },

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },

  async getCurrentUser(): Promise<User> {
    const response = await api.get<ApiResponse<User>>('/users/me');
    return response.data.data;
  },

  getToken(): string | null {
    return localStorage.getItem('token');
  },

  getStoredUser(): User | null {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      localStorage.removeItem('user');
      return null;
    }
  },
};
