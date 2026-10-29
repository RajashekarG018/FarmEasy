/**
 * Local scan history store.
 *
 * FarmEasy has NO accounts (auth fully removed). Scan history therefore lives
 * entirely on the farmer's device:
 *  - the scan image is copied into the app's private documents directory
 *  - metadata is stored in a local SQLite database (expo-sqlite)
 *  - nothing is uploaded anywhere; "Clear history" deletes images + rows
 */

import * as SQLite from 'expo-sqlite';
// SDK 54 (expo-file-system v58): the legacy copyAsync/makeDirectoryAsync API
// lives in the 'expo-file-system/legacy' entrypoint.
import * as FileSystem from 'expo-file-system/legacy';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface ScanRecord {
  id: string;
  created_at: string;
  crop: string;
  disease: string;
  disease_slug: string;
  confidence: number;
  confidence_level: string;
  advice: string | null;
  verdict: string | null;
  verdict_message: string | null;
  image_path: string | null;
}

const SCANS_DIR = `${FileSystem.documentDirectory ?? ''}scans`;

async function openDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('farmeasy.db').then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS scans (
          id               TEXT PRIMARY KEY NOT NULL,
          created_at       TEXT NOT NULL,
          crop             TEXT NOT NULL,
          disease          TEXT NOT NULL,
          disease_slug     TEXT NOT NULL DEFAULT '',
          confidence       REAL NOT NULL,
          confidence_level TEXT NOT NULL DEFAULT '',
          advice           TEXT,
          verdict          TEXT,
          verdict_message  TEXT,
          image_path       TEXT
        );
        CREATE INDEX IF NOT EXISTS scans_created_at_idx ON scans (created_at DESC);
      `);
      return db;
    });
  }
  return dbPromise;
}

function newId(): string {
  return `scan_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Copy the picked photo into the app's private folder so it survives cache clears. */
async function persistImage(uri: string, id: string): Promise<string | null> {
  try {
    if (!uri) return null;
    await FileSystem.makeDirectoryAsync(SCANS_DIR, { intermediates: true }).catch(() => {});
    const ext = uri.split('.').pop()?.toLowerCase();
    const safeExt = ext && ext.length <= 5 ? ext : 'jpg';
    const dest = `${SCANS_DIR}/${id}.${safeExt}`;
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch (err) {
    console.warn('history: could not persist image', err);
    return null;
  }
}

export async function insertScan(entry: {
  crop: string;
  disease: string;
  disease_slug: string;
  confidence: number;
  confidence_level: string;
  advice?: string | null;
  verdict?: string | null;
  verdict_message?: string | null;
  imageUri: string;
}): Promise<ScanRecord | null> {
  try {
    const db = await openDb();
    const id = newId();
    const image_path = await persistImage(entry.imageUri, id);
    const created_at = new Date().toISOString();

    await db.runAsync(
      `INSERT INTO scans
       (id, created_at, crop, disease, disease_slug, confidence, confidence_level,
        advice, verdict, verdict_message, image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      created_at,
      entry.crop,
      entry.disease,
      entry.disease_slug,
      entry.confidence,
      entry.confidence_level,
      entry.advice ?? null,
      entry.verdict ?? null,
      entry.verdict_message ?? null,
      image_path,
    );
    return {
      id,
      created_at,
      crop: entry.crop,
      disease: entry.disease,
      disease_slug: entry.disease_slug,
      confidence: entry.confidence,
      confidence_level: entry.confidence_level,
      advice: entry.advice ?? null,
      verdict: entry.verdict ?? null,
      verdict_message: entry.verdict_message ?? null,
      image_path,
    };
  } catch (err) {
    console.warn('history: insert failed', err);
    return null;
  }
}

export async function listScans(): Promise<ScanRecord[]> {
  try {
    const db = await openDb();
    return await db.getAllAsync<ScanRecord>(
      'SELECT * FROM scans ORDER BY created_at DESC LIMIT 200'
    );
  } catch (err) {
    console.warn('history: list failed', err);
    return [];
  }
}

export async function getScan(id: string): Promise<ScanRecord | null> {
  try {
    const db = await openDb();
    return (await db.getFirstAsync<ScanRecord>(
      'SELECT * FROM scans WHERE id = ?',
      id
    )) ?? null;
  } catch (err) {
    console.warn('history: get failed', err);
    return null;
  }
}

async function deleteImageFile(path: string | null) {
  if (!path) return;
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists) await FileSystem.deleteAsync(path, { idempotent: true });
  } catch {
    // best-effort cleanup
  }
}

export async function deleteScan(id: string): Promise<void> {
  try {
    const db = await openDb();
    const row = await getScan(id);
    if (row) await deleteImageFile(row.image_path);
    await db.runAsync('DELETE FROM scans WHERE id = ?', id);
  } catch (err) {
    console.warn('history: delete failed', err);
  }
}

export async function clearScans(): Promise<void> {
  try {
    const db = await openDb();
    const rows = await listScans();
    await Promise.all(rows.map((r) => deleteImageFile(r.image_path)));
    await db.runAsync('DELETE FROM scans');
  } catch (err) {
    console.warn('history: clear failed', err);
  }
}

export type { ScanRecord };
