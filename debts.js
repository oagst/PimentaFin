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
        <p class="text-xs text-slate-500">${PF.esc(d.name)} — saldo atual: <strong class="text-rose-500 tabular">${PF.fmtBRL(debtBalance(d))}</strong></p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Valor abatido (R$)</label>
            <input name="amount" type="number" step="0.01" min="0.01" max="${Math.max(0.01, debtBalance(d))}" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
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
      const amt = Math.min(debtBalance(d), Math.max(0.01, parseFloat(fd.get('amount')) || 0));
      if (d.subItems && d.subItems.length) {
        // Abate rateado nos sub-itens não pagos, do primeiro ao último
        let restante = amt;
        d.subItems.forEach(si => {
          if (!si.paid && restante > 0) {
            const take = Math.min(restante, Number(si.price) || 0);
            si.paid = take >= (Number(si.price) || 0) - 0.005;
            si.paidAmount = Number((take).toFixed(2));
            restante = Number((restante - take).toFixed(2));
          }
        });
      } else {
        d.balance = Math.max(0, Number((d.balance - amt).toFixed(2)));
      }
      d.logs = d.logs || [];
      d.logs.push({ id: PF.uid(), date: fd.get('date'), amount: amt, desc: fd.get('desc').trim() });
      PF.saveState();
      PF.closeModal();
      PF.toast(`Abatido ${PF.fmtBRL(amt)} de ${d.name}!`);
      PF.render();
    });
  }

  function debtBalance(d) {
    if (d.subItems && d.subItems.length) {
      return Number(d.subItems.filter(si => !si.paid).reduce((s, si) => s + (Number(si.price) || 0), 0).toFixed(2));
    }
    return Number(d.balance || 0);
  }

  function migrateLegacyDebts() {
    // --- Lucas — Equipamentos: preços reais nos 3 sub-itens, sem reativar pagos nem remover sub-itens do usuário ---
    const d = PF.state.debts.find(x => x.id === 'd_lucas_eq' || x.name === 'Lucas — Equipamentos');
    if (d) {
      const REAL = [
        { id: 'si_amaran', name: 'Amaran 200D', price: 1000.00 },
        { id: 'si_monitor', name: 'Monitor de câmera', price: 300.00 },
        { id: 'si_balao', name: 'Balão Chinês', price: 300.00 },
      ];
      d.subItems = d.subItems || [];
      const porId = new Map(d.subItems.map(si => [si.id, si]));
      REAL.forEach((s) => {
        const existente = porId.get(s.id);
        if (existente) {
          existente.name = s.name;
          existente.price = s.price;
          // preserva paid (não reativa itens quitados pelo usuário)
          if (existente.paid === undefined) existente.paid = false;
        } else {
          d.subItems.push({ id: s.id, name: s.name, price: s.price, paid: false });
          porId.set(s.id, d.subItems[d.subItems.length - 1]);
        }
      });
      // Montante e saldo em aberto vêm SEMPRE da soma dos sub-itens não pagos (sem valor fixo solto)
      d.original = debtBalance(d);
      d.balance = debtBalance(d);
      d.mode = 'cash';
      d.note = 'Dívida composta: montante = soma dos sub-itens (Amaran 200D R$ 1.000,00 + Monitor de câmera R$ 300,00 + Balão Chinês R$ 300,00 = R$ 1.600,00).';
      d.logs = d.logs || [];
    }

    // --- Lucas — Gimbal (YouTube): R$ 600,00 fora do caixa (serviço) ---
    const g = PF.state.debts.find(x => x.id === 'd_lucas_gimbal' || x.name === 'Lucas — Gimbal (YouTube)');
    if (g) {
      g.original = 600.00;
      g.balance = 600.00;
      g.mode = 'service';
      g.note = 'Abatimento por serviço (permuta YouTube), fora do caixa normal.';
      g.logs = g.logs || [];
    }

    PF.saveState();
  }

  function openAddSubItemModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    PF.openModal(`
      <form id="form-add-subitem" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Adicionar sub-item — ${PF.esc(d.name)}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Nome do item</label>
            <input name="name" required placeholder="Ex.: Softbox" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Adicionar</button>
        </div>
      </form>
    `);
    document.getElementById('form-add-subitem').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      d.subItems = d.subItems || [];
      d.subItems.push({
        id: 'si_' + PF.uid(),
        name: fd.get('name').trim(),
        price: Math.max(0, parseFloat(fd.get('price')) || 0),
        paid: false,
      });
      PF.saveState();
      PF.closeModal();
      PF.toast('Sub-item adicionado!');
      PF.render();
    });
  }

  function openEditSubItemModal(debtId, subId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    const si = d.subItems.find(x => x.id === subId);
    if (!si) return;
    PF.openModal(`
      <form id="form-edit-subitem" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Editar sub-item</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Nome</label>
            <input name="name" required value="${PF.esc(si.name)}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" required value="${si.price}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Salvar</button>
        </div>
      </form>
    `);
    document.getElementById('form-edit-subitem').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      si.name = fd.get('name').trim();
      si.price = Math.max(0, parseFloat(fd.get('price')) || 0);
      PF.saveState();
      PF.closeModal();
      PF.toast('Sub-item atualizado!');
      PF.render();
    });
  }

  function openAddRecordModal() {
    PF.openModal(`
      <form id="form-add-record" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Adicionar registro</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Tipo de registro</label>
          <select name="type" id="rec-type" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm">
            <option value="debt">Dívida (soma ao saldo aberto)</option>
            <option value="service">Abatimento por serviço (permuta, fora do caixa)</option>
            <option value="investment">Investimento (seção separada)</option>
          </select>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div id="rec-name" class="sm:col-span-2">
            <label class="block text-xs font-medium text-slate-500 mb-1">Nome / descrição</label>
            <input name="name" required placeholder="Ex.: Notebook, Amaran 200D..." class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
          </div>
          <div id="rec-amount">
            <label class="block text-xs font-medium text-slate-500 mb-1">Valor (R$)</label>
            <input name="amount" type="number" step="0.01" min="0" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
          <div id="rec-due">
            <label class="block text-xs font-medium text-slate-500 mb-1">Dia venc.</label>
            <input name="dueDay" type="number" min="1" max="31" value="10" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
        </div>
        <div id="rec-note">
          <label class="block text-xs font-medium text-slate-500 mb-1">Observação</label>
          <input name="note" placeholder="Opcional" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Confirmar</button>
        </div>
      </form>
    `);

    const typeSel = document.getElementById('rec-type');
    const amountDiv = document.getElementById('rec-amount');
    const dueDiv = document.getElementById('rec-due');
    const noteDiv = document.getElementById('rec-note');

    function toggleFields() {
      const t = typeSel.value;
      if (t === 'investment') {
        amountDiv.classList.remove('hidden');
        dueDiv.classList.add('hidden');
        noteDiv.classList.remove('hidden');
      } else {
        amountDiv.classList.remove('hidden');
        dueDiv.classList.remove('hidden');
        noteDiv.classList.remove('hidden');
      }
    }
    typeSel.addEventListener('change', toggleFields);
    toggleFields();

    document.getElementById('form-add-record').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const type = fd.get('type');
      const name = fd.get('name').trim();
      if (!name) return;
      const amount = Math.max(0, parseFloat(fd.get('amount')) || 0);
      const dueDay = parseInt(fd.get('dueDay'), 10) || 10;
      const note = fd.get('note').trim();

      if (type === 'investment') {
        PF.state.debts.push({
          id: PF.uid(),
          name,
          original: amount,
          balance: amount,
          note: note || 'Investimento',
          mode: 'cash',
          investment: true,
          logs: [],
        });
      } else {
        PF.state.debts.push({
          id: PF.uid(),
          name,
          original: amount,
          balance: amount,
          note: note || (type === 'service' ? 'Abatimento por serviço (permuta), fora do caixa normal.' : ''),
          mode: type === 'service' ? 'service' : 'cash',
          logs: [],
        });
      }
      PF.saveState();
      PF.closeModal();
      PF.toast('Registro adicionado!');
      PF.render();
    });
  }

  PF.register('debts', {
    render() {
      migrateLegacyDebts();
      const state = PF.state;
      const debts = state.debts || [];
      const totalOpen = debts.reduce((s, d) => s + debtBalance(d), 0);
      const totalOriginal = debts.reduce((s, d) => s + (Number(d.original) || 0), 0);

      return `
        <div class="space-y-4 fade-in">
          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs text-slate-500 dark:text-slate-400">Saldo Total de Dívidas em Aberto</p>
              <p class="text-2xl font-bold tabular text-rose-500">${PF.fmtBRL(totalOpen)}</p>
            </div>
            <div class="flex items-center gap-2">
              <button data-action="add-record" class="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 transition">
                <i data-lucide="plus" class="w-4 h-4"></i> Adicionar registro
              </button>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md">Sem valor mensal fixo obrigatório: você acompanha cada origem separada e abate quando sobrar ou quando entregar serviço pro Lucas.</p>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
            ${debts.map(d => {
              const isService = d.mode === 'service';
              const isInvestment = d.investment === true;
              const paid = Math.max(0, (Number(d.original) || 0) - debtBalance(d));
              const pct = d.original > 0 ? Math.min(100, Math.round((paid / d.original) * 100)) : 0;
              const balance = debtBalance(d);
              const hasSub = d.subItems && d.subItems.length;

              return `
                <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border ${isService ? 'border-amber-500/40' : isInvestment ? 'border-blue-500/40' : 'border-slate-200 dark:border-slate-800/80'} shadow-sm flex flex-col gap-4">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isService ? 'bg-amber-500/15 text-amber-500' : isInvestment ? 'bg-blue-500/15 text-blue-500' : 'bg-rose-500/15 text-rose-500'}">
                        ${isService ? 'Abatimento por serviço' : isInvestment ? 'Investimento' : 'Pagamento em dinheiro'}
                      </span>
                      <span class="text-xs font-semibold tabular text-slate-500">${pct}% pago</span>
                    </div>
                    <h3 class="font-bold text-base mt-1">${PF.esc(d.name)}</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${PF.esc(d.note || '')}</p>
                  </div>

                  <div>
                    <p class="text-xs text-slate-500">Falta quitar</p>
                    <p class="text-2xl font-bold tabular ${balance <= 0 ? 'text-emerald-500' : isService ? 'text-amber-500' : 'text-rose-500'}">${PF.fmtBRL(balance)}</p>
                    <div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                      <div class="h-full rounded-full ${isService ? 'bg-amber-500' : isInvestment ? 'bg-blue-500' : 'bg-emerald-500'} transition-all" style="width:${pct}%"></div>
                    </div>
                    <p class="text-[11px] text-slate-500 mt-1 tabular">Abatido: ${PF.fmtBRL(paid)} de ${PF.fmtBRL(d.original)}</p>
                  </div>

                  ${hasSub ? `
                    <div class="space-y-1.5 max-h-40 overflow-y-auto">
                      ${d.subItems.map(si => `
                        <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-700">
                          <div class="flex items-center gap-2 min-w-0">
                            <button data-res-toggle-sub="${d.id}" data-si="${si.id}" class="w-4 h-4 rounded-md flex items-center justify-center shrink-0 transition ${si.paid ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'}">
                              ${si.paid ? '<i data-lucide="check" class="w-2.5 h-2.5"></i>' : ''}
                            </button>
                            <div class="min-w-0">
                              <p class="text-xs font-medium truncate ${si.paid ? 'line-through opacity-60' : ''}">${PF.esc(si.name)}</p>
                              <p class="text-[10px] text-slate-500 tabular">${PF.fmtBRL(si.price)}</p>
                            </div>
                          </div>
                          <div class="flex items-center gap-1">
                            <button data-res-edit-sub="${d.id}" data-si="${si.id}" class="p-1.5 rounded hover:bg-amber-500/10 text-amber-500 transition" title="Editar"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                            <button data-res-del-sub="${d.id}" data-si="${si.id}" class="p-1.5 rounded hover:bg-rose-500/10 text-rose-500 transition" title="Remover"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                          </div>
                        </div>
                      `).join('')}
                      <div class="pt-1 flex items-center gap-2">
                        <button data-res-add-sub="${d.id}" class="text-[10px] font-semibold text-emerald-500 hover:underline flex items-center gap-1">
                          <i data-lucide="plus" class="w-3 h-3"></i> + Sub-item
                        </button>
                      </div>
                      <div class="pt-2">
                        <button data-abate-debt="${d.id}" class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                          <i data-lucide="minus-circle" class="w-4 h-4"></i> Registrar Pagamento
                        </button>
                      </div>
                    </div>
                  ` : `
                    <button data-abate-debt="${d.id}" class="w-full py-2.5 rounded-xl ${isService ? 'bg-amber-500 hover:bg-amber-600' : isInvestment ? 'bg-blue-500 hover:bg-blue-600' : 'bg-emerald-500 hover:bg-emerald-600'} text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                      <i data-lucide="${isService ? 'video' : isInvestment ? 'trending-up' : 'minus-circle'}" class="w-4 h-4"></i>
                      ${isService ? 'Abater com Serviço YouTube' : isInvestment ? 'Acompanhar investimento' : 'Registrar Pagamento'}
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
                  `}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    },

    bind() {
      document.querySelectorAll('[data-action="add-record"]').forEach(el => {
        el.addEventListener('click', openAddRecordModal);
      });

      document.querySelectorAll('[data-abate-debt]').forEach(el => {
        el.addEventListener('click', () => openAbateDebtModal(el.dataset.abateDebt));
      });

      // Toggle sub-item pago
      document.querySelectorAll('[data-res-toggle-sub]').forEach(btn => {
        btn.addEventListener('click', () => {
          const d = PF.state.debts.find(x => x.id === btn.dataset.resToggleSub);
          if (!d || !d.subItems) return;
          const si = d.subItems.find(x => x.id === btn.dataset.si);
          if (!si) return;
          si.paid = !si.paid;
          if (si.paid) delete si.paidAmount;
          PF.saveState();
          PF.render();
        });
      });

      // Editar sub-item
      document.querySelectorAll('[data-res-edit-sub]').forEach(btn => {
        btn.addEventListener('click', () => openEditSubItemModal(btn.dataset.resEditSub, btn.dataset.si));
      });

      // Remover sub-item
      document.querySelectorAll('[data-res-del-sub]').forEach(btn => {
        btn.addEventListener('click', () => {
          const d = PF.state.debts.find(x => x.id === btn.dataset.resDelSub);
          if (!d || !d.subItems) return;
          const siId = btn.dataset.si;
          if (!PF.state.deleted_ids) PF.state.deleted_ids = {};
          if (!PF.state.deleted_ids.debtsSubItems) PF.state.deleted_ids.debtsSubItems = [];
          if (!PF.state.deleted_ids.debtsSubItems.includes(siId)) PF.state.deleted_ids.debtsSubItems.push(siId);
          d.subItems = d.subItems.filter(x => x.id !== siId);
          PF.saveState();
          PF.render();
        });
      });

      // Adicionar sub-item
      document.querySelectorAll('[data-res-add-sub]').forEach(btn => {
        btn.addEventListener('click', () => openAddSubItemModal(btn.dataset.resAddSub));
      });
    }
  });
})();
