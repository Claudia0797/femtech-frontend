import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IndexedDbService } from '../../core/services/indexed-db.service';
import { FlowIntensity } from '../../core/models/health.models';

interface SymptomOption {
  id: string;
  label: string;
}

@Component({
  selector: 'app-symptom-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './symptom-form.component.html',
})
export class SymptomFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly indexedDb = inject(IndexedDbService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly flowOptions: { value: FlowIntensity; label: string }[] = [
    { value: 'none', label: 'Sin flujo' },
    { value: 'light', label: 'Ligero' },
    { value: 'medium', label: 'Moderado' },
    { value: 'heavy', label: 'Abundante' },
  ];

  readonly symptomCatalog: SymptomOption[] = [
    { id: 'dolor_pelvico', label: 'Dolor pélvico' },
    { id: 'migrana', label: 'Migraña o cefalea' },
    { id: 'fatiga', label: 'Fatiga' },
    { id: 'inflamacion', label: 'Inflamación abdominal' },
    { id: 'molestia_mamaria', label: 'Sensibilidad mamaria' },
  ];

  readonly moodOptions = ['Tranquilidad', 'Irritabilidad', 'Tristeza', 'Energía', 'Neutral'];
  readonly severityScale = [1, 2, 3, 4, 5];

  /** Mapa de síntoma -> intensidad (1 a 5) para los síntomas seleccionados */
  selectedSeverities: Record<string, number> = {};
  showClinicalInfo = false;
  isSaving = false;
  feedbackMessage: string | null = null;
  errorMessage: string | null = null;

  readonly form = this.fb.nonNullable.group({
    date: [this.getTodayIso()],
    markCycleStart: [false],
    flowIntensity: ['' as FlowIntensity | ''],
    mood: [''],
    notes: [''],
  });

  ngOnInit(): void {
    const queryDate = this.route.snapshot.queryParamMap.get('date');
    if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
      this.form.patchValue({ date: queryDate });
    }
  }

  isSymptomSelected(symptomId: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.selectedSeverities, symptomId);
  }

  toggleSymptom(symptomId: string): void {
    if (this.isSymptomSelected(symptomId)) {
      const copy = { ...this.selectedSeverities };
      delete copy[symptomId];
      this.selectedSeverities = copy;
    } else {
      this.selectedSeverities = {
        ...this.selectedSeverities,
        [symptomId]: 3,
      };
    }
  }

  setSymptomSeverity(symptomId: string, level: number): void {
    if (!this.isSymptomSelected(symptomId)) {
      return;
    }
    this.selectedSeverities = {
      ...this.selectedSeverities,
      [symptomId]: level,
    };
  }

  toggleClinicalInfo(): void {
    this.showClinicalInfo = !this.showClinicalInfo;
  }

  async onSubmit(): Promise<void> {
    this.feedbackMessage = null;
    this.errorMessage = null;
    this.isSaving = true;

    try {
      const raw = this.form.getRawValue();
      const structuredSymptoms = Object.entries(this.selectedSeverities).map(
        ([symptom, severity]) => ({
          symptom,
          severity,
        })
      );

      const formattedSymptomLabels = structuredSymptoms.map((item) => {
        const match = this.symptomCatalog.find((opt) => opt.id === item.symptom);
        const name = match ? match.label : item.symptom;
        return `${name} (${item.severity}/5)`;
      });

      const maxSeverity =
        structuredSymptoms.length > 0
          ? Math.max(...structuredSymptoms.map((s) => s.severity))
          : undefined;

      await this.indexedDb.saveSymptom(raw.date, {
        flowIntensity: raw.flowIntensity ? (raw.flowIntensity as FlowIntensity) : undefined,
        symptoms: formattedSymptomLabels,
        mood: raw.mood || undefined,
        severity: maxSeverity,
        notes: raw.notes.trim() || undefined,
      });

      if (raw.markCycleStart) {
        await this.indexedDb.saveCycle(raw.date, undefined, {
          notes: raw.notes.trim() || undefined,
        });
      }

      this.feedbackMessage = 'Registro cifrado y guardado localmente en tu dispositivo.';
      setTimeout(() => {
        this.router.navigate(['/app/calendar']);
      }, 600);
    } catch {
      this.errorMessage = 'No se ha podido guardar el registro local. Inténtalo de nuevo.';
    } finally {
      this.isSaving = false;
    }
  }

  private getTodayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}