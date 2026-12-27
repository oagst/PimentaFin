(() => {
  let editingIncomeId = null;
  let editingExitId = null;

  PF.register('income', {
    render() {
      const state = PF.state;
      return `
        <div class="grid grid-cols-1 lg:grid-cols-5 gap-6 fade-in">
          <!-- Formulário de Entrada -->
          <form id="form-income" class="lg:col-span-3 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div>
              <h2 class="text-lg font-bold">Lançar Recebimento (Distribuidor 1/3 + 2/3)</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">Todo valor que entrar já separa automaticamente <strong>33,33% para a Faculdade</strong>. Os <strong>2/3 restantes</strong> você distribui nas caixinhas pela ordem de prioridade.</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Origem / Cliente</label>
                <input name="source" id="inc-source" required placeholder="Ex.: Job Clínica, Edição YouTube, Freela..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Data</label>
                <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Valor recebido (R$)</label>
              <input name="amount" id="inc-amount" type="number" step="0.01" min="0.01" required placeholder="Ex.: 900,00" class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-bold tabular focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">1/3 Faculdade (Auto)</p>
                <p id="preview-fac" class="text-xl font-bold tabular text-emerald-600 dark:text-emerald-400 mt-0.5">R$ 0,00</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/60">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">2/3 Restantes</p>
                <p id="preview-rest" class="text-xl font-bold tabular mt-0.5">R$ 0,00</p>
              </div>
            </div>

            <div class="space-y-2 pt-2">
              <div class="flex items-center justify-between">
                <p class="text-xs font-semibold text-slate-500 dark:text-slate-400">Distribuir os 2/3 restantes (ordem de prioridade):</p>
                <button type="button" id="btn-auto-fill-priority" class="text-xs font-semibold text-orange-500 hover:underline">Sugerir automático</button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                ${state.buckets.filter(b => b.id !== 'faculdade').sort((a, b) => a.priority - b.priority).map(b => `
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div class="min-w-0">
                      <p class="text-xs font-semibold truncate">${PF.esc(b.name)}</p>
                      <p class="text-[10px] text-slate-500">${PF.esc(b.bank)}</p>
                    </div>
                    <input type="number" step="0.01" min="0" data-alloc-bucket="${b.id}" value="0" class="w-24 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs font-semibold tabular focus:outline-none focus:ring-2 focus:ring-orange-500/40" />
                  </div>
                `).join('')}
              </div>
              <p id="alloc-status" class="text-xs text-slate-500 dark:text-slate-400 tabular">Restam R$ 0,00 para alocar.</p>
            </div>

            <button type="submit" class="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm transition shadow-lg shadow-emerald-500/20">
              Confirmar Recebimento & Atualizar Caixinhas
            </button>
          </form>

          <!-- Histórico de Entradas -->
          <div class="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
            <h3 class="font-bold text-base mb-1">Histórico de Entradas</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">Últimos recebimentos lançados no sistema</p>
            ${state.incomes.length === 0 ? `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-center text-sm text-slate-500 dark:text-slate-400 gap-2">
                <i data-lucide="inbox" class="w-8 h-8 opacity-40"></i>
                <span>Nenhuma entrada lançada ainda.</span>
              </div>
            ` : `
              <div class="divide-y divide-slate-100 dark:divide-slate-800/60 overflow-y-auto max-h-[460px]">
                ${state.incomes.slice().reverse().map(inc => {
                  const isEditing = editingIncomeId === inc.id;
                  return `
                  <div class="py-3 flex items-start justify-between gap-2 ${isEditing ? 'bg-amber-50/40 dark:bg-amber-900/30 rounded-xl p-2' : ''}">
                    ${isEditing ? `
                      <div class="min-w-0 flex-1">
                        <input name="edit-source" value="${PF.esc(inc.source)}" class="w-full text-sm font-semibold truncate border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-800" />
                        <input name="edit-amount" value="${inc.amount}" class="w-full text-sm tabular border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-800" />
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${PF.fmtDateBR(inc.date)} • Faculdade: <strong class="text-emerald-500">${PF.fmtBRL(inc.facultyShare)}</strong></p>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button data-save-income="${inc.id}" class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hover:underline px-1.5">Salvar</button>
                        <button data-cancel-income="${inc.id}" class="text-xs text-slate-500 dark:text-slate-400 hover:underline px-1.5">Cancelar</button>
                      </div>
                    ` : `
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">${PF.esc(inc.source)}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${PF.fmtDateBR(inc.date)} • Faculdade: <strong class="text-emerald-500">${PF.fmtBRL(inc.facultyShare)}</strong></p>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-sm font-bold text-emerald-500 tabular">+${PF.fmtBRL(inc.amount)}</span>
                        <button data-edit-income="${inc.id}" class="text-xs text-blue-500 dark:text-blue-400 hover:underline px-1">Editar</button>
                        <button data-del-income="${inc.id}" class="text-xs text-rose-500 dark:text-rose-400 hover:underline px-1">Apagar</button>
                      </div>
                    `}
                  </div>
                  `;
                }).join('')}
              </div>
            `}
            <p class="text-[10px] text-rose-500 dark:text-rose-400 mt-2 italic">Aviso: apagar ou editar uma entrada <strong>não estorna automaticamente</strong> os saldos já alocados nas caixinhas (Faculdade, Reinvestimento, etc.). Ajuste manualmente se necessário.</p>
          </div>
        </div>

        <!-- === Saídas === -->
        <div class="mt-6 grid grid-cols-1 lg:grid-cols-5 gap-6 fade-in">
          <div class="lg:col-span-3 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/80 shadow-sm space-y-4 border-l-4 border-blue-500">
            <div class="flex items-center gap-2 mb-1">
              <i data-lucide="credit-card" class="w-5 h-5 text-blue-500"></i>
              <h2 class="text-lg font-bold text-blue-600 dark:text-blue-400">Lançar Saída</h2>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">Registre despesas avulsas que não são contas fixas (ex.: material de cinema, transporte extra, alimentação em set).</p>

            <form id="form-exit" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="sm:col-span-2">
                  <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Descrição</label>
                  <input name="desc" id="exit-desc" required placeholder="Ex.: Amaran 200D, almoço set, combustível..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Data</label>
                  <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Valor da saída (R$)</label>
                <input name="amount" id="exit-amount" type="number" step="0.01" min="0.01" required placeholder="Ex.: 150,00" class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-bold tabular text-rose-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
              </div>
              <button type="submit" class="w-full py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition shadow-lg shadow-blue-500/20">
                Registrar Saída
              </button>
            </form>
          </div>

          <!-- Histórico de Saídas -->
          <div class="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/80 shadow-sm flex flex-col border-l-4 border-blue-500">
            <h3 class="font-bold text-base mb-1 text-blue-600 dark:text-blue-400">Histórico de Saídas</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">Últimas saídas lançadas no sistema</p>
            ${state.exits.length === 0 ? `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-center text-sm text-slate-500 dark:text-slate-400 gap-2">
                <i data-lucide="minus" class="w-8 h-8 opacity-40"></i>
                <span>Nenhuma saída lançada ainda.</span>
              </div>
            ` : `
              <div class="divide-y divide-slate-100 dark:divide-slate-800/60 overflow-y-auto max-h-[460px]">
                ${state.exits.slice().reverse().map(ex => {
                  const isEditing = editingExitId === ex.id;
                  return `
                  <div class="py-3 flex items-start justify-between gap-2 ${isEditing ? 'bg-blue-50/40 dark:bg-blue-900/30 rounded-xl p-2' : ''}">
                    ${isEditing ? `
                      <div class="min-w-0 flex-1">
                        <input name="edit-exit-desc" value="${PF.esc(ex.desc)}" class="w-full text-sm font-semibold truncate border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-800" />
                        <input name="edit-exit-amount" value="${ex.amount}" class="w-full text-sm tabular border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-800" />
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${PF.fmtDateBR(ex.date)}</p>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button data-save-exit="${ex.id}" class="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline px-1.5">Salvar</button>
                        <button data-cancel-exit="${ex.id}" class="text-xs text-slate-500 dark:text-slate-400 hover:underline px-1.5">Cancelar</button>
                      </div>
                    ` : `
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">${PF.esc(ex.desc)}</p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${PF.fmtDateBR(ex.date)}</p>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-sm font-bold text-rose-600 tabular">−${PF.fmtBRL(ex.amount)}</span>
                        <button data-edit-exit="${ex.id}" class="text-xs text-blue-500 dark:text-blue-400 hover:underline px-1">Editar</button>
                        <button data-del-exit="${ex.id}" class="text-xs text-rose-500 dark:text-rose-400 hover:underline px-1">Apagar</button>
                      </div>
                    `}
                  </div>
                  `;
                }).join('')}
              </div>
            `}
            <p class="text-[10px] text-rose-500 dark:text-rose-400 mt-2 italic">Aviso: apagar ou editar uma saída <strong>não estorna automaticamente</strong> saldos das caixinhas. Ajuste manualmente se necessário.</p>
          </div>

          <!-- Importar Saídas da IA -->
          <div class="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
            <h3 class="font-bold text-base mb-1">Importar Saídas da IA</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-3">Cole aqui a resposta da IA com suas saídas e importe em lote.</p>

            <button id="btn-copy-exit-template" class="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition mb-3 flex items-center justify-center gap-2">
              <i data-lucide="copy" class="w-4 h-4"></i> Copiar padrão p/ IA
            </button>

            <textarea id="exit-import-text" rows="6" placeholder='Exemplo:
- Compra de cabo XLR, 45,00, 2026-12-26
- Almoço equipe, 68,50, 2026-12-27
- Combustível locação, 120,00, 2026-12-27' class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 mb-3"></textarea>

            <div id="exit-import-preview" class="mt-2 text-xs text-slate-500 dark:text-slate-400 max-h-32 overflow-y-auto"></div>

            <button id="btn-import-exits" class="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold text-sm transition disabled:opacity-50 disabled:pointer-events-none">
              Importar Saídas Validadas
            </button>
          </div>
        </div>
      `;
    },

    bind() {
      const incAmt = document.getElementById('inc-amount');
      if (!incAmt) return;

      const updateIncPreview = () => {
        const val = Math.max(0, parseFloat(incAmt.value) || 0);
        const fac = val / 3;
        const rest = val - fac;
        document.getElementById('preview-fac').textContent = PF.fmtBRL(fac);
        document.getElementById('preview-rest').textContent = PF.fmtBRL(rest);

        let allocated = 0;
        document.querySelectorAll('[data-alloc-bucket]').forEach(inp => {
          allocated += Math.max(0, parseFloat(inp.value) || 0);
        });

        const left = Number((rest - allocated).toFixed(2));
        const st = document.getElementById('alloc-status');
        if (st) {
          st.textContent = Math.abs(left) < 0.02
            ? 'Tudo alocado certinho!'
            : left > 0
              ? `Restam ${PF.fmtBRL(left)} para alocar.`
              : `Passou ${PF.fmtBRL(Math.abs(left))} dos 2/3 restantes.`;
          st.className = `text-xs tabular font-medium ${left < -0.02 ? 'text-rose-500' : Math.abs(left) < 0.02 && val > 0 ? 'text-emerald-500' : 'text-slate-500 dark:text-slate-400'}`;
        }
      };

      incAmt.addEventListener('input', updateIncPreview);
      document.querySelectorAll('[data-alloc-bucket]').forEach(i => i.addEventListener('input', updateIncPreview));

      document.getElementById('btn-auto-fill-priority')?.addEventListener('click', () => {
        const val = Math.max(0, parseFloat(incAmt.value) || 0);
        let rem = val - val / 3;
        const setAlloc = (id, v) => {
          const el = document.querySelector(`[data-alloc-bucket="${id}"]`);
          if (el) el.value = v.toFixed(2);
        };
        document.querySelectorAll('[data-alloc-bucket]').forEach(el => { el.value = '0'; });
        const take = (id, amt) => {
          const x = Math.max(0, Math.min(rem, amt));
          setAlloc(id, x);
          rem -= x;
        };
        take('fatura', 150);
        take('reinvestimento', 250);
        take('reserva_pessoal', rem * 0.35);
        take('dia_a_dia', rem * 0.65);
        take('lazer', rem);
        updateIncPreview();
      });

      document.getElementById('form-income')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const val = Math.max(0.01, parseFloat(fd.get('amount')) || 0);
        const fac = Number((val / 3).toFixed(2));
        const facB = PF.state.buckets.find(b => b.id === 'faculdade');
        if (facB) facB.balance = Number((facB.balance + fac).toFixed(2));

        document.querySelectorAll('[data-alloc-bucket]').forEach(inp => {
          const amt = Math.max(0, parseFloat(inp.value) || 0);
          const b = PF.state.buckets.find(x => x.id === inp.dataset.allocBucket);
          if (b && amt > 0) b.balance = Number((b.balance + amt).toFixed(2));
        });

        PF.state.monthRevenueSoFar = Number(((PF.state.monthRevenueSoFar || 0) + val).toFixed(2));
        PF.state.incomes.push({
          id: PF.uid(),
          date: fd.get('date'),
          source: fd.get('source').trim(),
          amount: val,
          facultyShare: fac,
          updatedAt: new Date().toISOString()
        });
        PF.saveState();
        PF.toast(`Entrada de ${PF.fmtBRL(val)} distribuída! (${PF.fmtBRL(fac)} pra Faculdade)`);
        PF.render();
      });

      // Editar Entrada
      document.querySelectorAll('[data-edit-income]').forEach(btn => {
        btn.addEventListener('click', () => { editingIncomeId = btn.dataset.editIncome; PF.render(); });
      });
      document.querySelectorAll('[data-cancel-income]').forEach(btn => {
        btn.addEventListener('click', () => { editingIncomeId = null; PF.render(); });
      });
      document.querySelectorAll('[data-save-income]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.saveIncome;
          const inc = PF.state.incomes.find(x => x.id === id);
          if (!inc) return;
          const row = btn.closest('div.py-3');
          const srcInp = row.querySelector('input[name="edit-source"]');
          const amtInp = row.querySelector('input[name="edit-amount"]');
          const val = Math.max(0.01, parseFloat(amtInp.value) || 0);
          const fac = Number((val / 3).toFixed(2));
          inc.source = srcInp.value.trim() || inc.source;
          inc.amount = val;
          inc.facultyShare = fac;
          inc.updatedAt = new Date().toISOString();
          editingIncomeId = null;
          PF.saveState();
          PF.toast('Entrada atualizada!');
          PF.render();
        });
      });

      // Apagar Entrada
      document.querySelectorAll('[data-del-income]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!confirm('Tem certeza que deseja apagar esta entrada? Isso não estorna os saldos já alocados nas caixinhas.')) return;
          const id = btn.dataset.delIncome;
          if (!PF.state.deleted_ids) PF.state.deleted_ids = {};
          if (!PF.state.deleted_ids.incomes) PF.state.deleted_ids.incomes = [];
          if (!PF.state.deleted_ids.incomes.includes(id)) PF.state.deleted_ids.incomes.push(id);
          PF.state.incomes = PF.state.incomes.filter(x => x.id !== id);
          PF.saveState();
          PF.toast('Entrada removida.');
          PF.render();
        });
      });

      // === Saídas ===
      document.getElementById('form-exit')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const val = Math.max(0.01, parseFloat(fd.get('amount')) || 0);
        PF.state.exits.push({
          id: PF.uid(),
          date: fd.get('date'),
          desc: fd.get('desc').trim(),
          amount: val,
          updatedAt: new Date().toISOString()
        });
        PF.saveState();
        PF.toast(`Saída de ${PF.fmtBRL(val)} registrada!`);
        PF.render();
      });

      // Editar Saída
      document.querySelectorAll('[data-edit-exit]').forEach(btn => {
        btn.addEventListener('click', () => { editingExitId = btn.dataset.editExit; PF.render(); });
      });
      document.querySelectorAll('[data-cancel-exit]').forEach(btn => {
        btn.addEventListener('click', () => { editingExitId = null; PF.render(); });
      });
      document.querySelectorAll('[data-save-exit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.saveExit;
          const ex = PF.state.exits.find(x => x.id === id);
          if (!ex) return;
          const row = btn.closest('div.py-3');
          const descInp = row.querySelector('input[name="edit-exit-desc"]');
          const amtInp = row.querySelector('input[name="edit-exit-amount"]');
          ex.desc = descInp.value.trim() || ex.desc;
          ex.amount = Math.max(0.01, parseFloat(amtInp.value) || 0);
          ex.updatedAt = new Date().toISOString();
          editingExitId = null;
          PF.saveState();
          PF.toast('Saída atualizada!');
          PF.render();
        });
      });

      // Apagar Saída
      document.querySelectorAll('[data-del-exit]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!confirm('Tem certeza que deseja apagar esta saída? Isso não estorna saldos das caixinhas.')) return;
          const id = btn.dataset.delExit;
          if (!PF.state.deleted_ids) PF.state.deleted_ids = {};
          if (!PF.state.deleted_ids.exits) PF.state.deleted_ids.exits = [];
          if (!PF.state.deleted_ids.exits.includes(id)) PF.state.deleted_ids.exits.push(id);
          PF.state.exits = PF.state.exits.filter(x => x.id !== id);
          PF.saveState();
          PF.toast('Saída removida.');
          PF.render();
        });
      });

      // === Importar Saídas da IA ===
      const tmplBtn = document.getElementById('btn-copy-exit-template');
      const textArea = document.getElementById('exit-import-text');
      const preview = document.getElementById('exit-import-preview');
      const importBtn = document.getElementById('btn-import-exits');

      const exitTemplate = `- Compra de equipamento, 1200,00, 2026-12-26
- Almoço em set, 68,50, 2026-12-27
- Combustível locação, 120,00, 2026-12-27`;

      if (tmplBtn) tmplBtn.addEventListener('click', () => {
        PF.copyText(exitTemplate);
        PF.toast('Padrão copiado para a área de transferência!');
      });

      const parseExits = (text) => {
        const lines = text.split('\n');
        const exits = [];
        const errors = [];
        lines.forEach((line, idx) => {
          const t = line.trim();
          if (!t) return;
          // Remove marcador de lista
          const clean = t.replace(/^[-*•]\s*/, '');
          const parts = clean.split(',').map(p => p.trim());
          if (parts.length < 2) {
            errors.push(`Linha ${idx + 1}: formato inválido (esperado: descricao, valor, data)`);
            return;
          }
          const desc = parts[0];
          const amount = parseFloat(parts[1].replace(',', '.'));
          const date = parts[2] || new Date().toISOString().split('T')[0];
          if (!desc || isNaN(amount) || amount <= 0) {
            errors.push(`Linha ${idx + 1}: valor inválido`);
            return;
          }
          exits.push({ desc, amount, date });
        });
        return { exits, errors };
      };

      const renderPreview = () => {
        const { exits, errors } = parseExits(textArea.value);
        if (!exits.length && !errors.length) { preview.innerHTML = ''; importBtn.disabled = true; return; }
        let html = '';
        if (errors.length) {
          html += `<div class="text-rose-500 mb-2">${errors.map(e => `• ${e}`).join('<br>')}</div>`;
        }
        html += `<div class="text-sm">${exits.length} saída(s) válida(s) pronta(s) para importar:</div>`;
        html += exits.map(e => `<div class="flex justify-between text-xs border-b border-slate-100 dark:border-slate-700/40 py-1"><span class="truncate">${PF.esc(e.desc)}</span><span class="tabular text-rose-600">−${PF.fmtBRL(e.amount)}</span><span class="text-slate-400">${e.date}</span></div>`).join('');
        preview.innerHTML = html;
        importBtn.disabled = errors.length > 0 || exits.length === 0;
      };

      if (textArea) textArea.addEventListener('input', renderPreview);

      if (importBtn) importBtn.addEventListener('click', () => {
        const { exits } = parseExits(textArea.value);
        if (!exits.length) return;
        if (!confirm(`Importar ${exits.length} saída(s)? Isso não altera saldos das caixinhas.`)) return;
        const now = new Date().toISOString();
        exits.forEach(e => {
          // Deduplicar por descricao + data + valor já existentes
          const existe = PF.state.exits.some(x => x.desc === e.desc && x.amount === e.amount && x.date === e.date);
          if (!existe) {
            PF.state.exits.push({ id: PF.uid(), date: e.date, desc: e.desc, amount: e.amount, updatedAt: now });
          }
        });
        PF.saveState();
        textArea.value = '';
        renderPreview();
        PF.toast(`${exits.length} saída(s) importada(s)!`);
        PF.render();
      });
    }
  });
})();
