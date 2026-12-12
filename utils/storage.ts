import { CelestialObject, QualityTier, ScaleMode, SimulationConfig } from '../types';

const PREFS_KEY = 'bhs_user_prefs_v1';
const PREFS_SCHEMA_VERSION = 1;

export interface PersistedPreferences {
  version: number;
  scaleMode: ScaleMode;
  qualityTier: QualityTier;
  showGrid: boolean;
  showLensing: boolean;
  showReferenceRings: boolean;
  showLabels: boolean;
  showDopplerDisk: boolean;
  showVelocityVectors: boolean;
  enableTimeDilation: boolean;
  deepSkyExposure: number;
  galaxyRotationSpeed: number;
}

export const loadUserPreferences = (): Partial<SimulationConfig> => {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
    if (parsed.version !== PREFS_SCHEMA_VERSION) return {};
    const { version: _v, ...rest } = parsed;
    return rest;
  } catch {
    return {};
  }
};

export const saveUserPreferences = (config: SimulationConfig): void => {
  try {
    const payload: PersistedPreferences = {
      version: PREFS_SCHEMA_VERSION,
      scaleMode: config.scaleMode,
      qualityTier: config.qualityTier,
      showGrid: config.showGrid,
      showLensing: config.showLensing,
      showReferenceRings: config.showReferenceRings,
      showLabels: config.showLabels,
      showDopplerDisk: config.showDopplerDisk,
      showVelocityVectors: config.showVelocityVectors,
      enableTimeDilation: config.enableTimeDilation,
      deepSkyExposure: config.deepSkyExposure,
      galaxyRotationSpeed: config.galaxyRotationSpeed,
    };
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private-browsing errors cleanly
  }
};

// --- IndexedDB for Custom Scenarios & AI Response LRU Cache ---
const DB_NAME = 'bhs_observatory_cache_v1';
const DB_VERSION = 1;
const STORE_SCENARIOS = 'scenarios';
const STORE_AI_CACHE = 'ai_cache';
const AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const AI_CACHE_MAX_ENTRIES = 50;

export interface SavedCustomScenario {
  id: string;
  name: string;
  savedAt: number;
  blackHoleMass: number;
  centralBlackHoleName: string;
  objects: Array<Omit<CelestialObject, 'trail'>>;
}

interface AiCacheEntry {
  key: string;
  answer: string;
  createdAt: number;
  lastAccessed: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

const openCacheDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SCENARIOS)) {
          db.createObjectStore(STORE_SCENARIOS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_AI_CACHE)) {
          db.createObjectStore(STORE_AI_CACHE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
};

export const saveCustomScenario = async (
  name: string,
  blackHoleMass: number,
  centralBlackHoleName: string,
  objects: CelestialObject[]
): Promise<SavedCustomScenario | null> => {
  const db = await openCacheDb();
  if (!db) return null;

  const entry: SavedCustomScenario = {
    id: `custom-${Date.now()}`,
    name: name.trim() || `Observatory Snapshot`,
    savedAt: Date.now(),
    blackHoleMass,
    centralBlackHoleName,
    objects: objects.map(({ trail: _t, ...rest }) => ({
      ...rest,
      pos: { ...rest.pos },
      vel: { ...rest.vel },
    })),
  };

  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_SCENARIOS, 'readwrite');
      tx.objectStore(STORE_SCENARIOS).put(entry);
      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const listCustomScenarios = async (): Promise<SavedCustomScenario[]> => {
  const db = await openCacheDb();
  if (!db) return [];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_SCENARIOS, 'readonly');
      const req = tx.objectStore(STORE_SCENARIOS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedCustomScenario[]) || [];
        rows.sort((a, b) => b.savedAt - a.savedAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
};

export const deleteCustomScenario = async (id: string): Promise<void> => {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_SCENARIOS, 'readwrite');
      tx.objectStore(STORE_SCENARIOS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

const normalizeAiKey = (prompt: string, blackHoleMass: number): string => {
  const massBucket = Math.round(blackHoleMass / 5) * 5;
  return `${massBucket}::${prompt.trim().toLowerCase().replace(/\s+/g, ' ')}`;
};

export const getCachedAiResponse = async (
  prompt: string,
  blackHoleMass: number
): Promise<string | null> => {
  const db = await openCacheDb();
  if (!db) return null;
  const key = normalizeAiKey(prompt, blackHoleMass);

  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_AI_CACHE, 'readwrite');
      const store = tx.objectStore(STORE_AI_CACHE);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result as AiCacheEntry | undefined;
        if (!entry) return resolve(null);
        if (Date.now() - entry.createdAt > AI_CACHE_TTL_MS) {
          store.delete(key);
          return resolve(null);
        }
        // Refresh LRU timestamp
        entry.lastAccessed = Date.now();
        store.put(entry);
        resolve(entry.answer);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const setCachedAiResponse = async (
  prompt: string,
  blackHoleMass: number,
  answer: string
): Promise<void> => {
  const db = await openCacheDb();
  if (!db) return;
  const key = normalizeAiKey(prompt, blackHoleMass);
  const now = Date.now();

  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_AI_CACHE, 'readwrite');
      const store = tx.objectStore(STORE_AI_CACHE);
      store.put({ key, answer, createdAt: now, lastAccessed: now } satisfies AiCacheEntry);

      // Enforce LRU capacity limit
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const entries = (allReq.result as AiCacheEntry[]) || [];
        if (entries.length > AI_CACHE_MAX_ENTRIES) {
          entries.sort((a, b) => a.lastAccessed - b.lastAccessed);
          const toEvict = entries.slice(0, entries.length - AI_CACHE_MAX_ENTRIES);
          toEvict.forEach(item => store.delete(item.key));
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};
