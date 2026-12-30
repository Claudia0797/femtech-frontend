import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  IndexedDbService,
  CycleRecordDecrypted,
  SymptomRecordDecrypted,
} from '../../core/services/indexed-db.service';
import { AuthService } from '../../core/services/auth.service';
import { PrivacyExportPayload } from '../../core/models/health.models';

@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './privacy.component.html',
})
export class PrivacyComponent implements OnInit {
  private readonly indexedDb = inject(IndexedDbService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  cycles: CycleRecordDecrypted[] = [];
  symptoms: SymptomRecordDecrypted[] = [];
  isLoading = true;
  isDeleting = false;
  confirmDeleteStep = false;
  showClinicalSummary = false;

  statusMessage: string | null = null;
  errorMessage: string | null = null;

  async ngOnInit(): Promise<void> {
    await this.refreshLocalSummary();
  }

  async refreshLocalSummary(): Promise<void> {
    this.isLoading = true;
    try {
      const [cyclesData, symptomsData] = await Promise.all([
        this.indexedDb.getAllCyclesDecrypted(),
        this.indexedDb.getAllSymptomsDecrypted(),
      ]);
      this.cycles = cyclesData;
      this.symptoms = symptomsData;
    } catch {
      this.errorMessage = 'No se ha podido leer el historial local cifrado.';
    } finally {
      this.isLoading = false;
    }
  }

  async exportJson(): Promise<void> {
    this.clearAlerts();
    try {
      const payload: PrivacyExportPayload = await this.indexedDb.exportDecryptedData();
      const content = JSON.stringify(payload, null, 2);
      this.triggerFileDownload(
        content,
        `historial-salud-${this.todayStamp()}.json`,
        'application/json;charset=utf-8'
      );
      this.statusMessage = 'Historial exportado en formato JSON.';
    } catch {
      this.errorMessage = 'No se ha podido generar la exportación JSON.';
    }
  }

  async exportCsv(): Promise<void> {
    this.clearAlerts();
    try {
      const payload = await this.indexedDb.exportDecryptedData();
      const rows: string[] = [
        'tipo,fecha_inicio,fecha_fin,flujo,sintomas,estado_animo,severidad_maxima,notas',
      ];

      for (const cycle of payload.cycles) {
        rows.push(
          [
            'ciclo',
            this.escapeCsv(cycle.startDate),
            this.escapeCsv(cycle.endDate ?? ''),
            '',
            '',
            this.escapeCsv(cycle.data.phaseLabel ?? ''),
            '',
            this.escapeCsv(cycle.data.notes ?? ''),
          ].join(',')
        );
      }

      for (const sym of payload.symptoms) {
        rows.push(
          [
            'registro_diario',
            this.escapeCsv(sym.date),
            '',
            this.escapeCsv(sym.payload.flowIntensity ?? ''),
            this.escapeCsv((sym.payload.symptoms ?? []).join(' | ')),
            this.escapeCsv(sym.payload.mood ?? ''),
            this.escapeCsv(sym.payload.severity !== undefined ? String(sym.payload.severity) : ''),
            this.escapeCsv(sym.payload.notes ?? ''),
          ].join(',')
        );
      }

      this.triggerFileDownload(
        rows.join('\n'),
        `historial-salud-${this.todayStamp()}.csv`,
        'text/csv;charset=utf-8'
      );
      this.statusMessage = 'Historial exportado en formato CSV.';
    } catch {
      this.errorMessage = 'No se ha podido generar la exportación CSV.';
    }
  }

  toggleClinicalSummary(): void {
    this.showClinicalSummary = !this.showClinicalSummary;
  }

  printClinicalSummary(): void {
    this.showClinicalSummary = true;
    setTimeout(() => {
      window.print();
    }, 100);
  }

  requestDeleteConfirmation(): void {
    this.clearAlerts();
    this.confirmDeleteStep = true;
  }

  cancelDeleteConfirmation(): void {
    this.confirmDeleteStep = false;
  }

  async executePermanentDeletion(): Promise<void> {
    this.clearAlerts();
    this.isDeleting = true;

    try {
      // 1. Vaciar todos los almacenes locales de IndexedDB en este navegador
      await this.indexedDb.clearAllLocalData();
      this.cycles = [];
      this.symptoms = [];

      // 2. Solicitar borrado de cuenta en el servidor (si hay sesión/API disponible)
      if (this.authService.isAuthenticated()) {
        this.authService.deleteAccountOnServer().subscribe({
          next: () => {
            this.router.navigate(['/login']);
          },
          error: () => {
            this.isDeleting = false;
            this.confirmDeleteStep = false;
            this.statusMessage =
              'Los datos locales de este navegador se han eliminado. Si la cuenta remota sigue activa, revisa la conexión con el servidor.';
          },
        });
      } else {
        this.isDeleting = false;
        this.confirmDeleteStep = false;
        this.router.navigate(['/login']);
      }
    } catch {
      this.isDeleting = false;
      this.errorMessage = 'Ha ocurrido un error al vaciar la base de datos local.';
    }
  }

  private clearAlerts(): void {
    this.statusMessage = null;
    this.errorMessage = null;
  }

  private escapeCsv(value: string): string {
    const normalized = value.replace(/"/g, '""');
    return `"${normalized}"`;
  }

  private triggerFileDownload(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  private todayStamp(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}