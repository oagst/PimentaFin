(() => {
  let editingIncomeId = null;
  let editingExitId = null;

  PF.register('income', {
    render() {
      const state = PF.state;
      const incomes = PF.data ? PF.data.activeItems(state, 'incomes') : (state.incomes || []);
      const exits = PF.data ? PF.data.activeItems(state, 'exits') : (state.exits || []);
      const sideScopeOf = (side) => side === 'A' ? 'Pessoal' : 'Profissional';
      const sideLabelOf = (side) => side === 'A' ? 'Lado A — Pessoal' : 'Lado B — Profissional';
      const renderSideList = (side) => {
        const scope = sideScopeOf(side);
        const buckets = (state.buckets || [])
          .filter(b => {
            if (b.side === side) return true;
            // Fallback seguro: caixinhas antigas/importadas sem `side` mapeiam por `scope`
            // (Pessoal -> Lado A, Profissional -> Lado B) para nunca ficar vazia quando existirem buckets.
            if (!b.side && b.scope === scope) return true;
            return false;
          })
          .sort((a, b) => (a.priority || 99) - (b.priority || 99));
        if (!buckets.length) {
          return `
            <div class="text-[10px] pf-text-paper-soft p-2 text-center">Sem caixinhas no ${sideLabelOf(side)}.</div>
            <button type="button" data-new-side-bucket="${side}" class="w-full py-2 px-3 rounded-lg border border-dashed pf-border-paper text-xs pf-text-paper-soft hover:bg-red/10 transition mt-2 flex items-center justify-center gap-1">
              <i data-lucide="plus" class="w-3 h-3"></i> + Nova Caixinha
            </button>
          `;
        }
        return buckets.map(b => {
          const hasSide = !!b.side;
          return `
            <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg pf-bg-surface border pf-border-paper ${!hasSide ? 'bg-amber-50/40 dark:bg-amber-900/30' : ''}">
              <div class="min-w-0">
                <p class="text-xs font-semibold truncate ${hasSide ? 'pf-text-paper' : 'text-amber-700 dark:text-amber-300'}">${PF.esc(b.name)}</p>
                <p class="text-[10px] pf-text-paper-soft">${PF.esc(b.bank || '—')}${!hasSide ? ' <span class="text-amber-500 font-bold">(sem lado — atribua abaixo)</span>' : ''}</p>
              </div>
              <div class="flex items-center gap-1">
                <input type="number" step="0.01" min="0" max="100" data-side-bucket="${b.id}" data-side="${side}" value="0" class="w-16 px-2 py-1 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular focus:outline-none focus:ring-2 focus:ring-orange-500/40" />
                ${!hasSide ? `
                  <select data-assign-side="${b.id}" class="w-16 px-1.5 py-1 rounded-lg pf-bg-surface border pf-border-paper text-xs pf-text-paper-soft focus:ring-2 focus:ring-orange-500/40">
                    <option value="">Atribuir lado</option>
                    <option value="A">Lado A (Pessoal)</option>
                    <option value="B">Lado B (Profissional)</option>
                  </select>
                ` : ''}
              </div>
            </div>
          `;
        }).join('') + `
          <button type="button" data-new-side-bucket="${side}" class="w-full py-2 px-3 rounded-lg border border-dashed pf-border-paper text-xs pf-text-paper-soft hover:bg-red/10 transition mt-2 flex items-center justify-center gap-1">
            <i data-lucide="plus" class="w-3 h-3"></i> + Nova Caixinha
          </button>
        `;
      };
      return `
        <div class="grid grid-cols-1 lg:grid-cols-5 gap-6 fade-in">
          <!-- Formulário de Entrada -->
          <form id="form-income" class="lg:col-span-3 p-6 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-4">
            <div>
              <h2 class="text-lg font-bold">Lançar Recebimento (Reserva + A/B + Caixinhas)</h2>
              <p class="text-xs pf-text-paper-soft">Distribuição em 3 etapas: reserva inicial → divisão A/B → caixinhas filhas. Cada lado soma no máximo 100% (cálculo nunca fica "mentiroso").</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Origem / Cliente</label>
                <input name="source" id="inc-source" required placeholder="Ex.: Job Clínica, Edição YouTube, Freela..." class="w-full px-3.5 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data</label>
                <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3.5 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor recebido (R$)</label>
              <input name="amount" id="inc-amount" type="number" step="0.01" min="0.01" required placeholder="Ex.: 900,00" class="w-full px-4 py-3 rounded-xl pf-bg-surface border pf-border-paper text-lg font-bold tabular focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
            </div>

            <!-- Etapa 1: reserva inicial -->
            <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-200 dark:border-amber-800/40">
              <p class="text-[11px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400 mb-2">Etapa 1 — Reserva inicial (opcional)</p>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Reserva do total (%)</label>
                  <input name="reservePct" type="number" step="0.01" min="0" max="100" value="0" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular focus:outline-none focus:ring-2 focus:ring-amber-500/40" />
                  <p class="text-[10px] pf-text-paper-soft mt-2">0% no modo zerado. Informe 33,33 para 1/3 Faculdade.</p>
                </div>
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Valor da reserva</label>
                  <p id="preview-reserve" class="text-xl font-bold tabular text-amber-600 dark:text-amber-400">R$ 0,00</p>
                </div>
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Após a reserva</label>
                  <p id="preview-after-reserve" class="text-xl font-bold tabular pf-text-paper-soft">R$ 0,00</p>
                </div>
                <div class="flex items-end">
                  <button type="button" id="btn-reset-calc" class="px-3 py-2 text-xs pf-text-paper-soft hover:text-rose-500">Limpar cálculo</button>
                </div>
              </div>
            </div>

            <!-- Etapa 2: divisão A/B -->
            <div class="p-4 rounded-xl bg-blue-500/10 border border-blue-200 dark:border-blue-800/40">
              <p class="text-[11px] font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400 mb-2">Etapa 2 — Divisão A/B do restante</p>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Lado A (%)</label>
                  <input name="sideAPct" type="number" step="0.01" min="0" max="100" value="50" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
                  <p id="preview-sideA" class="text-xl font-bold tabular text-blue-600 dark:text-blue-400">R$ 0,00</p>
                </div>
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Lado B (%)</label>
                  <input name="sideBPct" type="number" step="0.01" min="0" max="100" value="50" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
                  <p id="preview-sideB" class="text-xl font-bold tabular text-blue-600 dark:text-blue-400">R$ 0,00</p>
                </div>
                <div class="flex items-end gap-2">
                  <button type="button" id="btn-equal-ab" class="w-full px-3 py-2 text-xs pf-text-paper-soft pf-bg-surface rounded-lg hover:bg-red/10">50/50</button>
                </div>
                <div>
                  <label class="block text-xs pf-text-paper-soft mb-1">Soma A + B</label>
                  <p id="preview-ab-sum" class="text-xs font-semibold tabular pf-text-paper-soft">100%</p>
                </div>
              </div>
              <p id="ab-warn" class="text-[10px] text-rose-500 mt-2 hidden">A + B excede 100%. Ajuste antes de salvar.</p>
            </div>

            <!-- Etapa 3: caixinhas filhas -->
            <div class="space-y-2 pt-2">
              <div class="flex items-center justify-between">
                <p class="text-xs font-semibold pf-text-paper-soft">Etapa 3 — Caixinhas filhas (% de cada lado)</p>
                <button type="button" id="btn-notion-preset" class="text-xs font-semibold text-orange-500 hover:underline">Carregar modelo Notion (1/3 + 50/50)</button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p class="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">Lado A <span id="sideA-total" class="text-xs font-normal pf-text-paper-soft">—</span></p>
                  <div id="sideA-list" class="space-y-1.5 max-h-44 overflow-y-auto p-2 rounded-lg pf-bg-surface border pf-border-paper">
                    ${renderSideList('A')}
                  </div>
                  <p id="sideA-pct-sum" class="text-[10px] pf-text-paper-soft mt-1">Soma: 0%</p>
                </div>
                <div>
                  <p class="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">Lado B <span id="sideB-total" class="text-xs font-normal pf-text-paper-soft">—</span></p>
                  <div id="sideB-list" class="space-y-1.5 max-h-44 overflow-y-auto p-2 rounded-lg pf-bg-surface border pf-border-paper">
                    ${renderSideList('B')}
                  </div>
                  <p id="sideB-pct-sum" class="text-[10px] pf-text-paper-soft mt-1">Soma: 0%</p>
                </div>
              </div>
              <p id="alloc-status" class="text-xs pf-text-paper-soft tabular"></p>
            </div>

            <button type="submit" class="w-full py-3 rounded-xl pf-btn-red pf-shadow-hard text-white font-semibold text-sm transition">
              Confirmar Recebimento & Atualizar Caixinhas
            </button>
          </form>

          <!-- Histórico de Entradas -->
          <div class="lg:col-span-2 p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-col">
            <h3 class="font-bold text-base mb-1">Histórico de Entradas</h3>
            <p class="text-xs pf-text-paper-soft mb-4">Últimos recebimentos lançados no sistema</p>
            ${incomes.length === 0 ? `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-center text-sm pf-text-paper-soft gap-2">
                <i data-lucide="inbox" class="w-8 h-8 opacity-40"></i>
                <span>Nenhuma entrada lançada ainda.</span>
              </div>
            ` : `
              <div class="divide-[color:rgba(242,239,233,0.1)] overflow-y-auto max-h-[460px]">
                ${incomes.slice().reverse().map(inc => {
                  const isEditing = editingIncomeId === inc.id;
                  return `
                  <div class="py-3 flex items-start justify-between gap-2 ${isEditing ? 'bg-amber-50/40 dark:bg-amber-900/30 rounded-xl p-2' : ''}">
                    ${isEditing ? `
                      <div class="min-w-0 flex-1">
                        <input name="edit-source" value="${PF.esc(inc.source)}" class="w-full text-sm font-semibold truncate border pf-border-paper rounded-lg px-2 py-1 pf-bg-surface" />
                        <input name="edit-amount" value="${inc.amount}" class="w-full text-sm tabular border pf-border-paper rounded-lg px-2 py-1 pf-bg-surface" />
                        <p class="text-xs pf-text-paper-soft mt-1">${PF.fmtDateBR(inc.date)} • Faculdade: <strong class="text-emerald-500">${PF.fmtBRL(inc.facultyShare)}</strong></p>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button data-save-income="${inc.id}" class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hover:underline px-1.5">Salvar</button>
                        <button data-cancel-income="${inc.id}" class="text-xs pf-text-paper-soft hover:underline px-1.5">Cancelar</button>
                      </div>
                    ` : `
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">${PF.esc(inc.source)}</p>
                        <p class="text-xs pf-text-paper-soft">${PF.fmtDateBR(inc.date)} • Faculdade: <strong class="text-emerald-500">${PF.fmtBRL(inc.facultyShare)}</strong></p>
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
          <div class="lg:col-span-3 p-6 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-4 border-l-4 border-blue-500">
            <div class="flex items-center gap-2 mb-1">
              <i data-lucide="credit-card" class="w-5 h-5 text-blue-500"></i>
              <h2 class="text-lg font-bold text-blue-600 dark:text-blue-400">Lançar Saída</h2>
            </div>
            <p class="text-xs pf-text-paper-soft mb-4">Registre despesas avulsas que não são contas fixas (ex.: material de cinema, transporte extra, alimentação em set).</p>

            <form id="form-exit" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="sm:col-span-2">
                  <label class="block text-xs font-medium pf-text-paper-soft mb-1">Descrição</label>
                  <input name="desc" id="exit-desc" required placeholder="Ex.: Amaran 200D, almoço set, combustível..." class="w-full px-3.5 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
                </div>
                <div>
                  <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data</label>
                  <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3.5 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor da saída (R$)</label>
                <input name="amount" id="exit-amount" type="number" step="0.01" min="0.01" required placeholder="Ex.: 150,00" class="w-full px-4 py-3 rounded-xl pf-bg-surface border pf-border-paper text-lg font-bold tabular text-rose-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40" />
              </div>
              <button type="submit" class="w-full py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition shadow-lg shadow-blue-500/20">
                Registrar Saída
              </button>
            </form>
          </div>

          <!-- Histórico de Saídas -->
          <div class="lg:col-span-2 p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-col border-l-4 border-blue-500">
            <h3 class="font-bold text-base mb-1 text-blue-600 dark:text-blue-400">Histórico de Saídas</h3>
            <p class="text-xs pf-text-paper-soft mb-4">Últimas saídas lançadas no sistema</p>
            ${exits.length === 0 ? `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-center text-sm pf-text-paper-soft gap-2">
                <i data-lucide="minus" class="w-8 h-8 opacity-40"></i>
                <span>Nenhuma saída lançada ainda.</span>
              </div>
            ` : `
              <div class="divide-[color:rgba(242,239,233,0.1)] overflow-y-auto max-h-[460px]">
                ${exits.slice().reverse().map(ex => {
                  const isEditing = editingExitId === ex.id;
                  return `
                  <div class="py-3 flex items-start justify-between gap-2 ${isEditing ? 'bg-blue-50/40 dark:bg-blue-900/30 rounded-xl p-2' : ''}">
                    ${isEditing ? `
                      <div class="min-w-0 flex-1">
                        <input name="edit-exit-desc" value="${PF.esc(ex.desc)}" class="w-full text-sm font-semibold truncate border pf-border-paper rounded-lg px-2 py-1 pf-bg-surface" />
                        <input name="edit-exit-amount" value="${ex.amount}" class="w-full text-sm tabular border pf-border-paper rounded-lg px-2 py-1 pf-bg-surface" />
                        <p class="text-xs pf-text-paper-soft mt-1">${PF.fmtDateBR(ex.date)}</p>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button data-save-exit="${ex.id}" class="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline px-1.5">Salvar</button>
                        <button data-cancel-exit="${ex.id}" class="text-xs pf-text-paper-soft hover:underline px-1.5">Cancelar</button>
                      </div>
                    ` : `
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">${PF.esc(ex.desc)}</p>
                        <p class="text-xs pf-text-paper-soft">${PF.fmtDateBR(ex.date)}</p>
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
          <div class="lg:col-span-2 p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-col">
            <h3 class="font-bold text-base mb-1">Importar Saídas da IA</h3>
            <p class="text-xs pf-text-paper-soft mb-3">Cole aqui a resposta da IA com suas saídas e importe em lote.</p>

            <button id="btn-copy-exit-template" class="w-full py-2.5 px-4 rounded-xl border pf-border-paper text-sm font-semibold pf-text-paper-soft hover:bg-red/10 transition mb-3 flex items-center justify-center gap-2">
              <i data-lucide="copy" class="w-4 h-4"></i> Copiar padrão p/ IA
            </button>

            <textarea id="exit-import-text" rows="6" placeholder='Exemplo:
- Compra de cabo XLR, 45,00, 2026-12-26
- Almoço equipe, 68,50, 2026-12-27
- Combustível locação, 120,00, 2026-12-27' class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 mb-3"></textarea>

            <div id="exit-import-preview" class="mt-2 text-xs pf-text-paper-soft max-h-32 overflow-y-auto"></div>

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

      const c2 = (n) => Math.round((n || 0) * 100) / 100;
      const clamp = (n, mn, mx) => Math.min(mx, Math.max(mn, n || 0));

      const sideInputs = () => {
        const a = document.getElementsByName('sideAPct')[0];
        const b = document.getElementsByName('sideBPct')[0];
        return { a: a ? clamp(parseFloat(a.value) || 0, 0, 100) : 0, b: b ? clamp(parseFloat(b.value) || 0, 0, 100) : 0 };
      };

      const updateIncPreview = () => {
        const incAmtEl = document.getElementById('inc-amount');
        const val = c2(parseFloat(incAmtEl.value) || 0);
        const reservePct = clamp(parseFloat(document.getElementsByName('reservePct')[0]?.value) || 0, 0, 100);
        const { a: sideAPct, b: sideBPct } = sideInputs();

        const reserve = c2(val * reservePct / 100);
        const afterReserve = c2(val - reserve);

        const abSum = sideAPct + sideBPct;
        const abOverflow = abSum > 100;
        const sideAVal = c2(afterReserve * sideAPct / 100);
        const sideBVal = c2(afterReserve * sideBPct / 100);

        document.getElementById('preview-reserve').textContent = PF.fmtBRL(reserve);
        document.getElementById('preview-after-reserve').textContent = PF.fmtBRL(afterReserve);
        document.getElementById('preview-sideA').textContent = PF.fmtBRL(sideAVal);
        document.getElementById('preview-sideB').textContent = PF.fmtBRL(sideBVal);

        const abSumEl = document.getElementById('preview-ab-sum');
        abSumEl.textContent = `${abSum}%`;
        abSumEl.className = `text-xs font-semibold tabular ${abOverflow ? 'text-rose-500' : 'pf-text-paper-soft'}`;
        const abWarn = document.getElementById('ab-warn');
        if (abOverflow) { abWarn.textContent = `A + B excede 100% (${abSum}%). Ajuste antes de salvar.`; abWarn.classList.remove('hidden'); }
        else { abWarn.classList.add('hidden'); }

        document.getElementById('sideA-total').textContent = `(${PF.fmtBRL(sideAVal)})`;
        document.getElementById('sideB-total').textContent = `(${PF.fmtBRL(sideBVal)})`;

        // Soma dos % de cada lado nas caixinhas filhas (não pode estourar 100% do lado)
        let sumA = 0, sumB = 0;
        document.querySelectorAll('[data-side-bucket]').forEach(inp => {
          const pct = clamp(parseFloat(inp.value) || 0, 0, 100);
          inp.value = pct.toFixed(2);
          if (inp.dataset.side === 'A') sumA += pct; else if (inp.dataset.side === 'B') sumB += pct;
        });
        const sideAOverflow = sumA > 100;
        const sideBOverflow = sumB > 100;
        document.getElementById('sideA-pct-sum').textContent = `Soma: ${sumA.toFixed(2)}%`;
        document.getElementById('sideA-pct-sum').className = `text-[10px] pf-text-paper-soft mt-1 ${sideAOverflow ? 'text-rose-500' : ''}`;
        document.getElementById('sideB-pct-sum').textContent = `Soma: ${sumB.toFixed(2)}%`;
        document.getElementById('sideB-pct-sum').className = `text-[10px] pf-text-paper-soft mt-1 ${sideBOverflow ? 'text-rose-500' : ''}`;

        const status = [];
        if (abOverflow) status.push('A + B excede 100%');
        if (sideAOverflow) status.push('Lado A excede 100%');
        if (sideBOverflow) status.push('Lado B excede 100%');
        const st = document.getElementById('alloc-status');
        if (status.length) {
          st.textContent = status.join(' | ');
          st.className = 'text-xs tabular font-medium text-rose-500';
        } else if (val > 0) {
          st.textContent = 'Cálculo válido. Confirme para distribuir.';
          st.className = 'text-xs tabular font-medium text-emerald-500';
        } else {
          st.textContent = '';
          st.className = 'text-xs pf-text-paper-soft tabular';
        }
      };

      const bindCalcInputs = () => {
        document.getElementById('inc-amount')?.addEventListener('input', updateIncPreview);
        document.getElementsByName('reservePct')[0]?.addEventListener('input', updateIncPreview);
        document.getElementsByName('sideAPct')[0]?.addEventListener('input', updateIncPreview);
        document.getElementsByName('sideBPct')[0]?.addEventListener('input', updateIncPreview);
        document.querySelectorAll('[data-side-bucket]').forEach(i => i.addEventListener('input', updateIncPreview));
      };
      bindCalcInputs();
      updateIncPreview();

      // Criar nova caixinha para um lado (Etapa 3 de Entradas) — persiste no escopo do usuário (uid ou _anon)
      const openNewBucketModal = (side) => {
        const scope = side === 'A' ? 'Pessoal' : 'Profissional';
        PF.openModal(`
          <form id="form-new-bucket" class="p-6 space-y-4 max-w-md w-full">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Nova Caixinha — ${sideLabelOf(side)}</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <p class="text-xs pf-text-paper-soft">Persistida no escopo do usuário (${scope}) e no modo ${(PF.firebase && PF.firebase.uid) ? 'autenticado' : '_anon (zerado)'}.</p>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome</label>
                <input name="name" required placeholder="Ex.: Faculdade, Reinvestimento" class="w-full px-3 py-2.5 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Lado</label>
                <select name="side" class="w-full px-3 py-2.5 rounded-lg pf-bg-surface border pf-border-paper text-sm">
                  <option value="${side}" selected>${sideLabelOf(side)}</option>
                  <option value="${side === 'A' ? 'B' : 'A'}">${sideLabelOf(side === 'A' ? 'B' : 'A')}</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">% padrão</label>
                <input name="pct" type="number" step="0.01" min="0" max="100" value="0" class="w-full px-3 py-2.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-sm tabular" />
                <p class="text-[10px] pf-text-paper-soft mt-1">0% = sem percentual fixo</p>
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Meta opcional (R$)</label>
                <input name="goal" type="number" step="0.01" min="0" value="0" class="w-full px-3 py-2.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-sm tabular" />
              </div>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" data-close-modal class="px-4 py-2 rounded-lg border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
              <button type="submit" class="px-5 py-2 rounded-lg pf-btn-red text-white text-sm font-semibold">Criar Caixinha</button>
            </div>
          </form>
        `);
        document.getElementById('form-new-bucket').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const name = String(fd.get('name') || '').trim();
          const sideVal = String(fd.get('side') || side);
          const pct = Math.max(0, Math.min(100, parseFloat(fd.get('pct')) || 0));
          const goal = Math.max(0, parseFloat(fd.get('goal')) || 0);
          if (!name) { PF.toast('Informe o nome da caixinha.', 'error'); return; }
          const now = new Date().toISOString();
          PF.data.createItem(PF.state, 'buckets', {
            id: PF.uid(),
            name,
            side: sideVal,
            type: 'box',
            pct: pct || 0,
            goal,
            balance: 0,
            bank: '',
            scope: sideVal === 'A' ? 'Pessoal' : 'Profissional',
            color: '#8b5cf6',
            icon: 'squares',
            updatedAt: now,
            deletedAt: null
          });
          PF.saveState();
          PF.closeModal();
          PF.toast('Caixinha criada!');
          PF.render();
        });
      };

      document.querySelectorAll('[data-new-side-bucket]').forEach(btn => {
        btn.addEventListener('click', () => openNewBucketModal(btn.dataset.newSideBucket));
      });

      document.querySelectorAll('[data-assign-side]').forEach(select => {
        select.addEventListener('change', (e) => {
          const sideVal = e.target.value;
          if (!sideVal) return;
          const b = (PF.state.buckets || []).find(x => x.id === e.target.dataset.assignSide);
          if (b) { b.side = sideVal; b.scope = sideVal === 'A' ? 'Pessoal' : 'Profissional'; PF.saveState(); PF.render(); }
        });
      });

      document.getElementById('btn-equal-ab')?.addEventListener('click', () => {
        const a = document.getElementsByName('sideAPct')[0];
        const b = document.getElementsByName('sideBPct')[0];
        if (a) a.value = '50';
        if (b) b.value = '50';
        updateIncPreview();
      });

      document.getElementById('btn-reset-calc')?.addEventListener('click', () => {
        const r = document.getElementsByName('reservePct')[0];
        const a = document.getElementsByName('sideAPct')[0];
        const b = document.getElementsByName('sideBPct')[0];
        if (r) r.value = '0';
        if (a) a.value = '50';
        if (b) b.value = '50';
        document.querySelectorAll('[data-side-bucket]').forEach(i => { i.value = '0'; });
        updateIncPreview();
      });

      document.getElementById('btn-notion-preset')?.addEventListener('click', () => {
        const r = document.getElementsByName('reservePct')[0];
        const a = document.getElementsByName('sideAPct')[0];
        const b = document.getElementsByName('sideBPct')[0];
        if (r) r.value = '33.33';
        if (a) a.value = '50';
        if (b) b.value = '50';
        // Preset opcional (não grava no defaultState): apenas preenche esta tela.
        // Soma interna do Lado A não ultrapassa 100% — a validação acima bloqueia se passar.
        document.querySelectorAll('[data-side-bucket]').forEach(i => { i.value = '0'; });
        updateIncPreview();
        PF.toast('Modelo Notion aplicado: 1/3 reserva + 50/50 A/B.');
      });

      document.getElementById('form-income')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const val = c2(parseFloat(fd.get('amount')) || 0);
        if (val <= 0) { PF.toast('Informe um valor válido.', 'error'); return; }

        const reservePct = clamp(parseFloat(fd.get('reservePct')) || 0, 0, 100);
        const reserve = c2(val * reservePct / 100);
        const { a: sideAPct, b: sideBPct } = sideInputs();
        const abSum = sideAPct + sideBPct;
        if (abSum > 100) { PF.toast('A + B não pode exceder 100%.', 'error'); return; }
        const afterReserve = c2(val - reserve);
        const sideAVal = c2(afterReserve * sideAPct / 100);
        const sideBVal = c2(afterReserve * sideBPct / 100);

        // Caixinhas filhas: cada lado soma no máximo 100% do respectivo lado
        const allocations = [];
        let sideAUsed = 0, sideBUsed = 0;
        document.querySelectorAll('[data-side-bucket]').forEach(inp => {
          const pct = clamp(parseFloat(inp.value) || 0, 0, 100);
          const b = (PF.state.buckets || []).find(x => x.id === inp.dataset.sideBucket);
          if (!b || pct <= 0) return;
          const sideVal = inp.dataset.side === 'A' ? sideAVal : sideBVal;
          const amount = c2(sideVal * pct / 100);
          allocations.push({ bucketId: b.id, side: inp.dataset.side, pct: c2(pct), amount });
          if (inp.dataset.side === 'A') sideAUsed += amount; else sideBUsed += amount;
        });
        if (sideAUsed > sideAVal + 0.01 || sideBUsed > sideBVal + 0.01) {
          PF.toast('A soma das caixinhas excede o valor do respectivo lado.', 'error');
          return;
        }

        // Aplica saldos nas caixinhas filhas (Etapa 3). Reserva é registrada no item (não toca bucket automático).
        allocations.forEach(al => {
          const b = PF.state.buckets.find(x => x.id === al.bucketId);
          if (b) b.balance = c2((b.balance || 0) + al.amount);
        });

        PF.state.monthRevenueSoFar = c2((PF.state.monthRevenueSoFar || 0) + val);
        const now = new Date().toISOString();
        PF.data.createItem(PF.state, 'incomes', {
          id: PF.uid(),
          date: fd.get('date'),
          source: fd.get('source').trim(),
          amount: val,
          reservePct,
          reserve,
          sideAPct,
          sideBPct,
          sideA: sideAVal,
          sideB: sideBVal,
          facultyShare: reserve, // compat com histórico existente
          allocations,
          updatedAt: now,
          deletedAt: null,
        });
        PF.saveState();
        PF.toast(`Entrada de ${PF.fmtBRL(val)} distribuída! Reservas/caixinhas atualizadas.`);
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
          inc.deletedAt = null;
          editingIncomeId = null;
          PF.saveState();
          PF.toast('Entrada atualizada!');
          PF.render();
        });
      });

      // Apagar Entrada (soft delete)
      document.querySelectorAll('[data-del-income]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!confirm('Tem certeza que deseja apagar esta entrada? Isso não estorna os saldos já alocados nas caixinhas.')) return;
          const id = btn.dataset.delIncome;
          PF.data.softDeleteItem(PF.state, 'incomes', id);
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
        const now = new Date().toISOString();
        PF.data.createItem(PF.state, 'exits', {
          id: PF.uid(),
          date: fd.get('date'),
          desc: fd.get('desc').trim(),
          amount: val,
          updatedAt: now,
          deletedAt: null,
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
          ex.deletedAt = null;
          editingExitId = null;
          PF.saveState();
          PF.toast('Saída atualizada!');
          PF.render();
        });
      });

      // Apagar Saída (soft delete)
      document.querySelectorAll('[data-del-exit]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!confirm('Tem certeza que deseja apagar esta saída? Isso não estorna saldos das caixinhas.')) return;
          const id = btn.dataset.delExit;
          PF.data.softDeleteItem(PF.state, 'exits', id);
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
        html += exits.map(e => `<div class="flex justify-between text-xs border-b pf-border-paper py-1"><span class="truncate">${PF.esc(e.desc)}</span><span class="tabular text-rose-600">−${PF.fmtBRL(e.amount)}</span><span class="pf-text-paper-soft">${e.date}</span></div>`).join('');
        preview.innerHTML = html;
        importBtn.disabled = errors.length > 0 || exits.length === 0;
      };

      if (textArea) textArea.addEventListener('input', renderPreview);

      if (importBtn) importBtn.addEventListener('click', () => {
        const { exits } = parseExits(textArea.value);
        if (!exits.length) return;
        if (!confirm(`Importar ${exits.length} saída(s)? Isso não altera saldos das caixinhas.`)) return;
        const now = new Date().toISOString();
        const activeExits = PF.data ? PF.data.activeItems(PF.state, 'exits') : (PF.state.exits || []);
        exits.forEach(e => {
          const existe = activeExits.some(x => x.desc === e.desc && x.amount === e.amount && x.date === e.date);
          if (!existe) {
            PF.data.createItem(PF.state, 'exits', {
              id: PF.uid(), date: e.date, desc: e.desc, amount: e.amount,
              updatedAt: now, deletedAt: null,
            });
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
