import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import {
  AuthSession,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  UserRole,
} from '../models/health.models';
import { environment } from '../../../environments/environment';

interface JwtPayload {
  sub?: string;
  role?: UserRole;
  exp?: number;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly TOKEN_STORAGE_KEY = 'femtech_jwt_token';
  private apiBaseUrl = environment.apiUrl;

  private readonly sessionSubject = new BehaviorSubject<AuthSession | null>(
    this.restoreSessionFromStorage()
  );

  readonly session$: Observable<AuthSession | null> = this.sessionSubject.asObservable();

  constructor(private readonly http: HttpClient) {}

  setApiBaseUrl(url: string): void {
    this.apiBaseUrl = url.replace(/\/+$/, '');
  }

  getApiBaseUrl(): string {
    return this.apiBaseUrl;
  }

  register(payload: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(`${this.apiBaseUrl}/auth/register`, payload);
  }

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiBaseUrl}/auth/login`, payload).pipe(
      tap((res) => {
        if (res?.access_token) {
          this.saveTokenAndUpdateSession(res.access_token, payload.email);
        }
      })
    );
  }

  deleteAccountOnServer(): Observable<{ message: string }> {
    const token = this.getToken();
    const headers = token
      ? new HttpHeaders({ Authorization: `Bearer ${token}` })
      : new HttpHeaders();

    return this.http
      .delete<{ message: string }>(`${this.apiBaseUrl}/users/me`, { headers })
      .pipe(
        tap(() => {
          this.logout();
        })
      );
  }

  logout(): void {
    sessionStorage.removeItem(this.TOKEN_STORAGE_KEY);
    this.sessionSubject.next(null);
  }

  getToken(): string | null {
    const session = this.sessionSubject.value;
    if (!session) {
      return null;
    }
    if (session.expiresAt && Date.now() >= session.expiresAt * 1000) {
      this.logout();
      return null;
    }
    return session.accessToken;
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null;
  }

  getCurrentRole(): UserRole | null {
    const session = this.sessionSubject.value;
    if (!session || !this.isAuthenticated()) {
      return null;
    }
    return session.role;
  }

  hasRole(expectedRole: UserRole): boolean {
    return this.getCurrentRole() === expectedRole;
  }

  private saveTokenAndUpdateSession(token: string, email?: string): void {
    sessionStorage.setItem(this.TOKEN_STORAGE_KEY, token);
    const session = this.buildSessionFromToken(token, email);
    this.sessionSubject.next(session);
  }

  private restoreSessionFromStorage(): AuthSession | null {
    const token = sessionStorage.getItem(this.TOKEN_STORAGE_KEY);
    if (!token) {
      return null;
    }
    const session = this.buildSessionFromToken(token);
    if (session.expiresAt && Date.now() >= session.expiresAt * 1000) {
      sessionStorage.removeItem(this.TOKEN_STORAGE_KEY);
      return null;
    }
    return session;
  }

  private buildSessionFromToken(token: string, email?: string): AuthSession {
    const payload = this.decodeJwtPayload(token);
    const role: UserRole = payload?.role === 'ADMIN' ? 'ADMIN' : 'USER';

    return {
      accessToken: token,
      userId: payload?.sub,
      role,
      email,
      expiresAt: payload?.exp,
    };
  }

  private decodeJwtPayload(token: string): JwtPayload | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const jsonPayload = decodeURIComponent(
        atob(padded)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload) as JwtPayload;
    } catch {
      return null;
    }
  }
}