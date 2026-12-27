/* PimentaFin - sync.js : sincronizacao Supabase + merge seguro + localStorage */
(() => {
  const SUPABASE_URL = 'https://toieynyfhwzyxvitleja.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_JTSwt7iqz8HpkCwEKCEXDg_Ykztnei0';
  const TABLE = 'pimentafin_state';
  const ROW_ID = 'augusto_pimentafin';
  const DEBOUNCE_MS = 1200;
  const STORAGE_KEY = 'pimentafin_v2_state';

  let status = 'Sincronizado';
  let debounceTimer = null;
  let lastPayload = null;
  let isApplyingRemote = false;

  const statusEl = document.getElementById('sync-status');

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

  function hdrs(extra) {
    return Object.assign({
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + SUPABASE_KEY,
      Accept: 'application/json'
    }, extra || {});
  }

  function readLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function itemKey(item, keyName) {
    if (!item || typeof item !== 'object') return String(item);
    if (keyName === 'savedQuotes') {
      const cliente = String(item.client || item.cliente || '').trim().toLowerCase();
      const projeto = String(item.project || item.projeto || item.title || '').trim().toLowerCase();
      const data = String(item.date || item.data || '').trim();
      const total = String(item.total ?? item.valor ?? '');
      if (cliente || projeto || total) return `quote:${cliente}|${projeto}|${data}|${total}`;
    }
    return item.id || item.uid || item.codigo || JSON.stringify(item);
  }

  function mergeArraysByKey(a, b, keyName) {
    const arrA = Array.isArray(a) ? a : [];
    const arrB = Array.isArray(b) ? b : [];
    const map = new Map();
    const put = (item) => {
      if (!item || typeof item !== 'object') return;
      const key = itemKey(item, keyName);
      if (!map.has(key)) {
        map.set(key, item);
      } else {
        const prev = map.get(key);
        const tPrev = new Date(prev.updatedAt || prev.updated_at || 0).getTime();
        const tNext = new Date(item.updatedAt || item.updated_at || 0).getTime();
        if (tNext >= tPrev) map.set(key, Object.assign({}, prev, item));
      }
    };
    arrA.forEach(put);
    arrB.forEach(put);
    return Array.from(map.values());
  }

  function mergeState(localObj, remoteObj) {
    if (!localObj && !remoteObj) return null;
    if (!localObj) return remoteObj;
    if (!remoteObj) return localObj;

    const merged = Object.assign({}, remoteObj, localObj);
    const keys = new Set([...Object.keys(remoteObj || {}), ...Object.keys(localObj || {})]);
    keys.forEach((k) => {
      const lv = localObj[k];
      const rv = remoteObj[k];
      if (Array.isArray(lv) || Array.isArray(rv)) {
        merged[k] = mergeArraysByKey(rv, lv, k);
      } else if (lv && rv && typeof lv === 'object' && typeof rv === 'object') {
        merged[k] = Object.assign({}, rv, lv);
      }
    });
    return merged;
  }

  async function fetchRemote() {
    try {
      const res = await fetch(
        SUPABASE_URL + '/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(ROW_ID) + '&select=id,payload,updated_at',
        { headers: hdrs(), cache: 'no-store' }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data) && data[0] ? data[0] : null;
    } catch {
      return null;
    }
  }

  async function pushRemote(payloadObj) {
    if (!payloadObj || typeof payloadObj !== 'object') return false;
    try {
      const res = await fetch(
        SUPABASE_URL + '/rest/v1/' + TABLE + '?on_conflict=id',
        {
          method: 'POST',
          headers: hdrs({
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify({
            id: ROW_ID,
            payload: payloadObj,
            updated_at: new Date().toISOString()
          })
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  function schedulePush(payloadObj) {
    lastPayload = payloadObj;
    setStatus('Salvando');
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const ok = await pushRemote(lastPayload);
      setStatus(ok ? 'Sincronizado' : 'Offline');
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
          if (next) schedulePush(JSON.parse(next));
        }
      } catch {}
    }, 1000);
  }

  async function pullAndMerge() {
    const localState = readLocalState();
    const remote = await fetchRemote();
    const remotePayload = remote && remote.payload && !remote.payload.teste ? remote.payload : null;
    const merged = mergeState(localState, remotePayload);
    if (!merged) return;

    const mergedStr = JSON.stringify(merged);
    const localStr = JSON.stringify(localState || {});
    if (mergedStr !== localStr) {
      isApplyingRemote = true;
      try {
        localStorage.setItem(STORAGE_KEY, mergedStr);
        if (window.PF && PF.render) PF.render();
      } catch {}
      isApplyingRemote = false;
    }

    lastPayload = merged;
    const ok = await pushRemote(merged);
    setStatus(ok ? 'Sincronizado' : 'Offline');
  }

  async function initSync() {
    await pullAndMerge();
    watchLocal();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (window.PF && PF.sync && PF.sync.now) PF.sync.now();
      } else {
        pullAndMerge();
      }
    });
  }

  window.PF = window.PF || {};
  PF.sync = {
    get status() { return status; },
    now: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      setStatus('Salvando');
      const merged = mergeState(readLocalState(), lastPayload);
      const ok = await pushRemote(merged);
      setStatus(ok ? 'Sincronizado' : 'Offline');
      return ok;
    }
  };

  const origInit = PF.init;
  if (typeof origInit === 'function') {
    PF.init = function () {
      origInit();
      initSync();
    };
  } else {
    initSync();
  }
})();
