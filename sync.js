/* PimentaFin - sync.js : sincronização Firestore (Firebase) + merge seguro
 *
 * Fonte única de verdade: site/. Cada item = 1 doc Firestore em users/{uid}/{colecao}/{id}
 * com id, updatedAt, deletedAt (soft delete). Merge por item: maior updatedAt vence;
 * tombstone (deletedAt) respeitado; array vazio é estado válido; ausência nunca ressuscita.
 * Contratos públicos preservados: PF.sync.status / now() / forceSync() / clearLocalCache().
 */
(() => {
  const DEBOUNCE_MS = 1200;
  const STORAGE_KEY = 'pimentafin_v2_state';
  const COLLECTIONS = ['incomes', 'exits', 'savedQuotes', 'bills', 'debts', 'receivables'];

  let status = 'Sincronizado';
  let debounceTimer = null;
  let lastPayload = null;
  let syncRev = 0;
  let isApplyingRemote = false;

  const statusEl = document.getElementById('sync-status');
  const revEl = document.getElementById('sync-rev');

  function bumpRev() {
    syncRev++;
    if (revEl) revEl.textContent = '#' + syncRev;
  }

  function setStatus(s) {
    status = s;
    if (!statusEl) return;
    statusEl.textContent = s;
    const base = 'px-2 py-1 rounded text-[10px] font-medium border';
    statusEl.className = base + (
      s === 'Salvando'
        ? ' bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
        : s === 'Offline'
          ? ' bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
          : ' bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
    );
  }

  function readLocalState() {
    if (PF.data && PF.data.loadState) return PF.data.normalizeState(PF.data.loadState() || {});
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
  }

  // Pull: ler todos os docs de cada coleção no Firestore (users/{uid}/{colecao})
  async function pullFromFirestore() {
    if (!PF.firebase) {
      setStatus('Offline');
      return null;
    }
    try {
      await PF.firebase.ready;
    } catch {
      setStatus('Offline');
      return null;
    }
    if (!PF.firebase.db || !PF.firebase.uid) {
      setStatus('Offline');
      return null;
    }
    const remote = {};
    for (const c of COLLECTIONS) {
      try {
        const snap = await PF.firebase.db.collection(PF.firebase.collectionPath(c)).get();
        remote[c] = snap.docs.map((d) => {
          const data = d.data() || {};
          return { id: d.id, ...data };
        });
      } catch (e) { console.warn('[PimentaFin/sync] leitura falhou em ' + c + ':', e.code || e.message); remote[c] = []; }
    }
    return remote;
  }

  // Push: gravar cada item como documento (merge parcial) no Firestore
  async function pushToFirestore(state) {
    if (!PF.firebase) {
      setStatus('Offline');
      return false;
    }
    try {
      await PF.firebase.ready;
    } catch {
      setStatus('Offline');
      return false;
    }
    if (!PF.firebase.db || !PF.firebase.uid) {
      setStatus('Offline');
      return false;
    }
    try {
      await Promise.all(COLLECTIONS.map(async (c) => {
        const arr = Array.isArray(state[c]) ? state[c] : [];
        await Promise.all(arr.map((item) => {
          if (!item || !item.id) return Promise.resolve();
          const ref = PF.firebase.db.collection(PF.firebase.collectionPath(c)).doc(item.id);
          return ref.set(item, { merge: true });
        }));
      }));
      return true;
    } catch (e) { console.warn('[PimentaFin/sync] gravação falhou:', e.code || e.message); setStatus('Offline'); return false; }
  }

  function schedulePush(payloadObj) {
    lastPayload = PF.data ? PF.data.normalizeState(payloadObj) : payloadObj;
    setStatus('Salvando');
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const ok = await pushToFirestore(lastPayload);
      setStatus(ok ? 'Sincronizado' : 'Offline');
      if (ok) bumpRev();
      debounceTimer = null;
    }, DEBOUNCE_MS);
  }

  function watchLocal() {
    let current = localStorage.getItem(STORAGE_KEY);
    setInterval(() => {
      if (isApplyingRemote) return;
      try {
        const next = localStorage.getItem(STORAGE_KEY);
        if (next !== current) {
          current = next;
          if (next) {
            try { schedulePush(JSON.parse(next)); } catch {}
          }
        }
      } catch {}
    }, 1000);
  }

  async function pullAndMerge() {
    const localState = readLocalState();
    const remote = await pullFromFirestore();

    // Normalizar remote para o formato {colecao: [itens com id/updatedAt/deletedAt]}
    const remoteState = {};
    COLLECTIONS.forEach((c) => {
      remoteState[c] = Array.isArray(remote && remote[c]) ? remote[c] : [];
    });

    // Merge por item: maior updatedAt vence; tombstone (deletedAt) respeitado;
    // array vazio é estado válido; ausência nunca ressuscita item.
    const merged = PF.data.mergeState(localState, remoteState);
    if (!merged) return;

    const mergedStr = JSON.stringify(merged);
    const localStr = JSON.stringify(localState || {});
    if (mergedStr !== localStr) {
      isApplyingRemote = true;
      try {
        localStorage.setItem(STORAGE_KEY, mergedStr);
        if (window.PF) {
          if (window.PF.state) Object.assign(window.PF.state, merged);
          if (typeof PF.render === 'function') PF.render();
        }
      } catch {}
      isApplyingRemote = false;
    }

    lastPayload = merged;
    const ok = await pushToFirestore(merged);
    setStatus(ok ? 'Sincronizado' : 'Offline');
    if (ok) bumpRev();
  }

  function flushOnExit() {
    const merged = PF.data.mergeState(readLocalState(), {});
    if (!merged) return;
    lastPayload = merged;
    pushToFirestore(merged);
  }

  async function initSync() {
    try {
      await pullAndMerge();
    } catch {}
    watchLocal();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (debounceTimer) clearTimeout(debounceTimer);
        flushOnExit();
      } else {
        pullAndMerge();
      }
    });

    window.addEventListener('pagehide', () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      flushOnExit();
    });

    window.addEventListener('focus', () => {
      pullAndMerge();
    });
  }

  window.PF = window.PF || {};
  PF.sync = {
    get status() { return status; },
    now: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      setStatus('Salvando');
      const merged = PF.data.mergeState(readLocalState(), {});
      if (window.PF && window.PF.state) Object.assign(window.PF.state, merged);
      const ok = await pushToFirestore(merged);
      setStatus(ok ? 'Sincronizado' : 'Offline');
      if (ok) bumpRev();
      return ok;
    },
    forceSync: async () => {
      setStatus('Salvando');
      await pullAndMerge();
      setStatus('Sincronizado');
    },
    clearLocalCache: async () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      setStatus('Sincronizado');
      if (window.PF && typeof PF.render === 'function') PF.render();
    }
  };

  const fbReady = (PF.firebase && PF.firebase.ready) || Promise.resolve();
  const safeInitSync = () => { try { initSync(); } catch (e) { console.warn('[PimentaFin/sync] initSync falhou:', e); } };
  const origInit = PF.init;
  if (typeof origInit === 'function') {
    PF.init = function () {
      origInit();
      fbReady.then(safeInitSync).catch(safeInitSync);
    };
  } else {
    fbReady.then(safeInitSync).catch(safeInitSync);
  }
})();
