// Node-safe deterministic browser global shims initialized before service imports.
const store = new Map<string, string>();

const memoryStorage: Storage = {
  get length() {
    return store.size;
  },
  clear() {
    store.clear();
  },
  getItem(key: string) {
    return store.has(key) ? store.get(key)! : null;
  },
  key(index: number) {
    return Array.from(store.keys())[index] ?? null;
  },
  removeItem(key: string) {
    store.delete(key);
  },
  setItem(key: string, value: string) {
    store.set(String(key), String(value));
  }
};

const g = globalThis as any;
if (!g.window) {
  g.window = {
    localStorage: memoryStorage,
    location: { search: '', href: 'http://localhost:3000/' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
} else if (!g.window.localStorage) {
  g.window.localStorage = memoryStorage;
}

if (!g.localStorage) {
  g.localStorage = g.window.localStorage;
}

export const resetTestEnvironment = () => {
  store.clear();
  delete g.window.electron;
  delete g.window.__TAURI_INTERNALS__;
  delete g.window.__TAURI_RESUME_REBOOT__;
  g.window.location.search = '';
};
