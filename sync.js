/* PimentaFin - sync.js : sincroniza TODOS os dados entre aparelhos (login Google)
 *
 * Um documento: users/{uid}/app/state  { rev, data: {state, research, packages} }
 * - Ao entrar, se a nuvem já tem dados, a nuvem vale (aparelho novo nunca sobrescreve).
 * - Mudança local é enviada em transação; se outro aparelho gravou antes, a nuvem vale
 *   e a versão local é guardada em localStorage 'pimentafin_backup_conflito'.
 */
(() => {
  const KEYS = {
    state: 'pimentafin_v2_state',
    research: 'pimentafin_research_v1',
    packages: 'pimentafin_custom_packages_v1',
  };
  const META_KEY = 'pimentafin_sync_meta';
  const BACKUP_KEY = 'pimentafin_backup_conflito';

  let status = 'Sem login';
  let ref = null;
  let user = null;
  let unsubscribe = null;
  let ready = false;       // já comparamos com o servidor
  let busy = false;
  let pending = null;      // versão da nuvem aguardando para ser aplicada
  let retryAt = 0;
  let revCount = 0;

  const statusEl = document.getElementById('sync-status');
  const revEl = document.getElementById('sync-rev');

  function setStatus(s) {
    status = s;
    if (!statusEl) return;
    statusEl.textContent = s;
    statusEl.title = 'Sincronização Firebase';
    const color = s === 'Salvando' ? 'amber' : s === 'Sincronizado' ? 'emerald' : 'rose';
    statusEl.className = 'px-2 py-1 rounded text-[10px] font-medium border ' + ({
      amber: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
      emerald: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
      rose: 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50',
    })[color];
  }

  function bumpRev() {
    revCount++;
    if (revEl) revEl.textContent = '#' + revCount;
  }

  function snapshotLocal() {
    const data = {};
    Object.keys(KEYS).forEach((k) => { data[k] = localStorage.getItem(KEYS[k]); });
    return data;
  }
  const signature = (data) => JSON.stringify(Object.keys(KEYS).map((k) => (data && data[k]) || null));
  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return str.length + ':' + h;
  }
  function readMeta() {
    try {
      const m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
      return m && user && m.uid === user.uid ? m : null;
    } catch { return null; }
  }
  function writeMeta(rev, data) {
    localStorage.setItem(META_KEY, JSON.stringify({ uid: user.uid, rev, hash: hash(signature(data)) }));
  }
  function isDirty() {
    const m = readMeta();
    return !m || m.hash !== hash(signature(snapshotLocal()));
  }

  function isEditing() {
    const a = document.activeElement;
    const modal = document.getElementById('modal-root');
    return (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || (modal && modal.classList.contains('flex'));
  }

  function applyRemote(remote) {
    if (isEditing()) { pending = remote; return; } // não apaga o que está sendo digitado
    pending = null;
    const local = snapshotLocal();
    if (isDirty() && local.state && signature(local) !== signature(remote.data)) {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(local));
    }
    Object.keys(KEYS).forEach((k) => {
      const v = remote.data && remote.data[k];
      if (v) localStorage.setItem(KEYS[k], v);
      else localStorage.removeItem(KEYS[k]);
    });
    writeMeta(remote.rev, snapshotLocal());
    PF.replaceState(PF.data.loadState() || PF.defaultState());
    if (PF.reloadResearch) PF.reloadResearch();
    PF.render();
    setStatus('Sincronizado');
    bumpRev();
  }

  async function push() {
    if (!ref || busy || pending) return false;
    busy = true;
    setStatus('Salvando');
    const target = ref;
    const meta = readMeta();
    const data = snapshotLocal();
    const rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try {
      const conflict = await PF.firebase.db.runTransaction(async (tx) => {
        const doc = await tx.get(target);
        if (doc.exists && (!meta || doc.data().rev !== meta.rev)) return doc.data();
        tx.set(target, { rev, data, updatedAt: new Date().toISOString() });
        return null;
      });
      if (target !== ref) return false; // saiu da conta durante o envio
      if (conflict) { applyRemote(conflict); return false; }
      writeMeta(rev, data);
      setStatus('Sincronizado');
      bumpRev();
      return true;
    } catch (e) {
      console.warn('[PimentaFin/sync] gravação falhou:', e.code || e.message);
      setStatus('Offline');
      retryAt = Date.now() + 10000;
      return false;
    } finally {
      busy = false;
    }
  }

  function start(u) {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    ref = null; ready = false; pending = null;
    user = u && !u.isAnonymous ? u : null;
    updateButton();
    if (!user) { setStatus('Sem login'); return; }
    setStatus('Salvando');
    ref = PF.firebase.db.collection('users').doc(user.uid).collection('app').doc('state');
    unsubscribe = ref.onSnapshot({ includeMetadataChanges: true }, (doc) => {
      if (doc.metadata.fromCache) { setStatus('Offline'); return; }
      if (doc.metadata.hasPendingWrites) return;
      ready = true;
      const meta = readMeta();
      if (!doc.exists) { PF.saveState(); push(); }
      else if (!meta || doc.data().rev !== meta.rev) { applyRemote(doc.data()); }
      else if (isDirty()) push();
      else setStatus('Sincronizado');
    }, (e) => {
      console.warn('[PimentaFin/sync] leitura falhou:', e.code || e.message);
      setStatus('Offline');
    });
  }

  let button = null;
  function updateButton() {
    if (!button) return;
    button.textContent = user ? 'Sair' : 'Entrar';
    button.title = user ? 'Conectado como ' + user.email : 'Entrar com Google para sincronizar';
  }
  function createButton() {
    if (!statusEl || !statusEl.parentNode) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'btn-google';
    button.className = 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-orange-500 text-white';
    button.addEventListener('click', () => {
      if (user) { PF.firebase.logout(); return; }
      PF.firebase.login().catch((e) => {
        console.warn('[PimentaFin/sync] login falhou:', e);
        alert('Não foi possível entrar: ' + (e.code || e.message));
      });
    });
    statusEl.parentNode.insertBefore(button, statusEl);
    updateButton();
  }

  PF.sync = {
    get status() { return status; },
    now: () => push(),
    forceSync: () => push(),
    // Botão ↻: baixa de novo os dados da nuvem (nunca apaga a nuvem)
    clearLocalCache: () => {
      if (!user) { alert('Entre com o Google para baixar os dados da nuvem.'); return; }
      if (!confirm('Baixar de novo os dados da nuvem neste aparelho?')) return;
      localStorage.removeItem(META_KEY);
      location.reload();
    },
  };

  createButton();
  setStatus('Sem login');
  if (PF.firebase && PF.firebase.auth && PF.firebase.db) {
    PF.firebase.auth.onAuthStateChanged(start);
    setInterval(() => {
      if (!ready || busy || Date.now() < retryAt) return;
      if (pending) applyRemote(pending);
      else if (isDirty()) push();
    }, 1000);
  } else {
    setStatus('Offline');
  }
})();
