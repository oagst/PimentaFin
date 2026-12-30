/* PimentaFin - import.js : importadores conciliados
 *
 * - pimentafin-import-v1 : aplica backup completo (pimentafin-import-completo-2026-12-28.json)
 *   SOMENTE na conta autenticada (Firestore users/{uid}/... e localStorage prefixado por UID).
 *   Nunca grava no estado padrao nem no modo "Sem login". Deduplica por ID.
 * - pimentafin-lista-compra-v1 : aplica itens de lista de compra (Gemini -> site) em shoppingList.
 *
 * Exibe resumo de conciliacao contra expected_totals.
 */
(() => {
  const IMPORT_FILE = 'pimentafin-import-completo-2026-12-28.json';

  function stableId(obj) {
    const str = JSON.stringify(obj);
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return 'imp_' + (str.length + ':' + h);
  }

  function isAuthenticated() {
    return !!(PF.firebase && PF.firebase.auth && PF.firebase.auth.currentUser);
  }

  // Aplica os dados do JSON (schema pimentafin-import-v1) no estado do usuario autenticado.
  // Retorna { ok, applied, reconciliation }.
  function applyImport(json) {
    if (!json || json.schema !== 'pimentafin-import-v1') {
      return { ok: false, error: 'Schema invalido: esperado "pimentafin-import-v1".' };
    }
    if (!isAuthenticated()) {
      return { ok: false, error: 'Faça login com o Google para importar nesta conta.' };
    }

    const state = PF.state;
    const et = json.expected_totals || {};
    const applied = { buckets: 0, bills: 0, cardItems: 0, statementItems: 0, installments: 0, debts: 0 };

    // 1) Escopos (Pessoal / Profissional) — apenas garante que existam.
    const scopes = json.scopes || [];
    if (scopes.length) state.scopes = scopes.map(s => ({ id: s.id, label: s.label }));

    // 2) Bancos -> buckets (contas e caixinhas), isolados por UID via currentStorageKey.
    const banks = json.banks || [];
    state.buckets = [];
    banks.forEach((bank) => {
      const color = bank.id === 'nubank' ? '#10b981' : '#f97316';
      const icon = bank.id === 'nubank' ? 'banknote' : 'briefcase';
      (bank.accounts_and_boxes || []).forEach((acc) => {
        PF.data.createItem(state, 'buckets', {
          id: acc.id,
          name: acc.name,
          type: acc.type,
          balance: Number(acc.balance) || 0,
          goal: acc.goal != null ? Number(acc.goal) : 0,
          desc: acc.purpose || '',
          bank: bank.name,
          scope: bank.scope || '',
          color,
          icon,
          updatedAt: new Date().toISOString(),
          deletedAt: null
        });
        applied.buckets++;
      });
    });

    // 3) Cronograma de parcelas/faturas do cartao -> bills + cardInstallments.
    const insts = json.card_installments_schedule || [];
    insts.forEach((it) => {
      const id = 'installment_' + it.month;
      PF.data.createItem(state, 'bills', {
        id,
        name: 'Fatura Cartao — ' + it.month,
        amount: Number(it.amount) || 0,
        recurring: false,
        paid: it.status === 'paid',
        dueDay: 10,
        month: it.month,
        source: 'card_installments',
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      PF.data.createItem(state, 'cardInstallments', {
        id,
        month: it.month,
        amount: Number(it.amount) || 0,
        status: it.status || 'future',
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      applied.installments++;
      applied.bills++;
    });

    // 4) 24 itens do cartao -> cardItems (dedup por id estabelevel).
    const cardItems = json.card_statement_items || [];
    cardItems.forEach((it) => {
      PF.data.createItem(state, 'cardItems', {
        id: it.id || stableId(it),
        date: it.date || '',
        title: it.title || '',
        amount: Number(it.amount) || 0,
        type: 'card',
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      applied.cardItems++;
    });

    // 5) 68 itens do extrato -> statementItems (dedup por id do JSON).
    const stmtItems = json.checking_statement_items || [];
    stmtItems.forEach((it) => {
      PF.data.createItem(state, 'statementItems', {
        id: it.id || stableId(it),
        date: it.date || '',
        description: it.description || '',
        amount: Number(it.amount) || 0,
        type: 'statement',
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      applied.statementItems++;
    });

    // 6) Dividas separadas (ex.: ventilador de terceiro) -> debts.
    const debts = json.separate_debts || [];
    debts.forEach((it) => {
      PF.data.createItem(state, 'debts', {
        id: it.id,
        name: it.title,
        original: Number(it.amount) || 0,
        balance: Number(it.amount) || 0,
        scope: it.scope || '',
        separate: true,
        mode: 'cash',
        logs: [],
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      applied.debts++;
    });

    // 7) Guarda expected_totals para a conciliacao exibida ao usuario.
    state._lastImportTotals = et;
    state._lastImportReference = json.reference_date || '';

    PF.saveState();
    return { ok: true, applied, reconciliation: buildReconciliation(state, et, applied) };
  }

  function buildReconciliation(state, et, applied) {
    const checkingTotal = state.buckets
      .filter(b => b.type === 'checking')
      .reduce((s, b) => s + (Number(b.balance) || 0), 0);
    const boxesTotal = state.buckets
      .filter(b => b.type === 'box')
      .reduce((s, b) => s + (Number(b.balance) || 0), 0);
    const card10m = state.cardInstallments.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const cardNet = state.cardItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const stmtNet = state.statementItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const separateDebts = state.debts.filter(d => d.separate).reduce((s, d) => s + (Number(d.balance) || 0), 0);

    const cmp = (label, got, expected) => ({
      label, got: Number(got || 0), expected: Number(expected || 0),
      ok: Math.abs(Number(got || 0) - Number(expected || 0)) < 0.01
    });

    return [
      cmp('Caixa (contas corrente)', checkingTotal, et.cash_total),
      cmp('Caixinhas', boxesTotal, et.boxes_total),
      cmp('Cartao — 10 meses (parcelas)', card10m, et.card_10m_total),
      cmp('Cartao — 24 itens (CSV)', cardNet, et.card_csv_net),
      cmp('Extrato — 68 itens (CSV)', stmtNet, et.statement_csv_net),
      cmp('Dividas separadas', separateDebts, et.separate_debts_total),
    ];
  }

  // Aplica JSON schema pimentafin-lista-compra-v1 (Gemini -> site) em state.shoppingList.
  // Retorna { ok, applied }.
  function importShoppingList(json) {
    if (!json || json.schema !== 'pimentafin-lista-compra-v1') {
      return { ok: false, error: 'Schema invalido: esperado "pimentafin-lista-compra-v1".' };
    }
    if (!isAuthenticated()) {
      return { ok: false, error: 'Faça login com o Google para importar nesta conta.' };
    }
    const state = PF.state;

    const items = json.items || [];
    let applied = 0;
    items.forEach((it) => {
      PF.data.createItem(state, 'shoppingList', {
        id: it.id || PF.uid(),
        item: it.item || '',
        category: it.category || 'outros',
        store: it.store || '',
        qty: Number(it.qty) || 1,
        price: Number(it.price) || 0,
        link: it.link || null,
        notes: it.notes || '',
        updatedAt: new Date().toISOString(),
        deletedAt: null
      });
      applied++;
    });
    PF.saveState();
    return { ok: true, applied };
  }

  // ---------- UI do importador pimentafin-import-v1 ----------
  function openImportModal(jsonOpt) {
    if (!isAuthenticated()) {
      PF.toast('Faça login com o Google antes de importar.', 'error');
      return;
    }
    PF.openModal(`
      <div class="p-6 space-y-4 max-w-lg w-full">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Importar dados (conta autenticada)</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Aplica o arquivo <code class="bg-slate-100 dark:bg-slate-800 px-1 rounded">pimentafin-import-completo-2026-12-28.json</code> (schema <code class="bg-slate-100 dark:bg-slate-800 px-1 rounded">pimentafin-import-v1</code>) somente na sua conta do Google.
        </p>

        <div class="space-y-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Arquivo JSON</label>
            <div class="flex gap-2">
              <button id="btn-import-try-local" class="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition">
                Carregar <span id="local-file-name" class="text-slate-400">(${IMPORT_FILE})</span>
              </button>
              <label class="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900 transition">
                Selecionar arquivo
                <input id="input-import-file" type="file" accept=".json" class="hidden" />
              </label>
            </div>
            <p id="local-file-status" class="text-[10px] text-slate-400 mt-1"></p>
          </div>

          <div id="import-preview" class="hidden p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-700 dark:text-slate-300">Pre-visualizacao</span>
              <span class="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Schema valido</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-[10px]">
              <div><span class="block text-slate-500">Bancos</span><span id="prev-banks" class="font-mono text-slate-800 dark:text-slate-200">-</span></div>
              <div><span class="block text-slate-500">Parcelas cartao</span><span id="prev-installments" class="font-mono text-slate-800 dark:text-slate-200">-</span></div>
              <div><span class="block text-slate-500">Itens cartao (24)</span><span id="prev-carditems" class="font-mono text-slate-800 dark:text-slate-200">-</span></div>
              <div><span class="block text-slate-500">Extrato (68)</span><span id="prev-stmtitems" class="font-mono text-slate-800 dark:text-slate-200">-</span></div>
            </div>
          </div>

          <div id="import-actions" class="hidden flex justify-end gap-2">
            <button type="button" data-action="cancel-import" class="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs">Cancelar</button>
            <button type="button" data-action="apply-import" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold">Aplicar importacao</button>
          </div>

          <div id="import-result" class="hidden p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 space-y-2">
            <h4 class="text-xs font-bold text-emerald-700 dark:text-emerald-400">Resultado da importacao</h4>
            <div id="import-result-detail" class="text-xs text-slate-700 dark:text-slate-300 space-y-1"></div>
          </div>

          <div id="import-reconciliation" class="hidden p-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-2">
            <h4 class="text-xs font-bold text-amber-800 dark:text-amber-300">Conciliacao vs expected_totals</h4>
            <div id="import-reconciliation-rows" class="text-xs space-y-1"></div>
          </div>
        </div>
      </div>
    `);

    let loadedJson = jsonOpt || null;

    if (loadedJson) {
      showPreview(loadedJson);
    } else {
      // Tenta carregar o arquivo local automaticamente (servidor de desenvolvimento).
      document.getElementById('btn-import-try-local').addEventListener('click', async () => {
        const statusEl = document.getElementById('local-file-status');
        try {
          const res = await fetch(IMPORT_FILE, { cache: 'no-store' });
          if (!res.ok) throw new Error('Arquivo nao acessivel via HTTP (' + res.status + ')');
          const text = await res.text();
          loadedJson = JSON.parse(text);
          statusEl.textContent = 'Arquivo local encontrado.';
          statusEl.className = 'text-[10px] text-emerald-600 dark:text-emerald-400 mt-1';
          showPreview(loadedJson);
        } catch (e) {
          statusEl.textContent = 'Nao encontrado localmente — selecione o arquivo manualmente.';
          statusEl.className = 'text-[10px] text-rose-600 dark:text-rose-400 mt-1';
        }
      });
    }

    document.getElementById('input-import-file').addEventListener('change', (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => {
        try {
          loadedJson = JSON.parse(String(ev.target.result));
          document.getElementById('local-file-status').textContent = 'Arquivo selecionado: ' + f.name;
          document.getElementById('local-file-status').className = 'text-[10px] text-emerald-600 dark:text-emerald-400 mt-1';
          showPreview(loadedJson);
        } catch { PF.toast('JSON invalido.', 'error'); }
      };
      r.readAsText(f);
    });

    function showPreview(json) {
      document.getElementById('import-preview').classList.remove('hidden');
      document.getElementById('prev-banks').textContent = (json.banks || []).length;
      document.getElementById('prev-installments').textContent = (json.card_installments_schedule || []).length;
      document.getElementById('prev-carditems').textContent = (json.card_statement_items || []).length;
      document.getElementById('prev-stmtitems').textContent = (json.checking_statement_items || []).length;
      document.getElementById('import-actions').classList.remove('hidden');
    }

    document.querySelectorAll('[data-action="apply-import"]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!loadedJson) { PF.toast('Selecione um arquivo JSON primeiro.', 'error'); return; }
        const res = applyImport(loadedJson);
        if (!res.ok) { PF.toast(res.error, 'error'); return; }
        document.getElementById('import-actions').classList.add('hidden');
        document.getElementById('import-result').classList.remove('hidden');
        document.getElementById('import-reconciliation').classList.remove('hidden');
        const detail = document.getElementById('import-result-detail');
        detail.innerHTML = `
          <div class="flex justify-between"><span>Buckets</span><span class="font-mono">${res.applied.buckets}</span></div>
          <div class="flex justify-between"><span>Parcelas/faturas</span><span class="font-mono">${res.applied.bills}</span></div>
          <div class="flex justify-between"><span>Itens do cartao</span><span class="font-mono">${res.applied.cardItems}</span></div>
          <div class="flex justify-between"><span>Itens do extrato</span><span class="font-mono">${res.applied.statementItems}</span></div>
          <div class="flex justify-between"><span>Dividas separadas</span><span class="font-mono">${res.applied.debts}</span></div>
        `;
        const rows = document.getElementById('import-reconciliation-rows');
        rows.innerHTML = res.reconciliation.map(r => `
          <div class="flex justify-between ${r.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
            <span>${r.label}</span>
            <span class="font-mono">${PF.fmtBRL(r.got)} ${r.ok ? '✓' : ('≠ ' + PF.fmtBRL(r.expected))}</span>
          </div>
        `).join('');
        PF.saveState(); PF.closeModal(); PF.toast('Importacao aplicada com sucesso!'); PF.render();
      });
    });

    document.querySelectorAll('[data-action="cancel-import"]').forEach(btn => {
      btn.addEventListener('click', () => PF.closeModal());
    });
  }

  window.PF = window.PF || {};
  PF.import = { openImportModal, applyImport, importShoppingList };
})();
