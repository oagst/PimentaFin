(() => {
  function renderBillRow(b) {
    return `
      <div class="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
        <div class="flex items-center gap-3 min-w-0">
          <button data-toggle-bill="${b.id}" class="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${b.paid ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'}">
            ${b.paid ? '<i data-lucide="check" class="w-3.5 h-3.5"></i>' : ''}
          </button>
          <div class="min-w-0">
            <p class="text-sm font-medium truncate ${b.paid ? 'line-through opacity-60' : ''}">${PF.esc(b.name)}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400">${PF.esc(b.bank)} • dia ${b.dueDay || '—'}</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-sm font-bold tabular">${PF.fmtBRL(b.amount)}</span>
          <button data-edit-bill="${b.id}" class="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
          <button data-del-bill="${b.id}" class="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
      </div>
    `;
  }

  function openBillModal(editId = null) {
    const b = editId ? PF.state.bills.find(x => x.id === editId) : null;
    PF.openModal(`
      <form id="form-bill" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">${b ? 'Editar Despesa' : 'Nova Despesa'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Nome</label>
          <input name="name" required value="${PF.esc(b ? b.name : '')}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
        </div>
        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Valor (R$)</label>
            <input name="amount" type="number" step="0.01" min="0.01" required value="${b ? b.amount : ''}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Banco</label>
            <select name="bank" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm">
              <option value="Nubank" ${!b || b.bank === 'Nubank' ? 'selected' : ''}>Nubank</option>
              <option value="Inter" ${b && b.bank === 'Inter' ? 'selected' : ''}>Inter</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Dia venc.</label>
            <input name="dueDay" type="number" min="1" max="31" value="${b ? b.dueDay || 10 : 10}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" name="recurring" ${!b || b.recurring ? 'checked' : ''} class="rounded" />
          Despesa recorrente mensal
        </label>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Salvar</button>
        </div>
      </form>
    `);
    document.getElementById('form-bill').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        id: b ? b.id : PF.uid(),
        name: fd.get('name').trim(),
        amount: parseFloat(fd.get('amount')) || 0,
        bank: fd.get('bank'),
        dueDay: parseInt(fd.get('dueDay'), 10) || 10,
        recurring: !!fd.get('recurring'),
        paid: b ? b.paid : false,
      };
      if (b) {
        const i = PF.state.bills.findIndex(x => x.id === b.id);
        if (i >= 0) PF.state.bills[i] = payload;
      } else {
        PF.state.bills.push(payload);
      }
      PF.saveState();
      PF.closeModal();
      PF.toast('Despesa salva!');
      PF.render();
    });
  }

  PF.register('bills', {
    render() {
      const state = PF.state;
      const recBills = state.bills.filter(b => b.recurring);
      const onceBills = state.bills.filter(b => !b.recurring);
      const totalRec = recBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const totalPaid = recBills.filter(b => b.paid).reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const totalReceiv = state.receivables.filter(r => !r.paid).reduce((s, r) => s + (Number(r.amount) || 0), 0);

      return `
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 fade-in">
          <div class="lg:col-span-2 space-y-4">
            <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs text-slate-500 dark:text-slate-400">Total Recorrente Mensal</p>
                <p class="text-2xl font-bold tabular">${PF.fmtBRL(totalRec)} <span class="text-xs font-normal text-emerald-500">(${PF.fmtBRL(totalPaid)} pago)</span></p>
              </div>
              <div class="flex items-center gap-2">
                <button data-action="reset-bills-month" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition">Virar mês (reabrir)</button>
                <button data-action="open-bill-modal" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition flex items-center gap-1.5"><i data-lucide="plus" class="w-4 h-4"></i> Nova despesa</button>
              </div>
            </div>

            <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm overflow-hidden">
              <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 font-semibold text-sm">Despesas Fixas / Recorrentes</div>
              <div class="divide-y divide-slate-100 dark:divide-slate-800/60">
                ${recBills.map(renderBillRow).join('')}
              </div>
            </div>

            ${onceBills.length > 0 ? `
            <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm overflow-hidden">
              <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 font-semibold text-sm">Cobranças Únicas</div>
              <div class="divide-y divide-slate-100 dark:divide-slate-800/60">
                ${onceBills.map(renderBillRow).join('')}
              </div>
            </div>` : ''}
          </div>

          <div class="space-y-4">
            <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-blue-500/30 shadow-sm space-y-4">
              <div>
                <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-500">Fora das suas despesas</span>
                <h3 class="font-bold text-base mt-2">A Receber / Reembolsos</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Compras de terceiros no seu cartão (ex.: Ventilador R$ 367,94 em 3×). Não entram no seu custo pessoal.</p>
              </div>

              <div class="p-3 rounded-xl bg-blue-500/10 text-center">
                <p class="text-xs text-slate-500 dark:text-slate-400">Falta receber</p>
                <p class="text-2xl font-bold tabular text-blue-500">${PF.fmtBRL(totalReceiv)}</p>
              </div>

              <div class="space-y-2">
                ${state.receivables.map(r => `
                  <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-sm font-medium truncate ${r.paid ? 'line-through opacity-60' : ''}">${PF.esc(r.title)}</p>
                      <p class="text-xs text-slate-500 tabular">${PF.fmtBRL(r.amount)} • ${PF.esc(r.owner)}</p>
                    </div>
                    <button data-toggle-receiv="${r.id}" class="shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition ${r.paid ? 'bg-emerald-500/15 text-emerald-500' : 'border border-blue-500/40 text-blue-500 hover:bg-blue-500 hover:text-white'}">
                      ${r.paid ? 'Recebido' : 'Marcar'}
                    </button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    },

    bind() {
      document.querySelectorAll('[data-action="open-bill-modal"]').forEach(el => {
        el.addEventListener('click', () => openBillModal());
      });
      document.querySelectorAll('[data-action="reset-bills-month"]').forEach(el => {
        el.addEventListener('click', () => {
          PF.state.bills.forEach(b => { b.paid = false; });
          PF.saveState();
          PF.toast('Contas reabertas para o novo mês!');
          PF.render();
        });
      });
      document.querySelectorAll('[data-toggle-bill]').forEach(el => {
        el.addEventListener('click', () => {
          const b = PF.state.bills.find(x => x.id === el.dataset.toggleBill);
          if (b) { b.paid = !b.paid; PF.saveState(); PF.render(); }
        });
      });
      document.querySelectorAll('[data-edit-bill]').forEach(el => {
        el.addEventListener('click', () => openBillModal(el.dataset.editBill));
      });
      document.querySelectorAll('[data-del-bill]').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.dataset.delBill;
          if (!PF.state.deleted_ids) PF.state.deleted_ids = {};
          if (!PF.state.deleted_ids.bills) PF.state.deleted_ids.bills = [];
          if (!PF.state.deleted_ids.bills.includes(id)) PF.state.deleted_ids.bills.push(id);
          PF.state.bills = PF.state.bills.filter(x => x.id !== id);
          PF.saveState();
          PF.render();
        });
      });
      document.querySelectorAll('[data-toggle-receiv]').forEach(el => {
        el.addEventListener('click', () => {
          const r = PF.state.receivables.find(x => x.id === el.dataset.toggleReceiv);
          if (r) {
            r.paid = !r.paid;
            PF.saveState();
            PF.toast(r.paid ? 'Parcela recebida!' : 'Marcado em aberto.');
            PF.render();
          }
        });
      });
    }
  });
})();