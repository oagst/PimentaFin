window.PF = (() => {
  const STORAGE_KEY_BASE = 'pimentafin_v2_state';
  const THEME_KEY = 'pimentafin_v2_theme';

  const NAV = [
    { id: 'dashboard', label: 'Painel & Caixinhas', short: 'Painel', icon: 'layout-dashboard', subtitle: 'Escopos Pessoal e Profissional' },
    { id: 'income', label: 'Entradas (1/3 + Prioridade)', short: 'Entradas', icon: 'arrow-down-left', subtitle: 'Regra de 1/3 para Faculdade e fila de prioridades' },
    { id: 'bills', label: 'Contas Fixas & Reembolso', short: 'Contas', icon: 'calendar-clock', subtitle: 'Despesas mensais e controle separado do ventilador' },
    { id: 'debts', label: 'Dívidas & Abatimentos', short: 'Dívidas', icon: 'shield-alert', subtitle: 'Notebook, Lucas Equipamentos e Gimbal (YouTube)' },
    { id: 'quotes', label: 'Construtor de Orçamentos', short: 'Orçar', icon: 'file-spreadsheet', subtitle: 'Orçamentos Pimenta Audiovisual prontos pro WhatsApp' },
    { id: 'projects', label: 'Projetos & Entregas', short: 'Projetos', icon: 'folder-kanban', subtitle: 'Projetos vinculados a orçamentos, links do Drive e prazos' },
    { id: 'research', label: 'Pesquisa & Preços', short: 'Pesquisa', icon: 'search', subtitle: 'Compras locais, carrinho e comparação por loja' },
  ];

  const fmtBRL = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0);
  const uid = () => 'id_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fmtDateBR = (iso) => {
    if (!iso) return '—';
    const p = String(iso).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

  function defaultState() {
    return {
      scopes: [
        { id: 'personal', label: 'Pessoal' },
        { id: 'professional', label: 'Profissional' }
      ],
      buckets: [],
      bills: [],
      debts: [],
      receivables: [],
      incomes: [],
      exits: [],
      cardItems: [],
      statementItems: [],
      cardInstallments: [],
      shoppingList: [],
      quoteDraft: {
        client: '',
        project: '',
        quoteDate: todayISO(),
        projectStart: '',
        projectEnd: '',
        notes: '',
        discount: {
          editValueHalf: false,
          editScopeHalf: false,
          captureHalf: false,
          transportFree: false,
          totalPct: 0,
          customFixed: 0
        },
        items: [],
        deliverables: []
      },
      savedQuotes: [],
      projects: [],
      deleted_ids: {}
    };
  }

  // Resolve a chave de localStorage isolada por usuário autenticado.
  // Sem login (uid nulo) → chave '_anon': nunca carrega dados de terceiros, nasce zerado.
  function storageKeyFor(uid) {
    return uid ? `${STORAGE_KEY_BASE}_${uid}` : `${STORAGE_KEY_BASE}_anon`;
  }

  function repairState(s) {
    if (!s || Array.isArray(s.buckets)) return s;
    const base = defaultState();
    const fixed = { ...base, ...s };
    ['bills', 'debts', 'receivables', 'incomes', 'exits'].forEach((k) => {
      if (!Array.isArray(s[k]) || !s[k].length) fixed[k] = base[k];
    });
    try { localStorage.setItem(STORAGE_KEY_BASE, JSON.stringify(fixed)); } catch (e) {}
    return fixed;
  }

  let state = null;
  let currentStorageKey = null;
  let activeTab = 'dashboard';
  const views = {};

  function loadPersistedState(uid) {
    const key = storageKeyFor(uid);
    currentStorageKey = key;
    const loaded = PF.data && PF.data.loadState ? PF.data.loadState(key) : null;
    // Modo sem login nunca carrega dados salvos (evita vazar dados de outro e-mail).
    if (!uid) return defaultState();
    return loaded || defaultState();
  }

  function saveState() {
    if (!currentStorageKey) currentStorageKey = storageKeyFor(PF.firebase && PF.firebase.uid);
    try {
      if (PF.data && PF.data.saveState) PF.data.saveState(state, currentStorageKey);
      else localStorage.setItem(currentStorageKey, JSON.stringify(state));
    } catch (e) {}
  }

  function applyTheme(mode) {
    document.documentElement.classList.toggle('dark', mode !== 'light');
    try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
  }

  function toggleTheme() {
    applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
    if (activeTab === 'dashboard' && views.dashboard?.afterRender) views.dashboard.afterRender();
  }

  function toast(msg, kind = 'success') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    const cls = kind === 'error' ? 'bg-red/20 pf-text-red border border-red/30' : kind === 'info' ? 'bg-red/10 pf-text-paper-soft border border-red/20' : 'bg-red/10 pf-text-paper border border-red/20';
    el.className = `pointer-events-auto px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg fade-in ${cls}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.2s'; setTimeout(() => el.remove(), 220); }, 2800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Copiado para a área de transferência!')).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('Copiado!'); } catch { toast('Não foi possível copiar.', 'error'); }
    ta.remove();
  }

  function openModal(html) {
    const root = document.getElementById('modal-root');
    const card = document.getElementById('modal-card');
    card.innerHTML = html;
    root.classList.remove('hidden');
    root.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
    card.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal));
  }
  function closeModal() {
    const root = document.getElementById('modal-root');
    root.classList.add('hidden');
    root.classList.remove('flex');
  }

  function openBackupModal() {
    openModal(`
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Backup & Dados</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg pf-text-paper-soft hover:bg-red/10 transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs pf-text-paper-soft">Tudo fica salvo no seu navegador, isolado pelo seu e-mail do Google. Exporte JSON para backup seguro.</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button id="btn-export-json" class="py-3 px-4 rounded-xl pf-btn-red text-sm font-semibold flex items-center justify-center gap-2"><i data-lucide="download" class="w-4 h-4 pf-text-paper"></i> Exportar JSON</button>
          <label class="cursor-pointer py-3 px-4 rounded-xl pf-btn-red text-sm font-semibold flex items-center justify-center gap-2">
            <i data-lucide="upload" class="w-4 h-4 pf-text-paper"></i> Importar JSON
            <input id="input-import-json" type="file" accept=".json" class="hidden" />
          </label>
        </div>
        <div class="pt-3 border-t pf-border-paper flex justify-between gap-2">
          <button id="btn-reset-ref" class="text-xs font-semibold px-3 py-2 rounded-lg pf-text-paper-soft hover:bg-red/10">Restaurar estado neutro</button>
          <button id="btn-zero-balances" class="text-xs font-semibold px-3 py-2 rounded-lg bg-red/10 pf-text-red hover:bg-red/20 transition">Zerar saldos das caixinhas</button>
        </div>
      </div>
    `);
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `pimentafin-backup-${todayISO()}.json`; a.click();
      URL.revokeObjectURL(url); toast('Backup exportado!');
    });
    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const p = JSON.parse(String(r.result));
          closeModal();
          if (p.schema === 'pimentafin-import-v1') {
            PF.import.openImportModal(p);
            return;
          }
          if (p.schema === 'pimentafin-lista-compra-v1') {
            const res = PF.import.importShoppingList(p);
            if (!res.ok) { PF.toast(res.error, 'error'); return; }
            toast('Lista de compra importada: ' + res.applied + ' item(ns).'); render();
            return;
          }
          if (!Array.isArray(p.buckets)) throw new Error();
          state = PF.data ? PF.data.normalizeState(p) : p;
          saveState(); toast('Backup importado!'); render();
        } catch { toast('Arquivo inválido.', 'error'); }
      };
      r.readAsText(f);
    });
    document.getElementById('btn-reset-ref').addEventListener('click', () => {
      state = defaultState(); saveState(); closeModal(); toast('Estado restaurado ao neutro!'); render();
    });
    document.getElementById('btn-zero-balances').addEventListener('click', () => {
      state.buckets.forEach(b => b.balance = 0);
      saveState(); closeModal(); toast('Saldos zerados!'); render();
    });
  }

  function renderNav() {
    const dn = document.getElementById('desktop-nav');
    const mn = document.getElementById('mobile-nav');
    dn.innerHTML = NAV.map(item => {
      const active = activeTab === item.id;
      return `<button data-tab="${item.id}" class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${active ? 'bg-red/10 border border-red/20 pf-text-red font-semibold' : 'pf-text-paper-soft hover:bg-red/10 transition'}">
        <i data-lucide="${item.icon}" class="w-4 h-4"></i><span>${item.label}</span>
      </button>`;
    }).join('');
    mn.innerHTML = NAV.map(item => {
      const active = activeTab === item.id;
      return `<button data-tab="${item.id}" class="flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${active ? 'pf-text-red font-semibold' : 'pf-text-paper-soft'}">
        <i data-lucide="${item.icon}" class="w-5 h-5"></i><span>${item.short}</span>
      </button>`;
    }).join('');

    const meta = NAV.find(n => n.id === activeTab) || NAV[0];
    document.getElementById('page-title').textContent = meta.label;
    document.getElementById('page-subtitle').textContent = meta.subtitle;

    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => { activeTab = btn.dataset.tab; render(); });
    });
  }

  function render() {
    renderNav();
    const main = document.getElementById('main-content');
    const mod = views[activeTab];
    if (mod) {
      main.innerHTML = mod.render();
      if (mod.bind) mod.bind();
      document.querySelectorAll('[data-goto]').forEach(el => el.addEventListener('click', () => { activeTab = el.dataset.goto; render(); }));
      try { if (mod.afterRender) mod.afterRender(); } catch (e) { console.warn('[PimentaFin] gráfico falhou:', e); }
    } else {
      main.innerHTML = `<div class="p-6 text-sm pf-text-paper-soft">Módulo "${activeTab}" ainda não carregado.</div>`;
    }
    if (window.lucide) window.lucide.createIcons();
  }

  function register(id, mod) { views[id] = mod; }
  function setTab(id) { activeTab = id; render(); }

  function init() {
    document.getElementById('btn-new-income-sidebar').addEventListener('click', () => setTab('income'));
    document.getElementById('btn-new-income-mobile').addEventListener('click', () => setTab('income'));
    document.getElementById('btn-backup-sidebar').addEventListener('click', openBackupModal);
    document.getElementById('btn-backup-mobile').addEventListener('click', openBackupModal);
    document.getElementById('btn-theme-sidebar').addEventListener('click', toggleTheme);
    document.getElementById('btn-theme-mobile').addEventListener('click', toggleTheme);
    document.getElementById('modal-root').addEventListener('click', (e) => { if (e.target.id === 'modal-root') closeModal(); });
    try { if (localStorage.getItem(THEME_KEY) === 'light') applyTheme('light'); } catch (e) {}

    // Estado inicial: sempre zerado sem login.
    state = loadPersistedState(PF.firebase && PF.firebase.uid);
    render();

    // Ao logar/deslogar, recarrega o estado isolado pelo UID do usuário.
    if (PF.firebase && PF.firebase.auth) {
      PF.firebase.auth.onAuthStateChanged((user) => {
        const u = user && !user.isAnonymous ? user : null;
        state = loadPersistedState(u ? u.uid : null);
        render();
      });
    }
  }

  return {
    get state() { return state; },
    replaceState: (s) => { state = repairState(s); },
    defaultState, saveState, fmtBRL, uid, todayISO, fmtDateBR, esc,
    toast, copyText, openModal, closeModal, render, register, setTab, init,
    data: PF.data,
    firebase: PF.firebase
  };
})();
