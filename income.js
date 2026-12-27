(() => {
  PF.register('income', {
    render() {
      const state = PF.state;
      return `
        <div class="grid grid-cols-1 lg:grid-cols-5 gap-6 fade-in">
          <form id="form-income" class="lg:col-span-3 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-4">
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

          <div class="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col">
            <h3 class="font-bold text-base mb-1">Histórico de Entradas</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">Últimos recebimentos lançados no sistema</p>
            ${state.incomes.length === 0 ? `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-center text-sm text-slate-500 dark:text-slate-400 gap-2">
                <i data-lucide="inbox" class="w-8 h-8 opacity-40"></i>
                <span>Nenhuma entrada lançada ainda.</span>
              </div>
            ` : `
              <div class="divide-y divide-slate-100 dark:divide-slate-800/60 overflow-y-auto max-h-[460px]">
                ${state.incomes.slice().reverse().map(inc => `
                  <div class="py-3 flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold truncate">${PF.esc(inc.source)}</p>
                      <p class="text-xs text-slate-500 dark:text-slate-400">${PF.fmtDateBR(inc.date)} • Faculdade: <strong class="text-emerald-500">${PF.fmtBRL(inc.facultyShare)}</strong></p>
                    </div>
                    <span class="text-sm font-bold text-emerald-500 tabular shrink-0">+${PF.fmtBRL(inc.amount)}</span>
                  </div>
                `).join('')}
              </div>
            `}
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
          facultyShare: fac
        });
        PF.saveState();
        PF.toast(`Entrada de ${PF.fmtBRL(val)} distribuída! (${PF.fmtBRL(fac)} pra Faculdade)`);
        PF.render();
      });
    }
  });
})();
