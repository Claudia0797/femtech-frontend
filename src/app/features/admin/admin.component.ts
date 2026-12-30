import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models/health.models';

export interface AdminUserSummary {
  id: string; // UUID pseudónimo
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface AdminMetricsSummary {
  totalAccounts: number;
  activeAccounts: number;
  blockedAccounts: number;
  adminAccounts: number;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin.component.html',
})
export class AdminComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  users: AdminUserSummary[] = [];
  metrics: AdminMetricsSummary = {
    totalAccounts: 0,
    activeAccounts: 0,
    blockedAccounts: 0,
    adminAccounts: 0,
  };

  isLoading = false;
  busyUserId: string | null = null;
  statusMessage: string | null = null;
  errorMessage: string | null = null;

  ngOnInit(): void {
    this.loadAdminUsers();
  }

  private getAuthHeaders(): HttpHeaders {
    const token = this.authService.getToken();
    return token
      ? new HttpHeaders({ Authorization: `Bearer ${token}` })
      : new HttpHeaders();
  }

  loadAdminUsers(): void {
    this.clearAlerts();
    this.isLoading = true;
    const baseUrl = this.authService.getApiBaseUrl();

    this.http
      .get<AdminUserSummary[]>(`${baseUrl}/admin/users`, {
        headers: this.getAuthHeaders(),
      })
      .subscribe({
        next: (list) => {
          this.users = Array.isArray(list) ? list : [];
          this.recomputeMetrics();
          this.isLoading = false;
        },
        error: (err) => {
          this.isLoading = false;
          this.recomputeMetrics();
          this.errorMessage =
            err?.error?.message ||
            'No se han podido cargar las cuentas desde el servidor. Verifica la sesión ADMIN y la API.';
        },
      });
  }

  toggleAccountStatus(user: AdminUserSummary): void {
    this.clearAlerts();
    this.busyUserId = user.id;
    const baseUrl = this.authService.getApiBaseUrl();
    const nextActiveState = !user.isActive;

    this.http
      .patch<AdminUserSummary>(
        `${baseUrl}/admin/users/${user.id}/status`,
        { isActive: nextActiveState },
        { headers: this.getAuthHeaders() }
      )
      .subscribe({
        next: (updated) => {
          this.users = this.users.map((item) =>
            item.id === user.id
              ? { ...item, isActive: updated?.isActive ?? nextActiveState }
              : item
          );
          this.recomputeMetrics();
          this.busyUserId = null;
          this.statusMessage = nextActiveState
            ? `Cuenta ${user.id.slice(0, 8)}... reactivada.`
            : `Cuenta ${user.id.slice(0, 8)}... bloqueada.`;
        },
        error: (err) => {
          this.busyUserId = null;
          this.errorMessage =
            err?.error?.message || 'No se pudo actualizar el estado de la cuenta.';
        },
      });
  }

  toggleAdminRole(user: AdminUserSummary): void {
    this.clearAlerts();
    this.busyUserId = user.id;
    const baseUrl = this.authService.getApiBaseUrl();
    const nextRole: UserRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN';

    this.http
      .patch<AdminUserSummary>(
        `${baseUrl}/admin/users/${user.id}/role`,
        { role: nextRole },
        { headers: this.getAuthHeaders() }
      )
      .subscribe({
        next: (updated) => {
          this.users = this.users.map((item) =>
            item.id === user.id
              ? { ...item, role: updated?.role ?? nextRole }
              : item
          );
          this.recomputeMetrics();
          this.busyUserId = null;
          this.statusMessage = `Rol actualizado a ${nextRole} para la cuenta ${user.id.slice(0, 8)}...`;
        },
        error: (err) => {
          this.busyUserId = null;
          this.errorMessage =
            err?.error?.message || 'No se pudo modificar el rol de la cuenta.';
        },
      });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  private recomputeMetrics(): void {
    const totalAccounts = this.users.length;
    const activeAccounts = this.users.filter((u) => u.isActive).length;
    const blockedAccounts = totalAccounts - activeAccounts;
    const adminAccounts = this.users.filter((u) => u.role === 'ADMIN').length;

    this.metrics = {
      totalAccounts,
      activeAccounts,
      blockedAccounts,
      adminAccounts,
    };
  }

  private clearAlerts(): void {
    this.statusMessage = null;
    this.errorMessage = null;
  }
}