/* PimentaFin - data.js : camada de dados isolada (adaptador de persistência)
 *
 * Modelo por item (incomes, exits, savedQuotes, bills, debts, receivables):
 *   { id: string, updatedAt: ISO string, deletedAt: ISO string | null, ...campos }
 *   deletedAt == null  => ativo
 *   deletedAt != null  => soft delete (tombstone); nunca hard delete
 *
 * Merge por item: maior updatedAt vence; tombstone incluído;
 * array vazio é estado válido; ausência nunca ressuscita item.
 *
 * Adaptador pronto para Firestore: users/{uid}/{colecao}/{id}
 *   com updateDoc parcial e persistentLocalCache multi-aba.
 */
(() => {
  const STORAGE_KEY = 'pimentafin_v2_state';

  const DATA_COLLECTIONS = ['incomes', 'exits', 'savedQuotes', 'bills', 'debts', 'receivables', 'projects', 'cardItems', 'statementItems', 'cardInstallments', 'shoppingList'];

  function uid() {
    return 'id_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function toItem(id, data) {
    return {
      id,
      updatedAt: data && data.updatedAt ? String(data.updatedAt) : nowISO(),
      deletedAt: data && data.deletedAt != null ? data.deletedAt : null,
      ...(data || {}),
    };
  }

  function isActive(item) {
    return item && item.deletedAt == null;
  }

  function parseISO(v) {
    return new Date(v || 0).getTime();
  }

  function newerWins(localItem, remoteItem) {
    const tl = parseISO(localItem && localItem.updatedAt);
    const tr = parseISO(remoteItem && remoteItem.updatedAt);
    if (!localItem) return remoteItem;
    return tr > tl ? remoteItem : localItem;
  }

  function normalizeState(state) {
    if (!state || typeof state !== 'object') return {};
    if (!state.deleted_ids || typeof state.deleted_ids !== 'object') state.deleted_ids = {};
    DATA_COLLECTIONS.forEach((k) => {
      const arr = Array.isArray(state[k]) ? state[k] : [];
      state[k] = arr.map((it) => toItem(it && it.id, it));
    });
    if (Array.isArray(state.debts)) {
      state.debts.forEach((d) => {
        if (!d || typeof d !== 'object') return;
        if (!Array.isArray(d.subItems)) d.subItems = [];
        d.subItems = d.subItems.map((si) => toItem(si && si.id, si));
      });
    }
    return state;
  }

  function loadState(key = STORAGE_KEY) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') return normalizeState(p);
      }
    } catch {}
    return null;
  }

  function saveState(state, key = STORAGE_KEY) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }

  function collectionItems(state, collection) {
    return Array.isArray(state && state[collection]) ? state[collection] : [];
  }

  function activeItems(state, collection) {
    return collectionItems(state, collection).filter(isActive);
  }

  function createItem(state, collection, data) {
    const id = (data && data.id) || uid();
    const arr = collectionItems(state, collection);
    const existing = arr.findIndex((x) => x && x.id === id);
    const item = toItem(id, { ...(data || {}), updatedAt: nowISO(), deletedAt: null });
    if (existing >= 0) arr[existing] = item;
    else arr.push(item);
    return item;
  }

  function updateItem(state, collection, id, patch) {
    const arr = collectionItems(state, collection);
    const item = arr.find((x) => x && x.id === id);
    if (!item) return null;
    Object.assign(item, patch || {}, { updatedAt: nowISO() });
    return item;
  }

  function softDeleteItem(state, collection, id) {
    const arr = collectionItems(state, collection);
    const item = arr.find((x) => x && x.id === id);
    if (!item) return null;
    item.deletedAt = nowISO();
    item.updatedAt = nowISO();
    return item;
  }

  function restoreItem(state, collection, id) {
    const arr = collectionItems(state, collection);
    const item = arr.find((x) => x && x.id === id);
    if (!item) return null;
    item.deletedAt = null;
    item.updatedAt = nowISO();
    return item;
  }

  // Merge por item: maior updatedAt vence; tombstone (deletedAt) respeitado.
  function mergeCollection(localItems, remoteItems) {
    const map = new Map();
    const all = [
      ...(Array.isArray(localItems) ? localItems : []),
      ...(Array.isArray(remoteItems) ? remoteItems : []),
    ];
    all.forEach((it) => {
      if (!it || typeof it !== 'object' || !it.id) return;
      const prev = map.get(it.id);
      if (!prev) {
        map.set(it.id, { ...it });
      } else {
        map.set(it.id, newerWins(prev, it));
      }
    });
    return Array.from(map.values());
  }

  function mergeDebtsSubItems(localDebts, remoteDebts) {
    const byId = new Map();
    [...(Array.isArray(localDebts) ? localDebts : []), ...(Array.isArray(remoteDebts) ? remoteDebts : [])].forEach((d) => {
      if (!d || !d.id) return;
      const prev = byId.get(d.id);
      const winner = newerWins(prev, { ...d });
      const merged = prev ? { ...prev, ...winner } : { ...winner };
      merged.subItems = [...((prev && prev.subItems) || []), ...(Array.isArray(d.subItems) ? d.subItems : [])].map((si) => ({ ...si }));
      byId.set(d.id, merged);
    });
    byId.forEach((d) => {
      const subMap = new Map();
      d.subItems.forEach((si) => {
        if (!si || !si.id) return;
        const prev = subMap.get(si.id);
        subMap.set(si.id, prev ? newerWins(prev, si) : { ...si });
      });
      d.subItems = Array.from(subMap.values());
    });
    return Array.from(byId.values());
  }

  function mergeState(localState, remoteState) {
    const merged = { ...(localState || {}) };
    DATA_COLLECTIONS.forEach((k) => {
      merged[k] = mergeCollection(localState && localState[k], remoteState && remoteState[k]);
    });
    if (localState?.debts || remoteState?.debts) {
      merged.debts = mergeDebtsSubItems(localState.debts, remoteState.debts);
    }
    merged.deleted_ids = merged.deleted_ids || {};
    merged.updatedAt = nowISO();
    return normalizeState(merged);
  }

  // Seed/import a partir de backup JSON atual (adaptador de persistência).
  function seedFromBackup(json) {
    if (!json || typeof json !== 'object') return null;
    return normalizeState(json);
  }

  // =========================================================================
  // Adaptador Firestore (pronto para plugar)
  //   users/{uid}/{colecao}/{id}  com updateDoc parcial
  //   persistentLocalCache multi-aba
  // =========================================================================
  const FirestoreAdapter = {
    enabled: false,
    uid: null,
    db: null, // instância Firestore setada externamente

    docPath(collection, id) {
      return `users/${this.uid}/${collection}/${id}`;
    },

    async getDoc(collection, id) {
      if (!this.db || !this.enabled) return null;
      try {
        const doc = await this.db.collection(this.docPath(collection, id)).get();
        return doc.exists ? { id: doc.id, ...doc.data() } : null;
      } catch { return null; }
    },

    async setDoc(collection, id, data) {
      if (!this.db || !this.enabled) return false;
      try {
        const payload = { ...data, updatedAt: nowISO() };
        await this.db.collection(this.docPath(collection, id)).set(payload, { merge: true });
        return true;
      } catch { return false; }
    },

    async softDeleteDoc(collection, id) {
      return this.setDoc(collection, id, { deletedAt: nowISO(), updatedAt: nowISO() });
    },

    async onCollectionChange(collection, callback) {
      if (!this.db || !this.enabled) return () => {};
      try {
        const unsub = this.db.collection(this.docPath(collection, '*')).onSnapshot((snap) => {
          const items = [];
          snap.forEach((doc) => items.push({ id: doc.id, ...doc.data() }));
          callback(items);
        });
        return unsub;
      } catch { return () => {}; }
    },
  };

  window.PF = window.PF || {};
  PF.data = {
    STORAGE_KEY,
    DATA_COLLECTIONS,
    uid,
    nowISO,
    toItem,
    isActive,
    loadState,
    saveState,
    normalizeState,
    createItem,
    updateItem,
    softDeleteItem,
    restoreItem,
    mergeCollection,
    mergeState,
    activeItems,
    collectionItems,
    seedFromBackup,
    FirestoreAdapter,
  };
})();
