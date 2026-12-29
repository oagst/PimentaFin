(() => {
  let bankChart = null;

  function bankTotal(bank) {
    return PF.state.buckets
      .filter(b => b.bank === bank)
      .reduce((s, b) => s + (Number(b.balance) || 0), 0);
  }

  function renderBucketCard(b) {
    const hasGoal = (Number(b.goal) || 0) > 0;
    const pct = hasGoal ? Math.min(100, Math.round(((Number(b.balance) || 0) / b.goal) * 100)) : 0;
    return `
      <div class="p-4 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style="background:${b.color}20;color:${b.color}">
              <i data-lucide="${b.icon}" class="w-4 h-4"></i>
            </span>
            <div class="min-w-0">
              <p class="font-semibold text-sm truncate">${PF.esc(b.name)}</p>
              <p class="text-[11px] pf-text-paper-soft truncate">${PF.esc(b.desc)}</p>
            </div>
          </div>
          <button data-edit-bucket="${b.id}" class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition shrink-0" title="Ajustar saldo / meta">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
          </button>
        </div>
        <div>
          <p class="text-lg font-bold tabular">${PF.fmtBRL(b.balance)}</p>
          ${hasGoal ? `
            <div class="w-full h-1.5 rounded-full pf-bg-surface overflow-hidden mt-2">
              <div class="h-full rounded-full transition-all" style="width:${pct}%;background:${b.color}"></div>
            </div>
            <p class="text-[10px] pf-text-paper-soft mt-1 tabular">Meta: ${PF.fmtBRL(b.goal)} (${pct}%)</p>
          ` : `<p class="text-[10px] pf-text-paper-soft mt-1">Sem meta mensal fixa</p>`}
        </div>
      </div>
    `;
  }

  function renderBankChart() {
    if (bankChart) { bankChart.destroy(); bankChart = null; }
    const el = document.getElementById('chart-buckets');
    if (!el) return;
    const nonZero = PF.state.buckets.filter(b => (Number(b.balance) || 0) > 0);
    if (nonZero.length === 0) return;

    const isDark = document.documentElement.classList.contains('dark');
    const textColor = 'var(--pf-paper-soft)';

    bankChart = new Chart(el, {
      type: 'doughnut',
      data: {
        labels: nonZero.map(b => b.name),
        datasets: [{
          data: nonZero.map(b => Number(b.balance) || 0),
          backgroundColor: nonZero.map(b => b.color),
          borderWidth: 0,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, padding: 8, usePointStyle: true, font: { family: 'Inter', size: 11 } } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${PF.fmtBRL(ctx.raw)}` } }
        }
      }
    });
  }

  function openEditBucketModal(id) {
    const b = PF.state.buckets.find(x => x.id === id);
    if (!b) return;
    PF.openModal(`
      <form id="form-bucket" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Ajustar: ${PF.esc(b.name)}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs pf-text-paper-soft">${PF.esc(b.bank)} — ${PF.esc(b.desc)}</p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Saldo atual (R$)</label>
            <input name="balance" type="number" step="0.01" required value="${b.balance}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Meta (R$, 0 = sem meta)</label>
            <input name="goal" type="number" step="0.01" min="0" value="${b.goal || 0}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Lado (A/B)</label>
          <select name="side" class="w-full px-3 py-2.5 rounded-lg pf-bg-surface border pf-border-paper text-sm">
            <option value="" ${!b.side ? 'selected' : ''}>Sem lado (neutro)</option>
            <option value="A" ${b.side === 'A' ? 'selected' : ''}>Lado A — Pessoal</option>
            <option value="B" ${b.side === 'B' ? 'selected' : ''}>Lado B — Profissional</option>
          </select>
          <p class="text-[10px] pf-text-paper-soft mt-1">Escopo: ${b.side === 'A' ? 'Pessoal' : b.side === 'B' ? 'Profissional' : '—'}</p>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-delete-bucket="${b.id}" class="px-4 py-2 rounded-lg border border-rose-200 dark:border-rose-800/50 text-rose-500 hover:bg-rose-500 hover:text-white text-sm font-semibold transition">Excluir caixinha</button>
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Salvar</button>
        </div>
      </form>
    `);
    document.getElementById('form-bucket').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      b.balance = parseFloat(fd.get('balance')) || 0;
      b.goal = Math.max(0, parseFloat(fd.get('goal')) || 0);
      const side = String(fd.get('side') || null);
      b.side = side || null;
      b.scope = side === 'A' ? 'Pessoal' : side === 'B' ? 'Profissional' : null;
      if (b.id === 'faculdade') PF.state.facultyMonthlyGoal = b.goal || 1500;
      PF.saveState();
      PF.closeModal();
      PF.toast('Caixinha atualizada!');
      PF.render();
    });
  }

  function openBucketDistributionModal() {
  const state = PF.state;
  const grandTotal = state.buckets.reduce((s, b) => s + (Number(b.balance) || 0), 0);

  let boxes = state.buckets
    .filter(b => b.type === 'box')
    .map(b => ({ id: b.id, name: b.name, pct: 0, balance: Number(b.balance) || 0 }));

  if (boxes.length === 0) {
    boxes = [{ id: PF.uid(), name: 'Nova Caixinha', pct: 100, balance: grandTotal }];
  }
  const curTotal = boxes.reduce((s, b) => s + b.balance, 0) || grandTotal;
  boxes = boxes.map(b => ({ ...b, pct: curTotal > 0 ? Math.round((b.balance / curTotal) * 100) : 0 }));

  PF.openModal(`
    <form id="form-bucket-dist" class="p-6 space-y-4 max-w-md w-full">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold">Distribuir entre Caixinhas</h3>
        <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <p class="text-xs pf-text-paper-soft">Defina o valor total e a % de cada caixinha. As % somam 100% e se ajustam automaticamente.</p>

      <div class="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor total (R$)</label>
          <input name="total" type="number" step="0.01" min="0" value="${grandTotal}" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm tabular" id="dist-total" />
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Soma das %</label>
          <input name="sum" type="number" disabled value="100" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface text-sm tabular pf-text-paper-soft" id="dist-sum" />
        </div>
      </div>

      <div id="dist-boxes" class="space-y-2 mb-4">
        ${boxes.map((b, i) => `
          <div class="flex items-center gap-2 p-2 rounded-lg pf-bg-surface border pf-border-paper" id="dist-box-${b.id}">
            <input name="name-${i}" value="${PF.esc(b.name)}" class="flex-1 px-2 py-1.5 rounded-lg bg-transparent border-none text-sm focus:ring-0" />
            <select name="side-${i}" data-box-id="${b.id}" class="w-24 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs">
              <option value="" ${!b.side ? 'selected' : ''}>—</option>
              <option value="A" ${b.side === 'A' ? 'selected' : ''}>A (Pessoal)</option>
              <option value="B" ${b.side === 'B' ? 'selected' : ''}>B (Profissional)</option>
            </select>
            <input name="pct-${i}" type="number" step="0.01" min="0" max="100" value="${b.pct}" class="w-16 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs tabular text-right" data-box-id="${b.id}" />
            <span class="w-16 text-xs text-right tabular pf-text-paper-soft" id="dist-val-${b.id}">${PF.fmtBRL(b.balance)}</span>
            <button type="button" data-remove-box="${b.id}" class="p-1.5 rounded hover:bg-rose-500/10 text-rose-500" title="Remover"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
          </div>
        `).join('')}
      </div>

      <div class="flex justify-between gap-2">
        <button type="button" data-action="add-box" class="flex-1 px-3 py-2 rounded-lg border pf-border-paper text-sm hover:bg-red/10">+ Adicionar caixinha</button>
        <button type="button" data-close-modal class="px-4 py-2 rounded-lg border pf-border-paper text-sm">Cancelar</button>
        <button type="submit" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Salvar caixinhas</button>
      </div>

      <p id="dist-msg" class="text-[10px] text-rose-500 dark:text-rose-400 hidden"></p>
    </form>
  `);

  let boxesData = boxes.map(b => ({ ...b }));
  const totalInput = document.getElementById('dist-total');
  const sumInput = document.getElementById('dist-sum');
  const msgEl = document.getElementById('dist-msg');

  function renderBoxes() {
    const container = document.getElementById('dist-boxes');
    container.innerHTML = boxesData.map((b, i) => `
      <div class="flex items-center gap-2 p-2 rounded-lg pf-bg-surface border pf-border-paper" id="dist-box-${b.id}">
        <input name="name-${i}" value="${PF.esc(b.name)}" class="flex-1 px-2 py-1.5 rounded-lg bg-transparent border-none text-sm focus:ring-0" />
        <select name="side-${i}" data-box-id="${b.id}" class="w-24 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs">
          <option value="" ${!b.side ? 'selected' : ''}>—</option>
          <option value="A" ${b.side === 'A' ? 'selected' : ''}>A (Pessoal)</option>
          <option value="B" ${b.side === 'B' ? 'selected' : ''}>B (Profissional)</option>
        </select>
        <input name="pct-${i}" type="number" step="0.01" min="0" max="100" value="${b.pct}" class="w-16 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs tabular text-right" data-box-id="${b.id}" />
        <span class="w-16 text-xs text-right tabular pf-text-paper-soft" id="dist-val-${b.id}">${PF.fmtBRL(b.balance)}</span>
        <button type="button" data-remove-box="${b.id}" class="p-1.5 rounded hover:bg-rose-500/10 text-rose-500" title="Remover"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
      </div>
    `).join('');
    bindBoxInputs();
  }

  function bindBoxInputs() {
    document.querySelectorAll('#dist-boxes input[name^="pct-"]').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value) || 0;
        const others = Array.from(document.querySelectorAll('#dist-boxes input[name^="pct-"]')).filter(x => x !== e.target);
        const remaining = 100 - val;
        if (others.length > 0) {
          const each = remaining / others.length;
          others.forEach(x => { x.value = each.toFixed(2); });
        }
        recalc();
      });
    });
    document.querySelectorAll('[data-remove-box]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.removeBox;
        const el = document.getElementById(`dist-box-${id}`);
        if (el) el.remove();
        const idx = boxesData.findIndex(x => x.id === id);
        if (idx >= 0) boxesData.splice(idx, 1);
        if (boxesData.length === 0) {
          boxesData.push({ id: PF.uid(), name: 'Nova Caixinha', pct: 100, balance: 0 });
          renderBoxes();
        } else {
          recalc();
        }
      });
    });
  }

  function recalc() {
    const total = parseFloat(totalInput.value) || 0;
    let sum = 0;
    const pctInputs = document.querySelectorAll('#dist-boxes input[name^="pct-"]');
    pctInputs.forEach(inp => { sum += parseFloat(inp.value) || 0; });
    sumInput.value = sum.toFixed(2);

    if (Math.abs(sum - 100) > 0.01) {
      msgEl.textContent = `As porcentagens somam ${sum.toFixed(2)}% (devem somar 100%).`;
      msgEl.classList.remove('hidden');
    } else {
      msgEl.classList.add('hidden');
    }

    pctInputs.forEach(inp => {
      const boxId = inp.dataset.boxId;
      const pct = parseFloat(inp.value) || 0;
      const val = total * (pct / 100);
      const valEl = document.getElementById(`dist-val-${boxId}`);
      if (valEl) valEl.textContent = PF.fmtBRL(val);
      const b = boxesData.find(x => x.id === boxId);
      if (b) { b.pct = pct; b.balance = val; }
    });
  }

  bindBoxInputs();
  recalc();

  document.querySelectorAll('[data-action="add-box"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      boxesData.push({ id: PF.uid(), name: 'Nova Caixinha', pct: 0, balance: 0 });
      renderBoxes();
      recalc();
    });
  });

  document.getElementById('form-bucket-dist').addEventListener('submit', (e) => {
    e.preventDefault();
    const total = parseFloat(totalInput.value) || 0;
    let sum = 0;
    document.querySelectorAll('#dist-boxes input[name^="pct-"]').forEach(inp => { sum += parseFloat(inp.value) || 0; });
    if (Math.abs(sum - 100) > 0.01) {
      msgEl.textContent = `As porcentagens somam ${sum.toFixed(2)}%. Ajuste para 100% antes de salvar.`;
      msgEl.classList.remove('hidden');
      return;
    }
    const nameInputs = document.querySelectorAll('#dist-boxes input[name^="name-"]');

    state.buckets = state.buckets.filter(b => b.type !== 'box');
    const now = new Date().toISOString();
    boxesData.forEach((b, i) => {
      const name = (nameInputs[i] && nameInputs[i].value) || b.name || 'Caixinha';
      const pctInput = document.querySelector('#dist-boxes input[name^="pct-"][data-box-id="' + b.id + '"]');
      const pct = pctInput ? (parseFloat(pctInput.value) || 0) : 0;
      const sideInput = document.querySelector('#dist-boxes select[name^="side-"][data-box-id="' + b.id + '"]');
      const side = sideInput ? (sideInput.value || null) : null;
      const scope = side === 'A' ? 'Pessoal' : side === 'B' ? 'Profissional' : null;
      const balance = total * (pct / 100);
      PF.data.createItem(state, 'buckets', {
        id: b.id,
        name: name,
        type: 'box',
        side: side,
        scope: scope,
        pct: pct || 0,
        balance: balance,
        goal: 0,
        desc: 'Distribuída em ' + now.slice(0, 10),
        bank: '',
        color: '#8b5cf6',
        icon: 'squares',
        updatedAt: now,
        deletedAt: null
      });
    });

    PF.saveState();
    PF.closeModal();
    PF.toast('Caixinhas salvas!');
    PF.render();
  });
}

PF.register('dashboard', {
    render() {
      const state = PF.state;
      const nubankTotal = bankTotal('Nubank');
      const interTotal = bankTotal('Inter');
      const grandTotal = nubankTotal + interTotal;
      const facBucket = state.buckets.find(b => b.id === 'faculdade') || { balance: 0, goal: 1500 };
      const facPct = Math.min(100, Math.round((facBucket.balance / (state.facultyMonthlyGoal || 1500)) * 100));
      const revPct = Math.min(100, Math.round((state.monthRevenueSoFar / (state.revenueGoal || 3809.90)) * 100));
      const totalDebt = state.debts.reduce((s, d) => s + (Number(d.balance) || 0), 0);

      const nubankBoxes = state.buckets.filter(b => b.bank === 'Nubank');
      const interBoxes = state.buckets.filter(b => b.bank === 'Inter');

      return `
        ${(PF.firebase && PF.firebase.uid && !state.refNoticeDismissed) ? `
        <div class="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 fade-in">
          <div class="flex items-center gap-2.5 text-sm text-amber-800 dark:text-amber-200">
            <i data-lucide="info" class="w-4 h-4 shrink-0 text-amber-500"></i>
            <span>Os saldos das caixinhas estão com a <strong>referência de 20/06/2026</strong> (R$ 1.309,97). Clique no lápis de cada caixinha para atualizar pro saldo de hoje ou zere tudo em Backup.</span>
          </div>
          <button data-action="dismiss-notice" class="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-100 transition">Entendi</button>
        </div>` : ''}

        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 fade-in">
          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium pf-text-paper-soft">Caixa Geral (2 bancos)</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><i data-lucide="wallet" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(grandTotal)}</p>
            <p class="text-xs pf-text-paper-soft mt-1">Nubank: ${PF.fmtBRL(nubankTotal)} • Inter: ${PF.fmtBRL(interTotal)}</p>
          </div>

          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium pf-text-paper-soft">Prioridade: Faculdade (1/3)</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><i data-lucide="graduation-cap" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(facBucket.balance)} <span class="text-xs font-normal pf-text-paper-soft">/ ${PF.fmtBRL(state.facultyMonthlyGoal)}</span></p>
            <div class="w-full h-2 rounded-full pf-bg-surface overflow-hidden mt-2">
              <div class="h-full bg-emerald-500 rounded-full transition-all" style="width:${facPct}%"></div>
            </div>
          </div>

          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium pf-text-paper-soft">Meta de Faturamento</span>
              <span class="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-500 flex items-center justify-center"><i data-lucide="target" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(state.monthRevenueSoFar)} <span class="text-xs font-normal pf-text-paper-soft">/ ${PF.fmtBRL(state.revenueGoal)}</span></p>
            <div class="w-full h-2 rounded-full pf-bg-surface overflow-hidden mt-2">
              <div class="h-full bg-orange-500 rounded-full transition-all" style="width:${revPct}%"></div>
            </div>
          </div>

          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium pf-text-paper-soft">Dívidas Separadas</span>
              <span class="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center"><i data-lucide="shield-alert" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular text-rose-500">${PF.fmtBRL(totalDebt)}</p>
          </div>
        </section>

        <section class="grid grid-cols-1 xl:grid-cols-3 gap-6 fade-in">
          <div class="xl:col-span-2 space-y-6">
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="w-3 h-3 rounded-full bg-purple-500"></span>
                  <h2 class="font-bold text-base">Caixinhas</h2>
                </div>
                <button data-action="open-bucket-distribution" class="px-3 py-1.5 rounded-xl pf-btn-red text-xs font-semibold">+ Nova Caixinha</button>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
                ${PF.data.activeItems(state, 'buckets').filter(b => b.type === 'box').map(renderBucketCard).join('')}
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm">
              <h3 class="font-semibold text-sm mb-1">Distribuição Atual</h3>
              <p class="text-xs pf-text-paper-soft mb-3">Saldos por caixinha</p>
              <div class="relative h-60 flex items-center justify-center">
                <canvas id="chart-buckets"></canvas>
              </div>
            </div>

            <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-2.5">
              <div class="flex items-center justify-between">
                <h3 class="font-semibold text-sm">Próximos passos</h3>
                <button data-goto="income" class="text-xs font-semibold text-orange-500 hover:underline">Lançar entrada</button>
              </div>
              <p class="text-xs pf-text-paper-soft mt-1">Comece lançando uma entrada para ativar a distribuição A/B e as caixinhas.</p>
            </div>
          </div>
        </section>
      `;
    },
    bind() {
      document.querySelectorAll('[data-action="dismiss-notice"]').forEach(el => {
        el.addEventListener('click', () => {
          PF.state.refNoticeDismissed = true;
          PF.saveState();
          PF.render();
        });
      });
      document.querySelectorAll('[data-edit-bucket]').forEach(el => {
        el.addEventListener('click', () => openEditBucketModal(el.dataset.editBucket));
      });
      document.querySelectorAll('[data-action="open-bucket-distribution"]').forEach(el => {
        el.addEventListener('click', () => openBucketDistributionModal());
      });
      document.querySelectorAll('[data-delete-bucket]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.deleteBucket;
          const b = PF.state.buckets.find(x => x.id === id);
          if (!b) return;
          if (!confirm(`Excluir a caixinha "${PF.esc(b.name)}"? O saldo será perdido.`)) return;
          PF.data.softDeleteItem(PF.state, 'buckets', id);
          PF.saveState();
          PF.closeModal();
          PF.toast('Caixinha excluída.');
          PF.render();
        });
      });
    },
    afterRender() {
      renderBankChart();
    }
  });
})();