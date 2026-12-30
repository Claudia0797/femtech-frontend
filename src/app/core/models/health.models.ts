export type UserRole = 'USER' | 'ADMIN';

export interface AuthSession {
  accessToken: string;
  userId?: string;
  role: UserRole;
  email?: string;
  expiresAt?: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
}

export interface RegisterResponse {
  message: string;
  userId: string;
}

export type FlowIntensity = 'none' | 'light' | 'medium' | 'heavy';

export interface CycleEntryData {
  notes?: string;
  phaseLabel?: string;
}

export interface CycleRecordDecrypted {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  data: CycleEntryData;
}

export interface SymptomEntryData {
  flowIntensity?: FlowIntensity;
  symptoms?: string[];
  mood?: string;
  severity?: number; // 1 a 5, opcional
  notes?: string;
}

export interface SymptomRecordDecrypted {
  id: string;
  date: string; // YYYY-MM-DD
  payload: SymptomEntryData;
}

export interface PrivacyExportPayload {
  exportedAt: string;
  cycles: CycleRecordDecrypted[];
  symptoms: SymptomRecordDecrypted[];
}

export interface LocalPreferences {
  highContrast?: boolean;
  hideFertilityAlerts?: boolean;
  localPinConfigured?: boolean;
}