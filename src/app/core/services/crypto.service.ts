import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';

@Injectable({
  providedIn: 'root',
})
export class CryptoService {
  private derivedKey: string | null = null;
  private readonly KEY_SESSION_STORAGE = 'femtech_derived_key';

  /**
   * Deriva una clave AES-256 estable a partir del secreto (contraseña o PIN)
   * y del UUID del usuario (sal). No se envía nunca al servidor.
   */
  deriveAndSetKey(secret: string, userId: string): void {
    const salt = CryptoJS.SHA256(`femtech-salt:${userId}`).toString();
    const key = CryptoJS.PBKDF2(secret, salt, {
      keySize: 256 / 32,
      iterations: 10000,
    }).toString();

    this.derivedKey = key;
    // Opcional: permite recargar la pestaña (F5) sin perder la clave en esa misma pestaña
    sessionStorage.setItem(this.KEY_SESSION_STORAGE, key);
  }

  getActiveKey(): string {
    if (!this.derivedKey) {
      this.derivedKey = sessionStorage.getItem(this.KEY_SESSION_STORAGE);
    }
    if (!this.derivedKey) {
      throw new Error('No hay clave de cifrado activa en memoria.');
    }
    return this.derivedKey;
  }

  clearKey(): void {
    this.derivedKey = null;
    sessionStorage.removeItem(this.KEY_SESSION_STORAGE);
  }

  encrypt(data: unknown): string {
    const key = this.getActiveKey();
    const json = JSON.stringify(data);
    return CryptoJS.AES.encrypt(json, key).toString();
  }

  decrypt<T>(ciphertext: string): T {
    const key = this.getActiveKey();
    const bytes = CryptoJS.AES.decrypt(ciphertext, key);
    const decryptedJson = bytes.toString(CryptoJS.enc.Utf8);
    if (!decryptedJson) {
      throw new Error('No se pudo descifrar el registro (clave incorrecta o datos dañados).');
    }
    return JSON.parse(decryptedJson) as T;
  }

  encryptObject(data: unknown): string {
    return this.encrypt(data);
  }

  decryptObject<T>(ciphertext: string): T {
    return this.decrypt<T>(ciphertext);
  }
}