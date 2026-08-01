// Versioned, namespaced localStorage layer. Only Wallet-owned keys (prefix
// `uwd:`) are ever read, written, or cleared here. This must never touch
// unrelated site keys such as a host page's theme preference.
const NAMESPACE = 'uwd';
const VERSION = 'v1';
const prefix = `${NAMESPACE}:${VERSION}:`;

const KEYS = {
  preferences: `${prefix}preferences`,
  watchedAddresses: `${prefix}watchedAddresses`,
};

export const defaultPreferences = Object.freeze({
  currency: 'USD',
  hideBalances: false,
  demoMode: true,
});

const safeParse = (raw, fallback) => {
  if (raw == null) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    // Corrupt or incompatible data must be recoverable, never crash the app.
    return fallback;
  }
};

const getStore = (storage) => storage || (typeof window !== 'undefined' ? window.localStorage : null);

export const getPreferences = (storage) => {
  const store = getStore(storage);
  if (!store) return { ...defaultPreferences };
  return { ...defaultPreferences, ...safeParse(store.getItem(KEYS.preferences), {}) };
};

export const setPreferences = (preferences, storage) => {
  const store = getStore(storage);
  if (!store) return;
  store.setItem(KEYS.preferences, JSON.stringify({ ...getPreferences(storage), ...preferences }));
};

export const getWatchedAddresses = (storage) => {
  const store = getStore(storage);
  if (!store) return [];
  const list = safeParse(store.getItem(KEYS.watchedAddresses), []);
  return Array.isArray(list) ? list : [];
};

export const addWatchedAddress = (entry, storage) => {
  const store = getStore(storage);
  if (!store) return [];
  const list = getWatchedAddresses(storage);
  const next = [...list.filter((item) => item.id !== entry.id), entry];
  store.setItem(KEYS.watchedAddresses, JSON.stringify(next));
  return next;
};

export const removeWatchedAddress = (id, storage) => {
  const store = getStore(storage);
  if (!store) return [];
  const next = getWatchedAddresses(storage).filter((item) => item.id !== id);
  store.setItem(KEYS.watchedAddresses, JSON.stringify(next));
  return next;
};

// Removes only keys owned by this dashboard (the `uwd:` prefix). Never
// iterates and deletes unrelated host-page localStorage keys.
export const clearAllDashboardData = (storage) => {
  const store = getStore(storage);
  if (!store) return;
  const ownedKeys = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key && key.startsWith(`${NAMESPACE}:`)) {
      ownedKeys.push(key);
    }
  }
  ownedKeys.forEach((key) => store.removeItem(key));
};

export const storageKeys = KEYS;
