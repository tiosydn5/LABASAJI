/**
 * LabaSaji IndexedDB Wrapper (LabaSajiDB v1)
 * Local-first persistent storage with 6 object stores.
 */

export const DB_NAME = 'LabaSajiDB';
export const DB_VERSION = 1;

export const STORE_NAMES = [
  'settings',
  'ingredients',
  'subRecipes',
  'menus',
  'transactions',
  'expenses',
];

export const DEFAULT_SETTINGS = {
  id: 'main',
  businessName: 'Usaha Kuliner Anda',
  phone: '6281234567890',
  presetId: null,
  startedEmpty: false,
  channels: [
    { key: 'offline', label: 'Offline', commissionPercent: 0, fixedFee: 0 },
    { key: 'gofood', label: 'GoFood', commissionPercent: 20, fixedFee: 1000 },
    { key: 'grabfood', label: 'GrabFood', commissionPercent: 20, fixedFee: 0 },
    { key: 'shopeefood', label: 'ShopeeFood', commissionPercent: 20, fixedFee: 0 },
  ],
  envelopes: {
    modal: 50,
    owner: 30,
    emergency: 20,
  },
  fixedCostsMonthly: 3500000,
  targetProfitMonthly: 7500000,
  targetProfitDaily: null,
  openDaysMonthly: 25,
  pinHash: null,
  lastBackupAt: null,
  updatedAt: new Date().toISOString(),
};

let dbInstance = null;

function validateStore(storeName) {
  if (!STORE_NAMES.includes(storeName)) {
    throw new Error(`Object store tidak dikenal: ${storeName}`);
  }
}

/**
 * Initialize or return cached IDBDatabase instance.
 */
export function initDB() {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Browser ini tidak mendukung IndexedDB.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      STORE_NAMES.forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      });
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject(event.target.error || new Error('Gagal membuka IndexedDB.'));
    };
  });
}

/**
 * Get all records from an object store.
 */
