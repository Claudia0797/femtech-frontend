import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  IndexedDbService,
  CycleRecordDecrypted,
  SymptomRecordDecrypted,
} from '../../core/services/indexed-db.service';

export interface CalendarDayCell {
  isoDate: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  hasCycleStart: boolean;
  hasSymptoms: boolean;
  isEstimated: boolean;
}

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './calendar.component.html',
})
export class CalendarComponent implements OnInit {
  private readonly indexedDb = inject(IndexedDbService);

  private readonly SHOW_ESTIMATES_KEY = 'show_cycle_estimates';

  currentYear: number;
  currentMonth: number; // 0-11
  selectedDate: string;
  showEstimates = false; // Desactivado por defecto ("Modo Solo Registro")
  isLoading = true;

  cycles: CycleRecordDecrypted[] = [];
  symptoms: SymptomRecordDecrypted[] = [];
  daysGrid: CalendarDayCell[] = [];

  readonly weekDays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  private readonly monthNames = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  constructor() {
    const today = new Date();
    this.currentYear = today.getFullYear();
    this.currentMonth = today.getMonth();
    this.selectedDate = this.formatDateIso(today);
  }

  async ngOnInit(): Promise<void> {
    const savedPref = await this.indexedDb.getSetting(this.SHOW_ESTIMATES_KEY);
    this.showEstimates = savedPref === 'true';
    await this.loadLocalRecords();
    this.buildCalendarGrid();
  }

  get monthLabel(): string {
    return `${this.monthNames[this.currentMonth]} ${this.currentYear}`;
  }

  get selectedDaySymptoms(): SymptomRecordDecrypted[] {
    return this.symptoms.filter((item) => item.date === this.selectedDate);
  }

  get selectedDayCycles(): CycleRecordDecrypted[] {
    return this.cycles.filter((item) => item.startDate === this.selectedDate);
  }

  async toggleEstimates(): Promise<void> {
    this.showEstimates = !this.showEstimates;
    await this.indexedDb.setSetting(this.SHOW_ESTIMATES_KEY, String(this.showEstimates));
    this.buildCalendarGrid();
  }

  previousMonth(): void {
    if (this.currentMonth === 0) {
      this.currentMonth = 11;
      this.currentYear -= 1;
    } else {
      this.currentMonth -= 1;
    }
    this.buildCalendarGrid();
  }

  nextMonth(): void {
    if (this.currentMonth === 11) {
      this.currentMonth = 0;
      this.currentYear += 1;
    } else {
      this.currentMonth += 1;
    }
    this.buildCalendarGrid();
  }

  selectDay(cell: CalendarDayCell): void {
    this.selectedDate = cell.isoDate;
    if (!cell.inCurrentMonth) {
      const [y, m] = cell.isoDate.split('-').map(Number);
      this.currentYear = y;
      this.currentMonth = m - 1;
      this.buildCalendarGrid();
    }
  }

  private async loadLocalRecords(): Promise<void> {
    this.isLoading = true;
    try {
      const [cyclesData, symptomsData] = await Promise.all([
        this.indexedDb.getAllCyclesDecrypted(),
        this.indexedDb.getAllSymptomsDecrypted(),
      ]);
      this.cycles = cyclesData;
      this.symptoms = symptomsData;
    } finally {
      this.isLoading = false;
    }
  }

  private buildCalendarGrid(): void {
    const firstOfMonth = new Date(this.currentYear, this.currentMonth, 1);
    const lastOfMonth = new Date(this.currentYear, this.currentMonth + 1, 0);
    const todayIso = this.formatDateIso(new Date());

    // Lunes = 0 ... Domingo = 6
    const startWeekday = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = lastOfMonth.getDate();

    const cycleStarts = new Set(this.cycles.map((c) => c.startDate));
    const symptomDates = new Set(this.symptoms.map((s) => s.date));

    const estimatedDates = this.showEstimates ? this.computeEstimatedDates() : new Set<string>();

    const cells: CalendarDayCell[] = [];

    // Días del mes anterior para completar la primera semana
    const prevMonthLastDay = new Date(this.currentYear, this.currentMonth, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const dateObj = new Date(this.currentYear, this.currentMonth - 1, dayNum);
      const isoDate = this.formatDateIso(dateObj);
      cells.push({
        isoDate,
        dayNumber: dayNum,
        inCurrentMonth: false,
        isToday: isoDate === todayIso,
        hasCycleStart: cycleStarts.has(isoDate),
        hasSymptoms: symptomDates.has(isoDate),
        isEstimated: estimatedDates.has(isoDate),
      });
    }

    // Días del mes actual
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const dateObj = new Date(this.currentYear, this.currentMonth, dayNum);
      const isoDate = this.formatDateIso(dateObj);
      cells.push({
        isoDate,
        dayNumber: dayNum,
        inCurrentMonth: true,
        isToday: isoDate === todayIso,
        hasCycleStart: cycleStarts.has(isoDate),
        hasSymptoms: symptomDates.has(isoDate),
        isEstimated: estimatedDates.has(isoDate),
      });
    }

    // Relleno final hasta completar filas de 7 días
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const dateObj = new Date(this.currentYear, this.currentMonth + 1, nextDay++);
      const isoDate = this.formatDateIso(dateObj);
      cells.push({
        isoDate,
        dayNumber: dateObj.getDate(),
        inCurrentMonth: false,
        isToday: isoDate === todayIso,
        hasCycleStart: cycleStarts.has(isoDate),
        hasSymptoms: symptomDates.has(isoDate),
        isEstimated: estimatedDates.has(isoDate),
      });
    }

    this.daysGrid = cells;
  }

  private computeEstimatedDates(): Set<string> {
    const result = new Set<string>();
    if (this.cycles.length === 0) {
      return result;
    }

    const latestCycle = this.cycles[this.cycles.length - 1];
    const baseDate = this.parseIsoLocal(latestCycle.startDate);
    if (!baseDate) {
      return result;
    }

    // Estimación orientativa a 28 días solo si la usuaria activa explícitamente el interruptor
    const estimatedStart = new Date(baseDate);
    estimatedStart.setDate(estimatedStart.getDate() + 28);
    for (let offset = 0; offset < 4; offset++) {
      const d = new Date(estimatedStart);
      d.setDate(d.getDate() + offset);
      result.add(this.formatDateIso(d));
    }

    return result;
  }

  private formatDateIso(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private parseIsoLocal(iso: string): Date | null {
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
      return null;
    }
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
}