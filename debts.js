(() => {
  function openAbateDebtModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    const isService = d.mode === 'service';
    PF.openModal(`
      <form id="form-abate" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">${isService ? 'Abater com Serviço YouTube' : 'Registrar Pagamento'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs pf-text-paper-soft">${PF.esc(d.name)} — saldo atual: <strong class="pf-text-red tabular">${PF.fmtBRL(debtBalance(d))}</strong></p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor abatido (R$)</label>
            <input name="amount" type="number" step="0.01" min="0.01" max="${Math.max(0.01, debtBalance(d))}" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data</label>
            <input name="date" type="date" required value="${PF.todayISO()}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Descrição</label>
          <input name="desc" required placeholder="${isService ? 'Ex.: Edição vídeo #12 YouTube' : 'Ex.: Amortização com reserva'}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Confirmar</button>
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
          if (si.deletedAt == null && !si.paid && restante > 0) {
            const falta = subRemaining(si);
            const take = Math.min(restante, falta);
            si.paid = take >= falta - 0.005;
            si.paidAmount = Number(((Number(si.paidAmount) || 0) + take).toFixed(2));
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

  function subRemaining(si) {
    return Math.max(0, (Number(si.price) || 0) - (Number(si.paidAmount) || 0));
  }

  function debtBalance(d) {
    if (d.subItems && d.subItems.length) {
      const activeSubs = PF.data ? d.subItems.filter(PF.data.isActive) : d.subItems;
      return Number(activeSubs.filter(si => !si.paid).reduce((s, si) => s + subRemaining(si), 0).toFixed(2));
    }
    return Number(d.balance || 0);
  }

  // Ajuste dos valores iniciais: roda UMA vez e fica marcado nos dados
  function migrateLegacyDebts() {
    if (PF.state.debtsFix) return false;
    const d = PF.state.debts.find(x => x.id === 'd_lucas_eq' || x.name === 'Lucas — Equipamentos');
    if (d) {
      const REAL = [
        { id: 'si_amaran', name: 'Amaran 200D', price: 1000.00 },
        { id: 'si_monitor', name: 'Monitor de câmera', price: 300.00 },
        { id: 'si_balao', name: 'Balão Chinês', price: 300.00 },
      ];
      d.subItems = d.subItems || [];
      REAL.forEach((s) => {
        const existente = d.subItems.find(si => si.id === s.id);
        if (existente) { existente.name = s.name; existente.price = s.price; }
        else d.subItems.push({ ...s, paid: false });
      });
      d.mode = 'cash';
      d.note = 'Dívida composta: o montante é a soma dos sub-itens.';
    }
    const g = PF.state.debts.find(x => x.id === 'd_lucas_gimbal' || x.name === 'Lucas — Gimbal (YouTube)');
    if (g) {
      // respeita os abatimentos já registrados no histórico
      const abatido = (g.logs || []).reduce((s, l) => s + (Number(l.amount) || 0), 0);
      g.original = 600.00;
      g.balance = Math.max(0, Number((600 - abatido).toFixed(2)));
      g.mode = 'service';
    }
    PF.state.debtsFix = 1;
    return true;
  }

  // Totais das dívidas compostas são calculados a partir dos sub-itens
  function updateTotals() {
    let changed = false;
    PF.state.debts.forEach((d) => {
      if (!d.subItems || !d.subItems.length) return;
      const original = Number(d.subItems.filter(si => si.deletedAt == null).reduce((s, si) => s + (Number(si.price) || 0), 0).toFixed(2));
      const balance = debtBalance(d);
      if (d.original !== original || d.balance !== balance) { d.original = original; d.balance = balance; changed = true; }
    });
    return changed;
  }

  function openAddSubItemModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    PF.openModal(`
      <form id="form-add-subitem" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Adicionar sub-item — ${PF.esc(d.name)}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome do item</label>
            <input name="name" required placeholder="Ex.: Softbox" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Adicionar</button>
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
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome</label>
            <input name="name" required value="${PF.esc(si.name)}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" required value="${si.price}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Salvar</button>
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
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Tipo de registro</label>
          <select name="type" id="rec-type" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm">
            <option value="debt">Dívida (soma ao saldo aberto)</option>
            <option value="service">Abatimento por serviço (permuta, fora do caixa)</option>
            <option value="investment">Investimento (seção separada)</option>
          </select>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div id="rec-name" class="sm:col-span-2">
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome / descrição</label>
            <input name="name" required placeholder="Ex.: Notebook, Amaran 200D..." class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div id="rec-amount">
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor (R$)</label>
            <input name="amount" type="number" step="0.01" min="0" required placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
          <div id="rec-due">
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Dia venc.</label>
            <input name="dueDay" type="number" min="1" max="31" value="10" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
        </div>
        <div id="rec-note">
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Observação</label>
          <input name="note" placeholder="Opcional" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Confirmar</button>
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

  function openEditDebtModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    const paid = Math.max(0, (Number(d.original) || 0) - Number(d.balance || 0));
    PF.openModal(`
      <form id="form-edit-debt" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Editar dívida</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome</label>
            <input name="name" required value="${PF.esc(d.name)}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor total (R$)</label>
            <input name="original" type="number" step="0.01" min="0" required value="${Number(d.original || 0)}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Observação</label>
          <input name="note" placeholder="Opcional" value="${PF.esc(d.note || '')}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Tipo</label>
            <select name="mode" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm">
              <option value="cash" ${d.mode === 'cash' || !d.mode ? 'selected' : ''}>Pagamento em dinheiro</option>
              <option value="service" ${d.mode === 'service' ? 'selected' : ''}>Abatimento por serviço</option>
              <option value="investment" ${d.investment ? 'selected' : ''}>Investimento</option>
            </select>
          </div>
          <div class="flex items-end">
            <span class="text-xs pf-text-paper-soft">Já abatido: ${PF.fmtBRL(paid)}</span>
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Salvar</button>
        </div>
      </form>
    `);
    document.getElementById('form-edit-debt').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const newOriginal = Math.max(0, parseFloat(fd.get('original')) || 0);
      const paid = Math.max(0, (Number(d.original) || 0) - Number(d.balance || 0));
      d.name = fd.get('name').trim();
      d.note = fd.get('note').trim() || null;
      const mode = fd.get('mode');
      d.mode = mode === 'investment' ? 'cash' : mode;
      d.investment = mode === 'investment';
      d.original = newOriginal;
      d.balance = Math.max(0, Number((newOriginal - paid).toFixed(2)));
      d.updatedAt = PF.data.nowISO();
      PF.saveState();
      PF.closeModal();
      PF.toast('Dívida atualizada!');
      PF.render();
    });
  }

  function openDeleteDebtModal(debtId) {
    const d = PF.state.debts.find(x => x.id === debtId);
    if (!d) return;
    PF.openModal(`
      <form id="form-delete-debt" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold pf-text-red">Excluir dívida</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-sm pf-text-paper-soft">Tem certeza que deseja excluir "<strong>${PF.esc(d.name)}</strong>"? Esta ação não pode ser desfeita.</p>
        <p class="text-xs pf-text-paper-soft">Saldo em aberto: ${PF.fmtBRL(debtBalance(d))}</p>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Excluir</button>
        </div>
      </form>
    `);
    document.getElementById('form-delete-debt').addEventListener('submit', (e) => {
      e.preventDefault();
      PF.data.softDeleteItem(PF.state, 'debts', debtId);
      PF.saveState();
      PF.closeModal();
      PF.toast('Dívida excluída!');
      PF.render();
    });
  }

  PF.register('debts', {
    render() {
      const migrated = migrateLegacyDebts();
      if (updateTotals() || migrated) PF.saveState();
      const state = PF.state;
      const debts = PF.data ? PF.data.activeItems(state, 'debts') : (state.debts || []);
      const totalOpen = debts.reduce((s, d) => s + debtBalance(d), 0);
      const totalOriginal = debts.reduce((s, d) => s + (Number(d.original) || 0), 0);

      return `
        <div class="space-y-4 fade-in">
          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs pf-text-paper-soft">Saldo Total de Dívidas em Aberto</p>
              <p class="text-2xl font-bold tabular pf-text-red">${PF.fmtBRL(totalOpen)}</p>
            </div>
            <div class="flex items-center gap-2">
              <button data-action="add-record" class="flex items-center gap-2 px-3.5 py-2 rounded-xl border pf-border-paper hover:bg-red/10 text-xs font-semibold pf-text-paper-soft transition">
                <i data-lucide="plus" class="w-4 h-4"></i> Adicionar registro
              </button>
            </div>
            <p class="text-xs pf-text-paper-soft max-w-md">Sem valor mensal fixo obrigatório: você acompanha cada origem separada e abate quando sobrar ou quando entregar serviço pro Lucas.</p>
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
                <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-col gap-4">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red/10 pf-text-paper-soft">
                        ${isService ? 'Abatimento por serviço' : isInvestment ? 'Investimento' : 'Pagamento em dinheiro'}
                      </span>
                      <span class="text-xs font-semibold tabular pf-text-paper-soft">${pct}% pago</span>
                    </div>
                    <div class="flex items-center justify-between gap-2 mt-2">
                      <button data-edit-debt="${d.id}" class="p-1.5 rounded hover:bg-red/10 pf-text-paper-soft transition" title="Editar dívida"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                      <button data-delete-debt="${d.id}" class="p-1.5 rounded hover:bg-red/10 pf-text-paper-soft transition" title="Excluir dívida"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                    </div>
                    <h3 class="font-bold text-base mt-1">${PF.esc(d.name)}</h3>
                    <p class="text-xs pf-text-paper-soft mt-0.5">${PF.esc(d.note || '')}</p>
                  </div>

                  <div>
                    <p class="text-xs pf-text-paper-soft">Falta quitar</p>
                    <p class="text-2xl font-bold tabular ${balance <= 0 ? 'text-emerald-500' : 'pf-text-red'}">${PF.fmtBRL(balance)}</p>
                    <div class="w-full h-2.5 rounded-full bg-red/10 overflow-hidden mt-2">
                      <div class="h-full rounded-full ${isService ? 'bg-amber-500' : isInvestment ? 'bg-blue-500' : 'bg-emerald-500'} transition-all" style="width:${pct}%"></div>
                    </div>
                    <p class="text-[11px] pf-text-paper-soft mt-1 tabular">Abatido: ${PF.fmtBRL(paid)} de ${PF.fmtBRL(d.original)}</p>
                  </div>

                  ${hasSub ? `
                    <div class="space-y-1.5 max-h-40 overflow-y-auto">
                      ${(PF.data ? d.subItems.filter(PF.data.isActive) : d.subItems).map(si => `
                        <div class="flex items-center justify-between gap-2 p-2 rounded-lg pf-bg-surface border pf-border-paper">
                          <div class="flex items-center gap-2 min-w-0">
                            <button data-res-toggle-sub="${d.id}" data-si="${si.id}" class="w-4 h-4 rounded-md flex items-center justify-center shrink-0 transition ${si.paid ? 'bg-emerald-500 border-emerald-500 text-white' : 'pf-border-paper'}">
                              ${si.paid ? '<i data-lucide="check" class="w-2.5 h-2.5"></i>' : ''}
                            </button>
                            <div class="min-w-0">
                              <p class="text-xs font-medium truncate ${si.paid ? 'line-through opacity-60' : ''}">${PF.esc(si.name)}</p>
                              <p class="text-[10px] pf-text-paper-soft tabular">${PF.fmtBRL(si.price)}</p>
                            </div>
                          </div>
                          <div class="flex items-center gap-1">
                            <button data-res-edit-sub="${d.id}" data-si="${si.id}" class="p-1.5 rounded hover:bg-red/10 pf-text-paper-soft transition" title="Editar"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                            <button data-res-del-sub="${d.id}" data-si="${si.id}" class="p-1.5 rounded hover:bg-red/10 pf-text-paper-soft transition" title="Remover"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                          </div>
                        </div>
                      `).join('')}
                      <div class="pt-1 flex items-center gap-2">
                        <button data-res-add-sub="${d.id}" class="text-[10px] font-semibold pf-text-paper-soft hover:underline flex items-center gap-1">
                          <i data-lucide="plus" class="w-3 h-3"></i> + Sub-item
                        </button>
                      </div>
                      <div class="pt-2">
                        <button data-abate-debt="${d.id}" class="w-full py-2.5 rounded-xl pf-btn-red font-semibold text-xs transition flex items-center justify-center gap-1.5">
                          <i data-lucide="minus-circle" class="w-4 h-4"></i> Registrar Pagamento
                        </button>
                      </div>
                    </div>
                  ` : `
                    <button data-abate-debt="${d.id}" class="w-full py-2.5 rounded-xl pf-btn-red font-semibold text-xs transition flex items-center justify-center gap-1.5">
                      <i data-lucide="${isService ? 'video' : isInvestment ? 'trending-up' : 'minus-circle'}" class="w-4 h-4"></i>
                      ${isService ? 'Abater com Serviço YouTube' : isInvestment ? 'Acompanhar investimento' : 'Registrar Pagamento'}
                    </button>

                    ${(d.logs && d.logs.length > 0) ? `
                      <div class="pt-3 border-t pf-border-paper space-y-1.5 max-h-36 overflow-y-auto">
                        <p class="text-[10px] uppercase font-bold pf-text-paper-soft">Histórico</p>
                        ${d.logs.slice().reverse().map(l => `
                          <div class="flex justify-between items-center text-xs">
                            <span class="truncate pf-text-paper-soft">${PF.fmtDateBR(l.date)} — ${PF.esc(l.desc)}</span>
                            <span class="font-semibold text-emerald-500 tabular shrink-0">-${PF.fmtBRL(l.amount)}</span>
                            <button data-del-log="${d.id}" data-log="${l.id}" class="p-1 rounded hover:bg-red/10 pf-text-paper-soft transition" title="Remover lançamento"><i data-lucide="trash-2" class="w-2 h-2"></i></button>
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
          delete si.paidAmount; // marcar ou desmarcar zera o parcial
          PF.saveState();
          PF.render();
        });
      });

      // Editar sub-item
      document.querySelectorAll('[data-res-edit-sub]').forEach(btn => {
        btn.addEventListener('click', () => openEditSubItemModal(btn.dataset.resEditSub, btn.dataset.si));
      });

      // Remover sub-item (soft delete)
      document.querySelectorAll('[data-res-del-sub]').forEach(btn => {
        btn.addEventListener('click', () => {
          const d = PF.state.debts.find(x => x.id === btn.dataset.resDelSub);
          if (!d || !d.subItems) return;
          const siId = btn.dataset.si;
          PF.data.softDeleteItem(d, 'subItems', siId);
          PF.saveState();
          PF.render();
        });
      });

      // Adicionar sub-item
      document.querySelectorAll('[data-res-add-sub]').forEach(btn => {
        btn.addEventListener('click', () => openAddSubItemModal(btn.dataset.resAddSub));
      });

      // Editar dívida
      document.querySelectorAll('[data-edit-debt]').forEach(btn => {
        btn.addEventListener('click', () => openEditDebtModal(btn.dataset.editDebt));
      });

      // Excluir dívida (soft delete)
      document.querySelectorAll('[data-delete-debt]').forEach(btn => {
        btn.addEventListener('click', () => openDeleteDebtModal(btn.dataset.deleteDebt));
      });

      // Remover lançamento individual do histórico
      document.querySelectorAll('[data-del-log]').forEach(btn => {
        btn.addEventListener('click', () => {
          const d = PF.state.debts.find(x => x.id === btn.dataset.delLog);
          if (!d || !d.logs) return;
          const logIdx = d.logs.findIndex(l => l.id === btn.dataset.log);
          if (logIdx < 0) return;
          const removed = d.logs.splice(logIdx, 1)[0];
          d.balance = Number((Number(d.balance || 0) + Number(removed.amount)).toFixed(2));
          d.updatedAt = PF.data.nowISO();
          PF.saveState();
          PF.render();
        });
      });
    }
  });
})();
