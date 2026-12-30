import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';

@Injectable({
  providedIn: 'root',
})
export class CryptoService {
  private readonly SESSION_KEY_STORAGE = 'femtech_local_secret';
  private activeSecret: string | null = null;

  /**
   * Establece la clave local en memoria (por ejemplo, derivada de un PIN o frase local)
   * y opcionalmente la mantiene en sessionStorage durante la sesión del navegador.
   */
  setEncryptionKey(secret: string, persistInSession = true): void {
    this.activeSecret = secret;
    if (persistInSession) {
      sessionStorage.setItem(this.SESSION_KEY_STORAGE, secret);
    }
  }

  /**
   * Recupera la clave local activa. Si no existe aún, genera una clave aleatoria
   * para la sesión actual para permitir pruebas inmediatas en el MVP.
   */
  getEncryptionKey(): string {
    if (this.activeSecret) {
      return this.activeSecret;
    }

    const stored = sessionStorage.getItem(this.SESSION_KEY_STORAGE);
    if (stored) {
      this.activeSecret = stored;
      return stored;
    }

    const generated = CryptoJS.lib.WordArray.random(32).toString(CryptoJS.enc.Hex);
    this.activeSecret = generated;
    sessionStorage.setItem(this.SESSION_KEY_STORAGE, generated);
    return generated;
  }

  clearEncryptionKey(): void {
    this.activeSecret = null;
    sessionStorage.removeItem(this.SESSION_KEY_STORAGE);
  }

  /**
   * Cifra un texto plano usando AES y devuelve un string cifrado.
   */
  encryptText(plainText: string, customKey?: string): string {
    const key = customKey ?? this.getEncryptionKey();
    return CryptoJS.AES.encrypt(plainText, key).toString();
  }

  /**
   * Descifra un string cifrado con AES y devuelve el texto plano original.
   * Si la clave no coincide o el dato está corrupto, devuelve null.
   */
  decryptText(cipherText: string, customKey?: string): string | null {
    try {
      const key = customKey ?? this.getEncryptionKey();
      const bytes = CryptoJS.AES.decrypt(cipherText, key);
      const decrypted = bytes.toString(CryptoJS.enc.Utf8);
      return decrypted || null;
    } catch {
      return null;
    }
  }

  /**
   * Cifra un objeto JSON completo antes de guardarlo en IndexedDB.
   */
  encryptObject<T>(payload: T, customKey?: string): string {
    const serialized = JSON.stringify(payload);
    return this.encryptText(serialized, customKey);
  }

  /**
   * Descifra un payload cifrado y lo parsea de vuelta a su tipo original.
   */
  decryptObject<T>(cipherText: string, customKey?: string): T | null {
    const plain = this.decryptText(cipherText, customKey);
    if (!plain) {
      return null;
    }
    try {
      return JSON.parse(plain) as T;
    } catch {
      return null;
    }
  }
}