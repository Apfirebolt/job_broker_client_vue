import { defineStore } from 'pinia';
import { AxiosError } from 'axios';
import Cookies from 'js-cookie';
import { useToast } from 'vue-toastification'; // or swap with your toast library
import router from '../routes';
import httpClient from '../plugins/interceptor';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  team?: string;
  token: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

interface ApiErrorResponse {
  message?: string;
}

interface AuthState {
  authData: AuthUser | null;
  loading: boolean;
}

const COOKIE_KEY = 'user';

function parseStoredUser(): AuthUser | null {
  const raw = Cookies.get(COOKIE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    Cookies.remove(COOKIE_KEY);
    return null;
  }
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    authData: parseStoredUser(),
    loading: false,
  }),

  getters: {
    getAuthData: (state): AuthUser | null => state.authData,
    isAuthenticated: (state): boolean => Boolean(state.authData?.token),
    userTeam: (state): string | null => state.authData?.team ?? null,
    isLoading: (state): boolean => state.loading,
  },

  actions: {
    persistSession(user: AuthUser) {
      this.authData = user;
      Cookies.set(COOKIE_KEY, JSON.stringify(user), { expires: 30 });
      // Sync with localStorage so httpClient request interceptor attaches Bearer token
      localStorage.setItem('accessToken', user.token);
    },

    clearSession() {
      this.authData = null;
      Cookies.remove(COOKIE_KEY);
      localStorage.removeItem('accessToken');
    },

    extractErrorMessage(error: unknown): string {
      if (error instanceof AxiosError) {
        const data = error.response?.data as ApiErrorResponse | undefined;
        if (data?.message) return data.message;
      }
      return 'An unexpected error occurred!';
    },

    async loginAction(loginData: LoginPayload): Promise<boolean> {
      const toast = useToast();
      this.loading = true;

      try {
        const response = await httpClient.post<AuthUser>('auth/login', loginData);
        if (response.data) {
          this.persistSession(response.data);
          toast.success('Login successful!');
          await router.push('/');
          return true;
        }
        return false;
      } catch (error) {
        toast.error(this.extractErrorMessage(error));
        return false;
      } finally {
        this.loading = false;
      }
    },

    async registerAction(registerData: RegisterPayload): Promise<boolean> {
      const toast = useToast();
      this.loading = true;

      try {
        const response = await httpClient.post<AuthUser>('auth/register', registerData);
        if (response.data && response.status === 201) {
          this.persistSession(response.data);
          toast.success('Registration successful!');
          await router.push('/');
          return true;
        }
        return false;
      } catch (error) {
        toast.error(this.extractErrorMessage(error));
        return false;
      } finally {
        this.loading = false;
      }
    },

    async getProfileData(): Promise<AuthUser | null> {
      if (!this.authData?.token) return null;
      this.loading = true;

      try {
        // httpClient interceptor already attaches Authorization: Bearer <token>
        const response = await httpClient.get<AuthUser>('profile');
        if (response.data) {
          this.persistSession({ ...this.authData, ...response.data });
        }
        return response.data;
      } catch (error) {
        console.error('Failed to fetch profile:', error);
        return null;
      } finally {
        this.loading = false;
      }
    },

    async logout(): Promise<void> {
      const toast = useToast();
      this.clearSession();
      toast.success('Logout successful!');
      await router.push('/login');
    },

    resetAuth(): void {
      this.clearSession();
    },
  },
});