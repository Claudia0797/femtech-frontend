import { Injectable } from '@angular/core';
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { CryptoService } from './crypto.service';
import { AuthService } from './auth.service';

export interface CycleEntryData {
  notes?: string;
  phaseLabel?: string;
}

export interface CycleRecord {
  id?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  encryptedData: string;
}

export interface CycleRecordDecrypted {
  id: string;
  startDate: string;
  endDate?: string;
  data: CycleEntryData;
}

export interface SymptomEntryData {
  flowIntensity?: 'none' | 'light' | 'medium' | 'heavy';
  symptoms?: string[];
  mood?: string;
  severity?: number;
  notes?: string;
}

export interface SymptomRecord {
  id?: string;
  date: string; // YYYY-MM-DD
  encryptedPayload: string;
}

export interface SymptomRecordDecrypted {
  id: string;
  date: string;
  payload: SymptomEntryData;
}

export interface SettingRecord {
  key: string;
  value: string;
}

interface FemTechDBSchema extends DBSchema {
  cycles: {
    key: string;
    value: CycleRecord;
    indexes: { 'by-startDate': string };
  };
  symptoms: {
    key: string;
    value: SymptomRecord;
    indexes: { 'by-date': string };
  };
  settings: {
    key: string;
    value: SettingRecord;
  };
}

@Injectable({
  providedIn: 'root',
})
export class IndexedDbService {
  private readonly DB_PREFIX = 'femtech_zero_knowledge_db_';
  private readonly DB_VERSION = 1;
  private dbPromise: Promise<IDBPDatabase<FemTechDBSchema>> | null = null;
  private currentUserId: string | null = null;

  constructor(
    private readonly cryptoService: CryptoService,
    private readonly authService: AuthService
  ) {}

  private getActiveUserId(): string {
    // Obtiene el UUID de la sesión actual (o 'anonymous' si no hubiera sesión)
    const token = this.authService.getToken();
    if (!token) {
      throw new Error('No hay una sesión activa para acceder a los datos locales.');
    }
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload?.sub ?? 'default';
  }

  private async getDb(): Promise<IDBPDatabase<FemTechDBSchema>> {
    const userId = this.getActiveUserId();

    // Si cambió el usuario en el mismo navegador, cerramos la BD anterior
    if (this.dbPromise && this.currentUserId !== userId) {
      await this.closeCurrentDb();
    }

    if (!this.dbPromise) {
      this.currentUserId = userId;
      const dbName = `${this.DB_PREFIX}${userId}`;

      this.dbPromise = openDB<FemTechDBSchema>(dbName, this.DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('cycles')) {
            const cyclesStore = db.createObjectStore('cycles', { keyPath: 'id' });
            cyclesStore.createIndex('by-startDate', 'startDate');
          }

          if (!db.objectStoreNames.contains('symptoms')) {
            const symptomsStore = db.createObjectStore('symptoms', { keyPath: 'id' });
            symptomsStore.createIndex('by-date', 'date');
          }

          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'key' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async closeCurrentDb(): Promise<void> {
    if (this.dbPromise) {
      const db = await this.dbPromise;
      db.close();
      this.dbPromise = null;
      this.currentUserId = null;
    }
  }

  private generateLocalId(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
  }

  // --- Ciclos ---

  async saveCycle(startDate: string, endDate: string | undefined, data: CycleEntryData): Promise<string> {
    const db = await this.getDb();
    const id = this.generateLocalId();
    const record: CycleRecord = {
      id,
      startDate,
      endDate,
      encryptedData: this.cryptoService.encryptObject(data),
    };
    await db.put('cycles', record);
    return id;
  }

  async getAllCyclesDecrypted(): Promise<CycleRecordDecrypted[]> {
    const db = await this.getDb();
    const records = await db.getAllFromIndex('cycles', 'by-startDate');
    return records.map((rec) => ({
      id: rec.id ?? '',
      startDate: rec.startDate,
      endDate: rec.endDate,
      data: this.cryptoService.decryptObject<CycleEntryData>(rec.encryptedData) ?? {},
    }));
  }

  // --- Síntomas ---

  async saveSymptom(date: string, payload: SymptomEntryData): Promise<string> {
    const db = await this.getDb();
    const id = this.generateLocalId();
    const record: SymptomRecord = {
      id,
      date,
      encryptedPayload: this.cryptoService.encryptObject(payload),
    };
    await db.put('symptoms', record);
    return id;
  }

  async getSymptomsByDateDecrypted(date: string): Promise<SymptomRecordDecrypted[]> {
    const db = await this.getDb();
    const records = await db.getAllFromIndex('symptoms', 'by-date', date);
    return records.map((rec) => ({
      id: rec.id ?? '',
      date: rec.date,
      payload: this.cryptoService.decryptObject<SymptomEntryData>(rec.encryptedPayload) ?? {},
    }));
  }

  async getAllSymptomsDecrypted(): Promise<SymptomRecordDecrypted[]> {
    const db = await this.getDb();
    const records = await db.getAllFromIndex('symptoms', 'by-date');
    return records.map((rec) => ({
      id: rec.id ?? '',
      date: rec.date,
      payload: this.cryptoService.decryptObject<SymptomEntryData>(rec.encryptedPayload) ?? {},
    }));
  }

  // --- Ajustes ---

  async setSetting(key: string, value: string): Promise<void> {
    const db = await this.getDb();
    await db.put('settings', { key, value });
  }

  async getSetting(key: string): Promise<string | undefined> {
    const db = await this.getDb();
    const item = await db.get('settings', key);
    return item?.value;
  }

  // --- EXPORTACIÓN Y BORRADO LOCAL ---

  async exportDecryptedData(): Promise<{
    exportedAt: string;
    cycles: CycleRecordDecrypted[];
    symptoms: SymptomRecordDecrypted[];
  }> {
    const [cycles, symptoms] = await Promise.all([
      this.getAllCyclesDecrypted(),
      this.getAllSymptomsDecrypted(),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      cycles,
      symptoms,
    };
  }

  async clearAllLocalData(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(['cycles', 'symptoms', 'settings'], 'readwrite');
    await Promise.all([
      tx.objectStore('cycles').clear(),
      tx.objectStore('symptoms').clear(),
      tx.objectStore('settings').clear(),
      tx.done,
    ]);
  }
}