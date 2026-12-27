/* PimentaFin - sync.js : sincronizacao Supabase + localStorage (fallback) */
(() => {
  const SUPABASE_URL = 'https://toieynyfhwzyxvitleja.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_JTSwt7iqz8HpkCwEKCEXDg_Ykztnei0';
  const TABLE = 'pimentafin_state';
  const ROW_ID = 'augusto_pimentafin';
  const DEBOUNCE_MS = 1500;
  const STORAGE_KEY = 'pimentafin_v2_state';

  let status = 'Sincronizado'; // Sincronizado | Salvando | Offline
  let debounceTimer = null;
  let lastPayload = null;
  let localUpdatedAt = null;
  const statusEl = document.getElementById('sync-status');

  function setStatus(s) {
    status = s;
    if (!statusEl) return;
    statusEl.textContent = s;
    const base = 'px-2 py-1 rounded text-[10px] font-medium border';
    statusEl.className = base +
      (s === 'Salvando'
        ? ' bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
        : s === 'Offline'
          ? ' bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
          : ' bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50');
  }

  function hdrs(extra) {
    return Object.assign(
      { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, Accept: 'application/json' },
      extra || {}
    );
  }

  async function fetchRemote() {
    try {
      const res = await fetch(SUPABASE_URL + '/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(ROW_ID) + '&select=*', { headers: hdrs() });
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data) && data[0] ? data[0] : null;
    } catch { return null; }
  }

  async function pushRemote(payload) {
    try {
      const res = await fetch(SUPABASE_URL + '/rest/v1/' + TABLE, {
        method: 'POST',
        headers: hdrs({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ id: ROW_ID, updated_at: new Date().toISOString(), ...payload })
      });
      return res.ok;
    } catch { return false; }
  }

  function schedulePush(payload) {
    lastPayload = payload;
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
    if (current) localUpdatedAt = Date.now();
    setInterval(async () => {
      try {
        const next = localStorage.getItem(STORAGE_KEY);
        if (next !== current) {
          current = next;
          localUpdatedAt = Date.now();
          if (next) {
            try { schedulePush(JSON.parse(next)); } catch {}
          }
        }
      } catch {}
    }, 1000);
  }

  async function initSync() {
    try {
      const remote = await fetchRemote();
      const remoteTs = remote && remote.updated_at ? new Date(remote.updated_at).getTime() : 0;
      if (remote && remoteTs > (localUpdatedAt || 0)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
        if (PF.render) PF.render();
        setStatus('Sincronizado');
        if (PF.toast) PF.toast('Estado sincronizado da nuvem', 'info');
      }
    } catch {}
    watchLocal();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) schedulePush(JSON.parse(raw));
    } catch {}
  }

  PF.sync = {
    get status() { return status; },
    now: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      setStatus('Salvando');
      try {
        const ok = await pushRemote(lastPayload || JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
        setStatus(ok ? 'Sincronizado' : 'Offline');
        return ok;
      } catch { setStatus('Offline'); return false; }
    }
  };

  const origInit = PF.init;
  PF.init = function () {
    origInit();
    initSync();
  };
})();