export async function getAll(storeName) {
  validateStore(storeName);
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Get a single record by its ID.
 */
export async function getById(storeName, id) {
  validateStore(storeName);
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Insert or update a single record.
 */
export async function put(storeName, data) {
  validateStore(storeName);
  if (!data || typeof data !== 'object' || !data.id) {
    throw new Error(`Data untuk store "${storeName}" wajib memiliki properti "id".`);
  }
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(data);
    req.onsuccess = () => resolve(data);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Insert or update multiple records atomically.
 */
export async function bulkPut(storeName, items) {
  validateStore(storeName);
  if (!Array.isArray(items)) {
    throw new Error('bulkPut membutuhkan array items.');
  }
  if (items.length === 0) return [];
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    items.forEach((item) => {
      if (item && typeof item === 'object' && item.id) {
        store.put(item);
      }
    });
    tx.oncomplete = () => resolve(items);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaksi bulkPut dibatalkan.'));
  });
}

/**
 * Delete a single record by ID.
 */
export async function deleteById(storeName, id) {
  validateStore(storeName);
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Clear all records from a single object store.
 */
export async function clearStore(storeName) {
  validateStore(storeName);
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Clear all 6 object stores.
 */
export async function clearAllData() {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAMES, 'readwrite');
    STORE_NAMES.forEach((name) => {
      tx.objectStore(name).clear();
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Safely clear demo/business operational stores (ingredients, subRecipes, menus, transactions, expenses)
 * so the user can start fresh with their own culinary business.
 * Preserves localStorage Pro License, QRIS image, PIN hash, channel fees, and envelope ratios.
 */
export async function clearDemoBusinessData() {
  const currentSettings = await getSettings();
  const db = await initDB();
  const dataStores = ['ingredients', 'subRecipes', 'menus', 'transactions', 'expenses'];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(dataStores, 'readwrite');
    dataStores.forEach((name) => {
      tx.objectStore(name).clear();
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
  await put('settings', {
    ...currentSettings,
    businessName: 'Usaha Kuliner Anda',
    activePreset: null,
    startedEmpty: true,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

/**
 * Export entire database as a serializable JSON object.
 */
export async function exportAllJSON() {
  const payload = {
    app: 'LabaSaji',
    version: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data: {},
  };

  for (const storeName of STORE_NAMES) {
    payload.data[storeName] = await getAll(storeName);
  }

  return payload;
}

/**
 * Validate and import a JSON backup object, replacing existing data.
 */
export async function importAllJSON(jsonData) {
  if (!jsonData || typeof jsonData !== 'object' || Array.isArray(jsonData)) {
    throw new Error('Format file backup tidak valid (bukan objek JSON).');
  }

  if (jsonData.app && jsonData.app !== 'LabaSaji') {
    throw new Error('File JSON ini bukan backup resmi LabaSaji.');
  }

  const dataBlock = jsonData.data && typeof jsonData.data === 'object' && !Array.isArray(jsonData.data)
    ? jsonData.data
    : jsonData;

  const presentStores = STORE_NAMES.filter((name) => name in dataBlock);
  if (presentStores.length === 0) {
    throw new Error('File JSON tidak berisi struktur data LabaSaji yang valid.');
  }

  // Strictly validate every present store before touching IndexedDB
  for (const storeName of presentStores) {
    const list = dataBlock[storeName];
    if (!Array.isArray(list)) {
      throw new Error(`Struktur store "${storeName}" korup (harus berupa array).`);
    }
    for (let i = 0; i < list.length; i += 1) {
      const rec = list[i];
      if (!rec || typeof rec !== 'object' || Array.isArray(rec) || typeof rec.id !== 'string' || !rec.id.trim()) {
        throw new Error(`Data korup ditemukan pada "${storeName}" baris ke-${i + 1} (ID tidak valid).`);
      }
    }
  }

  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAMES, 'readwrite');

    STORE_NAMES.forEach((storeName) => {
      const store = tx.objectStore(storeName);
      store.clear();
      const records = Array.isArray(dataBlock[storeName]) ? dataBlock[storeName] : [];
      records.forEach((record) => {
        store.put(record);
      });
    });

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('Gagal mengimpor data ke IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('Proses impor data dibatalkan.'));
  });
}

/**
 * Get main settings merged with defaults.
 */
export async function getSettings() {
  const stored = await getById('settings', 'main');
  if (!stored) {
    return {
      ...DEFAULT_SETTINGS,
      channels: DEFAULT_SETTINGS.channels.map((c) => ({ ...c })),
      envelopes: { ...DEFAULT_SETTINGS.envelopes },
    };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    channels: Array.isArray(stored.channels) && stored.channels.length
      ? stored.channels
      : DEFAULT_SETTINGS.channels.map((c) => ({ ...c })),
    envelopes: {
      ...DEFAULT_SETTINGS.envelopes,
      ...(stored.envelopes || {}),
    },
  };
}

/**
 * Safely request persistent local storage so the browser avoids auto-evicting IndexedDB data.
 */
export async function ensurePersistentStorage() {
  try {
    if (!navigator.storage || typeof navigator.storage.persisted !== 'function') {
      return { supported: false, persisted: false };
    }
    let persisted = await navigator.storage.persisted();
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
    return { supported: true, persisted: Boolean(persisted) };
  } catch {
    return { supported: false, persisted: false };
  }
}

/**
 * Check current storage persistence status without prompting.
 */
export async function getStoragePersistenceStatus() {
  try {
    if (!navigator.storage || typeof navigator.storage.persisted !== 'function') {
      return { supported: false, persisted: false };
    }
    const persisted = await navigator.storage.persisted();
    return { supported: true, persisted: Boolean(persisted) };
  } catch {
    return { supported: false, persisted: false };
  }
}

/**
 * Export backup JSON via Web Share API File (to WA / Google Drive on mobile) or standard download fallback.
 * Updates settings.lastBackupAt upon success.
 */
export async function shareOrDownloadBackupJSON({ preferShare = true } = {}) {
  const payload = await exportAllJSON();
  const jsonText = JSON.stringify(payload, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `labasaji-backup-${dateStamp}.json`;
  const blob = new Blob([jsonText], { type: 'application/json' });

  let method = 'download';

  if (preferShare && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Backup Data LabaSaji',
          text: `Cadangan data LabaSaji (${dateStamp}). Simpan ke chat WhatsApp sendiri atau Google Drive agar aman.`,
        });
        method = 'share';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { ok: false, cancelled: true, filename };
      }
      // Fall back to standard download if share fails for any other reason
      method = 'download';
    }
  }

  if (method === 'download') {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const currentSettings = await getSettings();
  const nowIso = new Date().toISOString();
  await put('settings', {
    ...currentSettings,
    lastBackupAt: nowIso,
    updatedAt: nowIso,
  });

  return { ok: true, method, filename, backedUpAt: nowIso };
}
