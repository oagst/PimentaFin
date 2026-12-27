(() => {
  function openAbateDebtModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    const isService = d.mode === 'service';
    PF.openModal(`
      <form id="form-abate" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">${isService ? 'Abater com Serviço YouTube' : 'Registrar Pagamento'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs text-slate-500">${PF.esc(d.name)} — saldo atual: <strong class="text-rose-500 tabular">${PF.fmtBRL(d.balance)}</strong></p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Valor abatido (R$)</label>
            <input name="amount" type="number" step="0.01" min="0.01" max="${Math.max(0.01, d.balance)}" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Data</label>
            <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Descrição</label>
          <input name="desc" required placeholder="${isService ? 'Ex.: Edição vídeo #12 YouTube' : 'Ex.: Amortização com reserva'}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl ${isService ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-500 hover:bg-emerald-600'} text-white text-sm font-semibold">Confirmar</button>
        </div>
      </form>
    `);
    document.getElementById('form-abate').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const amt = Math.min(d.balance, Math.max(0.01, parseFloat(fd.get('amount')) || 0));
      d.balance = Math.max(0, Number((d.balance - amt).toFixed(2)));
      d.logs = d.logs || [];
      d.logs.push({ id: PF.uid(), date: fd.get('date'), amount: amt, desc: fd.get('desc').trim() });
      PF.saveState();
      PF.closeModal();
      PF.toast(`Abatido ${PF.fmtBRL(amt)} de ${d.name}!`);
      PF.render();
    });
  }

  PF.register('debts', {
    render() {
      const state = PF.state;
      const total = state.debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
      return `
        <div class="space-y-4 fade-in">
          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs text-slate-500 dark:text-slate-400">Saldo Total de Dívidas em Aberto</p>
              <p class="text-2xl font-bold tabular text-rose-500">${PF.fmtBRL(total)}</p>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md">Sem valor mensal fixo obrigatório: você acompanha cada origem separada e abate quando sobrar ou quando entregar serviço pro Lucas.</p>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
            ${state.debts.map(d => {
              const paid = Math.max(0, (Number(d.original) || 0) - (Number(d.balance) || 0));
              const pct = d.original > 0 ? Math.min(100, Math.round((paid / d.original) * 100)) : 0;
              const isService = d.mode === 'service';
              return `
                <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border ${isService ? 'border-amber-500/40' : 'border-slate-200 dark:border-slate-800/80'} shadow-sm flex flex-col gap-4">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isService ? 'bg-amber-500/15 text-amber-500' : 'bg-rose-500/15 text-rose-500'}">
                        ${isService ? 'Abatimento por serviço' : 'Pagamento em dinheiro'}
                      </span>
                      <span class="text-xs font-semibold tabular text-slate-500">${pct}% pago</span>
                    </div>
                    <h3 class="font-bold text-base mt-1">${PF.esc(d.name)}</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${PF.esc(d.note)}</p>
                  </div>

                  <div>
                    <p class="text-xs text-slate-500">Falta quitar</p>
                    <p class="text-2xl font-bold tabular ${d.balance <= 0 ? 'text-emerald-500' : 'text-rose-500'}">${PF.fmtBRL(d.balance)}</p>
                    <div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                      <div class="h-full rounded-full ${isService ? 'bg-amber-500' : 'bg-emerald-500'} transition-all" style="width:${pct}%"></div>
                    </div>
                    <p class="text-[11px] text-slate-500 mt-1 tabular">Abatido: ${PF.fmtBRL(paid)} de ${PF.fmtBRL(d.original)}</p>
                  </div>

                  <button data-abate-debt="${d.id}" class="w-full py-2.5 rounded-xl ${isService ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-500 hover:bg-emerald-600'} text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="${isService ? 'video' : 'minus-circle'}" class="w-4 h-4"></i>
                    ${isService ? 'Abater com Serviço YouTube' : 'Registrar Pagamento'}
                  </button>

                  ${(d.logs && d.logs.length > 0) ? `
                    <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 max-h-36 overflow-y-auto">
                      <p class="text-[10px] uppercase font-bold text-slate-400">Histórico</p>
                      ${d.logs.slice().reverse().map(l => `
                        <div class="flex justify-between text-xs">
                          <span class="truncate text-slate-500 dark:text-slate-400">${PF.fmtDateBR(l.date)} — ${PF.esc(l.desc)}</span>
                          <span class="font-semibold text-emerald-500 tabular shrink-0">-${PF.fmtBRL(l.amount)}</span>
                        </div>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    },

    bind() {
      document.querySelectorAll('[data-abate-debt]').forEach(el => {
        el.addEventListener('click', () => openAbateDebtModal(el.dataset.abateDebt));
      });
    }
  });
})();
