import type { SavedCreation } from '../types';

const DB_NAME = 'snaptogether_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'creations';
const FAV_KEY = 'snaptogether_favorite_filters';
const PROFILE_NAME_KEY = 'snaptogether_display_name';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCreationLocal(creation: SavedCreation): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(creation);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
  }
}

export async function listCreationsLocal(): Promise<SavedCreation[]> {
  try {
    const db = await openDb();
    const items = await new Promise<SavedCreation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as SavedCreation[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  } catch {
    return [];
  }
}

export async function getCreationLocal(id: string): Promise<SavedCreation | undefined> {
  try {
    const db = await openDb();
    return await new Promise<SavedCreation | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as SavedCreation | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function deleteCreationLocal(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB delete failed:', err);
  }
}

export function loadFavoriteFilters(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return ['korean-studio', 'pink-dream', 'kodak', 'lavender-dream'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return ['korean-studio', 'pink-dream'];
  }
}

export function saveFavoriteFilters(ids: string[]): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function loadDisplayName(): string {
  try {
    return localStorage.getItem(PROFILE_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveDisplayName(name: string): void {
  try {
    localStorage.setItem(PROFILE_NAME_KEY, name.trim());
  } catch {
    // ignore
  }
}
