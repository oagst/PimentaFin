/* PimentaFin - sync.js : sincronização Supabase + merge seguro + tombstones + localStorage */
(() => {
  const SUPABASE_URL = 'https://toieynyfhwzyxvitleja.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_JTSwt7iqz8HpkCwEKCEXDg_Ykztnei0';
  const TABLE = 'pimentafin_state';
  const ROW_ID = 'augusto_pimentafin';
  const DEBOUNCE_MS = 1200;
  const STORAGE_KEY = 'pimentafin_v2_state';

  const COLLECTIONS = ['buckets', 'bills', 'receivables', 'debts', 'incomes', 'exits', 'savedQuotes'];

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

  function norm(v) {
    return String(v ?? '').trim().toLowerCase();
  }

  function itemKey(item, keyName) {
    if (!item || typeof item !== 'object') return String(item);

    if (item.id || item.uid || item.codigo) {
      return `${keyName}:${item.id || item.uid || item.codigo}`;
    }

    if (keyName === 'savedQuotes') {
      const cliente = norm(item.client || item.cliente);
      const projeto = norm(item.project || item.projeto || item.title);
      const data = norm(item.date || item.data || item.createdAt);
      const total = norm(item.total ?? item.valor);
      if (cliente || projeto || total) return `quote:${cliente}|${projeto}|${data}|${total}`;
    }

    if (keyName === 'incomes') {
      const origem = norm(item.source || item.origin || item.client || item.title || item.label);
      const data = norm(item.date || item.data || item.createdAt);
      const valor = norm(item.amount ?? item.value ?? item.total);
      return `income:${origem}|${data}|${valor}`;
    }

    if (keyName === 'bills' || keyName === 'debts' || keyName === 'buckets' || keyName === 'receivables') {
      const nome = norm(item.name || item.title || item.label);
      const venc = norm(item.dueDate || item.date || item.account || item.bank);
      const valor = norm(item.amount ?? item.value ?? item.balance ?? item.total);
      return `${keyName}:${nome}|${venc}|${valor}`;
    }

    return `${keyName}:${JSON.stringify(item)}`;
  }

  function touchItem(item) {
    if (item && typeof item === 'object' && !Array.isArray(item) && !item.updatedAt) {
      item.updatedAt = new Date().toISOString();
    }
    return item;
  }

  /* Remove duplicatas por chave de negócio, mantendo o registro mais completo/recente. */
  function dedupeCollections(state) {
    if (!state || typeof state !== 'object') return state;
    COLLECTIONS.forEach((k) => {
      const arr = state[k];
      if (!Array.isArray(arr) || arr.length === 0) return;
      const map = new Map();
      arr.forEach((it) => {
        if (!it || typeof it !== 'object') return;
        const key = itemKey(it, k);
        const prev = map.get(key);
        if (!prev) {
          map.set(key, it);
        } else {
          const tPrev = new Date(prev.updatedAt || prev.updated_at || 0).getTime();
          const tNext = new Date(it.updatedAt || it.updated_at || 0).getTime();
          const maisCompleto = Object.keys(it).length >= Object.keys(prev).length;
          if (tNext > tPrev || (tNext === tPrev && maisCompleto)) {
            map.set(key, Object.assign({}, prev, it));
          }
        }
      });
      state[k] = Array.from(map.values());
    });
    if (Array.isArray(state.debts)) {
      state.debts.forEach((d) => {
        if (!d || !Array.isArray(d.subItems)) return;
        const map = new Map();
        d.subItems.forEach((si) => {
          if (!si || typeof si !== 'object') return;
          const key = itemKey(si, 'debtsSubItems');
          const prev = map.get(key);
          if (!prev) map.set(key, si);
          else {
            const tPrev = new Date(prev.updatedAt || 0).getTime();
            const tNext = new Date(si.updatedAt || 0).getTime();
            if (tNext >= tPrev) map.set(key, Object.assign({}, prev, si));
          }
        });
        d.subItems = Array.from(map.values());
      });
    }
    return state;
  }

  function prepareState(state) {
    if (!state || typeof state !== 'object') return state;
    if (!state.deleted_ids) state.deleted_ids = {};
    COLLECTIONS.forEach((k) => {
      const arr = state[k];
      if (Array.isArray(arr)) arr.forEach(touchItem);
    });
    if (Array.isArray(state.debts)) {
      state.debts.forEach((d) => {
        if (d && Array.isArray(d.subItems)) d.subItems.forEach(touchItem);
      });
    }
    return dedupeCollections(state);
  }

  function applyTombstones(state) {
    if (!state || !state.deleted_ids) return state;
    const del = state.deleted_ids;
    COLLECTIONS.forEach((c) => {
      const ids = Array.isArray(del[c]) ? del[c] : [];
      if (ids.length && Array.isArray(state[c])) {
        state[c] = state[c].filter((it) => it && !ids.includes(it.id));
      }
    });
    if (Array.isArray(state.debts) && Array.isArray(del.debtsSubItems)) {
      state.debts.forEach((d) => {
        if (d && Array.isArray(d.subItems)) {
          d.subItems = d.subItems.filter((si) => si && !del.debtsSubItems.includes(si.id));
        }
      });
    }
    return state;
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
        if (tNext >= tPrev) {
          map.set(key, Object.assign({}, prev, item));
        }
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

  async function pushRemote(payloadObj, useKeepalive = false) {
    if (!payloadObj || typeof payloadObj !== 'object') return false;
    try {
      const res = await fetch(
        SUPABASE_URL + '/rest/v1/' + TABLE + '?on_conflict=id',
        {
          method: 'POST',
          keepalive: Boolean(useKeepalive),
          headers: hdrs({
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify({
            id: ROW_ID,
            payload: prepareState(payloadObj),
            updated_at: new Date().toISOString()
          })
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  function clearConfirmedTombstones(state) {
    if (!state) return;
    if (state.deleted_ids) {
      Object.keys(state.deleted_ids).forEach((k) => { state.deleted_ids[k] = []; });
    }
    if (window.PF && window.PF.state && window.PF.state.deleted_ids) {
      Object.keys(window.PF.state.deleted_ids).forEach((k) => { window.PF.state.deleted_ids[k] = []; });
    }
  }

  function schedulePush(payloadObj) {
    lastPayload = prepareState(payloadObj);
    setStatus('Salvando');
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const ok = await pushRemote(lastPayload, false);
      if (ok && lastPayload) clearConfirmedTombstones(lastPayload);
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
    if (localState) {
      applyTombstones(localState);
      dedupeCollections(localState);
    }
    const remote = await fetchRemote();
    const remotePayload = remote && remote.payload ? remote.payload : null;
    if (remotePayload) {
      applyTombstones(remotePayload);
      dedupeCollections(remotePayload);
    }

    // Mesclar tombstones de ambos os lados ANTES do merge, para que
    // exclusões feitas em outro dispositivo (ex.: apagar ultimo orcamento)
    // sejam respeitadas mesmo quando o PF.state local ainda tem o item.
    const allDeletedIds = {};
    const collectDel = (src) => {
      if (!src || !src.deleted_ids || typeof src.deleted_ids !== 'object') return;
      for (const k of Object.keys(src.deleted_ids)) {
        const ids = Array.isArray(src.deleted_ids[k]) ? src.deleted_ids[k] : [];
        if (!allDeletedIds[k]) allDeletedIds[k] = [];
        for (const id of ids) if (!allDeletedIds[k].includes(id)) allDeletedIds[k].push(id);
      }
    };
    collectDel(localState);
    collectDel(remotePayload);
    if (localState) { localState.deleted_ids = allDeletedIds; applyTombstones(localState); }
    if (remotePayload) { remotePayload.deleted_ids = allDeletedIds; applyTombstones(remotePayload); }

    const beforeCounts = {};
    COLLECTIONS.forEach((k) => { beforeCounts[k] = Array.isArray(localState?.[k]) ? localState[k].length : 0; });

    const merged = mergeState(localState, remotePayload);
    if (!merged) return;
    prepareState(merged);
    applyTombstones(merged);

    const removedIds = {};
    COLLECTIONS.forEach((k) => {
      const localArr = Array.isArray(localState?.[k]) ? localState[k] : [];
      const mergedArr = Array.isArray(merged[k]) ? merged[k] : [];
      const localIds = new Set(localArr.map((it) => it && it.id).filter(Boolean));
      const mergedIds = new Set(mergedArr.map((it) => it && it.id).filter(Boolean));
      const removed = [...localIds].filter((id) => !mergedIds.has(id));
      if (removed.length) removedIds[k] = removed;
    });
    const afterCounts = {};
    COLLECTIONS.forEach((k) => { afterCounts[k] = Array.isArray(merged[k]) ? merged[k].length : 0; });

    console.log('[PimentaFin/sync] pullAndMerge:', JSON.stringify({ beforeCounts, afterCounts, removedIds, mergedSavedQuotes: merged.savedQuotes ? merged.savedQuotes.length : 0 }));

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
    const ok = await pushRemote(merged, false);
    if (ok && merged) clearConfirmedTombstones(merged);
    setStatus(ok ? 'Sincronizado' : 'Offline');
    if (ok) bumpRev();
  }

  function flushOnExit() {
    const merged = prepareState(mergeState(readLocalState(), lastPayload));
    applyTombstones(merged);
    if (!merged) return;
    lastPayload = merged;
    pushRemote(merged, true);
  }

  async function initSync() {
    await pullAndMerge();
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
      const merged = prepareState(mergeState(readLocalState(), lastPayload));
      applyTombstones(merged);
      if (window.PF && window.PF.state) Object.assign(window.PF.state, merged);
      const ok = await pushRemote(merged, false);
      if (ok && merged) clearConfirmedTombstones(merged);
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
