window.PF = (() => {
  const STORAGE_KEY = 'pimentafin_v2_state';
  const THEME_KEY = 'pimentafin_v2_theme';

  const NAV = [
    { id: 'dashboard', label: 'Painel & Caixinhas', short: 'Painel', icon: 'layout-dashboard', subtitle: 'Nubank (Pessoal) + Inter (Pimenta Audiovisual)' },
    { id: 'income', label: 'Entradas (1/3 + Prioridade)', short: 'Entradas', icon: 'arrow-down-left', subtitle: 'Regra de 1/3 para Faculdade e fila de prioridades' },
    { id: 'bills', label: 'Contas Fixas & Reembolso', short: 'Contas', icon: 'calendar-clock', subtitle: 'Despesas mensais e controle separado do ventilador' },
    { id: 'debts', label: 'Dívidas & Abatimentos', short: 'Dívidas', icon: 'shield-alert', subtitle: 'Notebook, Lucas Equipamentos e Gimbal (YouTube)' },
    { id: 'quotes', label: 'Construtor de Orçamentos', short: 'Orçar', icon: 'file-spreadsheet', subtitle: 'Orçamentos Pimenta Audiovisual prontos pro WhatsApp' },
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
      revenueGoal: 3809.90,
      incomeGoal: 3500.00,
      facultyMonthlyGoal: 1500.00,
      equipMonthlyGoal: 250.00,
      monthRevenueSoFar: 0,
      refNoticeDismissed: false,
      buckets: [
        { id: 'faculdade', bank: 'Nubank', name: 'Faculdade', balance: 0, goal: 1500.00, desc: 'Prioridade absoluta: 1/3 de cada entrada.', color: '#10b981', icon: 'graduation-cap', priority: 1 },
        { id: 'fatura', bank: 'Nubank', name: 'Fatura do Cartão', balance: 67.53, goal: 150.00, desc: 'Dinheiro separado para pagar a fatura.', color: '#a855f7', icon: 'credit-card', priority: 2 },
        { id: 'dia_a_dia', bank: 'Nubank', name: 'Dia a Dia', balance: 270.33, goal: 0, desc: 'Gastos cotidianos e pequenas despesas.', color: '#3b82f6', icon: 'coffee', priority: 5 },
        { id: 'lazer', bank: 'Nubank', name: 'Lazer', balance: 67.53, goal: 0, desc: 'Diversão sem comprometer outras despesas.', color: '#f59e0b', icon: 'gamepad-2', priority: 6 },
        { id: 'reserva_pessoal', bank: 'Nubank', name: 'Reserva Pessoal', balance: 181.96, goal: 0, desc: 'Segurança e imprevistos pessoais.', color: '#14b8a6', icon: 'shield-check', priority: 4 },
        { id: 'notebook', bank: 'Nubank', name: 'Notebook', balance: 46.69, goal: 923.32, desc: 'Reserva específica para quitar o notebook.', color: '#ec4899', icon: 'laptop', priority: 7 },
        { id: 'reinvestimento', bank: 'Inter', name: 'Reinvestimento', balance: 473.13, goal: 250.00, desc: 'Equipamentos e crescimento da Pimenta.', color: '#f97316', icon: 'trending-up', priority: 3 },
        { id: 'reserva_pro', bank: 'Inter', name: 'Reserva Profissional', balance: 202.80, goal: 0, desc: 'Proteção financeira da Pimenta Audiovisual.', color: '#fb923c', icon: 'briefcase', priority: 8 },
      ],
      bills: [
        { id: 'b1', name: 'Faculdade', bank: 'Nubank', amount: 1500.00, recurring: true, paid: false, dueDay: 10 },
        { id: 'b2', name: 'Transporte', bank: 'Nubank', amount: 680.00, recurring: true, paid: false, dueDay: 5 },
        { id: 'b3', name: 'Inter (compromisso 1)', bank: 'Inter', amount: 52.00, recurring: true, paid: false, dueDay: 15 },
        { id: 'b4', name: 'Inter (compromisso 2)', bank: 'Inter', amount: 37.96, recurring: true, paid: false, dueDay: 5 },
        { id: 'b5', name: 'Nubank (parcelas arredondadas)', bank: 'Nubank', amount: 150.00, recurring: true, paid: false, dueDay: 10 },
        { id: 'b6', name: 'Google One', bank: 'Nubank', amount: 50.00, recurring: true, paid: false, dueDay: 13 },
        { id: 'b7', name: 'Prime Video', bank: 'Nubank', amount: 19.90, recurring: true, paid: false, dueDay: 22 },
        { id: 'b8', name: 'Lightroom Mobile', bank: 'Nubank', amount: 9.90, recurring: true, paid: false, dueDay: 10 },
        { id: 'b9', name: 'Cobrança única Nubank', bank: 'Nubank', amount: 166.73, recurring: false, paid: false, dueDay: 10 },
      ],
      receivables: [
        { id: 'r1', title: 'Ventilador — Parcela 1/3', owner: 'Outra pessoa', amount: 122.65, paid: false, note: 'Abater / cobrar na fatura' },
        { id: 'r2', title: 'Ventilador — Parcela 2/3', owner: 'Outra pessoa', amount: 122.65, paid: false, note: 'Abater / cobrar na fatura' },
        { id: 'r3', title: 'Ventilador — Parcela 3/3', owner: 'Outra pessoa', amount: 122.64, paid: false, note: 'Abater / cobrar na fatura' },
      ],
      debts: [
        { id: 'd_notebook', name: 'Notebook', original: 923.32, balance: 923.32, note: 'Intenção: quitar no fim do verão 2026/2027.', mode: 'cash', logs: [] },
        { id: 'd_lucas_eq', name: 'Lucas — Equipamentos', original: 3123.32, balance: 3123.32, note: 'Dívida composta: Amaran 200D, monitor e balão chinês.', mode: 'cash', logs: [], subItems: [
          { id: 'si_amaran', name: 'Amaran 200D', price: 1200.00, paid: false },
          { id: 'si_monitor', name: 'Monitor', price: 1500.00, paid: false },
          { id: 'si_balao', name: 'Balão Chinês', price: 423.32, paid: false },
        ] },
        { id: 'd_lucas_gimbal', name: 'Lucas — Gimbal (YouTube)', original: 600.00, balance: 600.00, note: 'Abatimento por serviço (permuta), fora do caixa normal.', mode: 'service', logs: [] },
      ],
      incomes: [],
      exits: [],
      quoteDraft: {
        client: '',
        project: '',
        quoteDate: todayISO(),
        projectStart: '',
        projectEnd: '',
        notes: 'Entrega em até 5 dias úteis após aprovação. Sinal de 50% para início.',
        discount: {
          editValueHalf: false,
          editScopeHalf: false,
          captureHalf: false,
          transportFree: false,
          totalPct: 0,
          customFixed: 0
        },
        items: [
          { id: uid(), type: 'captacao', label: 'Captação com equipamento próprio', qty: 2, unit: 'hora', unitPrice: 200 },
          { id: uid(), type: 'edicao', label: 'Edição de vídeo', qty: 3, unit: 'hora', unitPrice: 100 },
        ]
      },
      savedQuotes: [],
      deleted_ids: {}
    };
  }

  // Completa salvamentos incompletos (sem caixinhas), sem descartar o que existe
  function repairState(s) {
    if (!s || Array.isArray(s.buckets)) return s;
    const base = defaultState();
    const fixed = { ...base, ...s };
    ['bills', 'debts', 'receivables'].forEach((k) => {
      if (!Array.isArray(s[k]) || !s[k].length) fixed[k] = base[k];
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fixed)); } catch (e) {}
    return fixed;
  }

  let state = repairState(PF.data && PF.data.loadState ? PF.data.loadState() : null) || defaultState();
  let activeTab = 'dashboard';
  const views = {};

  function saveState() {
    try { PF.data && PF.data.saveState ? PF.data.saveState(state) : localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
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
    const cls = kind === 'error' ? 'bg-rose-600 text-white' : kind === 'info' ? 'bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-emerald-600 text-white';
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
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Tudo fica salvo no seu navegador. Exporte JSON para backup seguro.</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button id="btn-export-json" class="py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2"><i data-lucide="download" class="w-4 h-4 text-emerald-500"></i> Exportar JSON</button>
          <label class="cursor-pointer py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2">
            <i data-lucide="upload" class="w-4 h-4 text-blue-500"></i> Importar JSON
            <input id="input-import-json" type="file" accept=".json" class="hidden" />
          </label>
        </div>
        <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between gap-2">
          <button id="btn-reset-ref" class="text-xs font-semibold px-3 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">Restaurar briefing 20/06</button>
          <button id="btn-zero-balances" class="text-xs font-semibold px-3 py-2 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white transition">Zerar saldos das caixinhas</button>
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
          if (!Array.isArray(p.buckets)) throw new Error();
          state = PF.data ? PF.data.normalizeState(p) : p;
          saveState(); closeModal(); toast('Backup importado!'); render();
        } catch { toast('Arquivo inválido.', 'error'); }
      };
      r.readAsText(f);
    });
    document.getElementById('btn-reset-ref').addEventListener('click', () => {
      state = defaultState(); saveState(); closeModal(); toast('Briefing restaurado!'); render();
    });
    document.getElementById('btn-zero-balances').addEventListener('click', () => {
      state.buckets.forEach(b => b.balance = 0);
      state.monthRevenueSoFar = 0;
      state.refNoticeDismissed = true;
      saveState(); closeModal(); toast('Saldos zerados!'); render();
    });
  }

  function renderNav() {
    const dn = document.getElementById('desktop-nav');
    const mn = document.getElementById('mobile-nav');
    dn.innerHTML = NAV.map(item => {
      const active = activeTab === item.id;
      return `<button data-tab="${item.id}" class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${active ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'}">
        <i data-lucide="${item.icon}" class="w-4 h-4"></i><span>${item.label}</span>
      </button>`;
    }).join('');
    mn.innerHTML = NAV.map(item => {
      const active = activeTab === item.id;
      return `<button data-tab="${item.id}" class="flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${active ? 'text-orange-600 dark:text-orange-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}">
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
      // se o gráfico falhar, o resto da tela continua funcionando
      try { if (mod.afterRender) mod.afterRender(); } catch (e) { console.warn('[PimentaFin] gráfico falhou:', e); }
    } else {
      main.innerHTML = `<div class="p-6 text-sm text-slate-500">Módulo "${activeTab}" ainda não carregado.</div>`;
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
    render();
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
