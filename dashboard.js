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
      <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col justify-between gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style="background:${b.color}20;color:${b.color}">
              <i data-lucide="${b.icon}" class="w-4 h-4"></i>
            </span>
            <div class="min-w-0">
              <p class="font-semibold text-sm truncate">${PF.esc(b.name)}</p>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${PF.esc(b.desc)}</p>
            </div>
          </div>
          <button data-edit-bucket="${b.id}" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white transition shrink-0" title="Ajustar saldo / meta">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
          </button>
        </div>
        <div>
          <p class="text-lg font-bold tabular">${PF.fmtBRL(b.balance)}</p>
          ${hasGoal ? `
            <div class="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div class="h-full rounded-full transition-all" style="width:${pct}%;background:${b.color}"></div>
            </div>
            <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular">Meta: ${PF.fmtBRL(b.goal)} (${pct}%)</p>
          ` : `<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Sem meta mensal fixa</p>`}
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
    const textColor = isDark ? '#94a3b8' : '#64748b';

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
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs text-slate-500">${PF.esc(b.bank)} — ${PF.esc(b.desc)}</p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Saldo atual (R$)</label>
            <input name="balance" type="number" step="0.01" required value="${b.balance}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 mb-1">Meta (R$, 0 = sem meta)</label>
            <input name="goal" type="number" step="0.01" min="0" value="${b.goal || 0}" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm tabular" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Salvar</button>
        </div>
      </form>
    `);
    document.getElementById('form-bucket').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      b.balance = parseFloat(fd.get('balance')) || 0;
      b.goal = Math.max(0, parseFloat(fd.get('goal')) || 0);
      if (b.id === 'faculdade') PF.state.facultyMonthlyGoal = b.goal || 1500;
      PF.saveState();
      PF.closeModal();
      PF.toast('Caixinha atualizada!');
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
        ${!state.refNoticeDismissed ? `
        <div class="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 fade-in">
          <div class="flex items-center gap-2.5 text-sm text-amber-800 dark:text-amber-200">
            <i data-lucide="info" class="w-4 h-4 shrink-0 text-amber-500"></i>
            <span>Os saldos das caixinhas estão com a <strong>referência de 20/06/2026</strong> (R$ 1.309,97). Clique no lápis de cada caixinha para atualizar pro saldo de hoje ou zere tudo em Backup.</span>
          </div>
          <button data-action="dismiss-notice" class="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-100 transition">Entendi</button>
        </div>` : ''}

        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 fade-in">
          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Caixa Geral (2 bancos)</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><i data-lucide="wallet" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(grandTotal)}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Nubank: ${PF.fmtBRL(nubankTotal)} • Inter: ${PF.fmtBRL(interTotal)}</p>
          </div>

          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Prioridade: Faculdade (1/3)</span>
              <span class="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><i data-lucide="graduation-cap" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(facBucket.balance)} <span class="text-xs font-normal text-slate-500">/ ${PF.fmtBRL(state.facultyMonthlyGoal)}</span></p>
            <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div class="h-full bg-emerald-500 rounded-full transition-all" style="width:${facPct}%"></div>
            </div>
          </div>

          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Meta de Faturamento</span>
              <span class="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-500 flex items-center justify-center"><i data-lucide="target" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular">${PF.fmtBRL(state.monthRevenueSoFar)} <span class="text-xs font-normal text-slate-500">/ ${PF.fmtBRL(state.revenueGoal)}</span></p>
            <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div class="h-full bg-orange-500 rounded-full transition-all" style="width:${revPct}%"></div>
            </div>
          </div>

          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Dívidas Separadas</span>
              <span class="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center"><i data-lucide="shield-alert" class="w-4 h-4"></i></span>
            </div>
            <p class="text-2xl font-bold tabular text-rose-500">${PF.fmtBRL(totalDebt)}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Ventilador fora daqui (terceiro)</p>
          </div>
        </section>

        <section class="grid grid-cols-1 xl:grid-cols-3 gap-6 fade-in">
          <div class="xl:col-span-2 space-y-6">
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="w-3 h-3 rounded-full bg-purple-500"></span>
                  <h2 class="font-bold text-base">NUBANK — Pessoal</h2>
                  <span class="text-xs px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-400 font-semibold tabular">${PF.fmtBRL(nubankTotal)}</span>
                </div>
                <span class="text-xs text-slate-500 dark:text-slate-400">${nubankBoxes.length} caixinhas</span>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
                ${nubankBoxes.map(renderBucketCard).join('')}
              </div>
            </div>

            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="w-3 h-3 rounded-full bg-orange-500"></span>
                  <h2 class="font-bold text-base">INTER — Pimenta Audiovisual</h2>
                  <span class="text-xs px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold tabular">${PF.fmtBRL(interTotal)}</span>
                </div>
                <span class="text-xs text-slate-500 dark:text-slate-400">${interBoxes.length} caixinhas</span>
              </div>
              <div class="grid grid-cols-2 gap-3">
                ${interBoxes.map(renderBucketCard).join('')}
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm">
              <h3 class="font-semibold text-sm mb-1">Distribuição Atual</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mb-3">Saldos por caixinha</p>
              <div class="relative h-60 flex items-center justify-center">
                <canvas id="chart-buckets"></canvas>
              </div>
            </div>

            <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-2.5">
              <div class="flex items-center justify-between">
                <h3 class="font-semibold text-sm">Ordem de Prioridade</h3>
                <button data-goto="income" class="text-xs font-semibold text-orange-500 hover:underline">Lançar entrada</button>
              </div>
              <ol class="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <li class="flex items-center gap-2"><span class="w-5 h-5 rounded-md bg-emerald-500/15 text-emerald-500 font-bold flex items-center justify-center">1</span> <span><strong>1/3 direto → Faculdade</strong> (meta R$ 1.500)</span></li>
                <li class="flex items-center gap-2"><span class="w-5 h-5 rounded-md bg-purple-500/15 text-purple-500 font-bold flex items-center justify-center">2</span> <span>Contas fixas e Fatura do Cartão</span></li>
                <li class="flex items-center gap-2"><span class="w-5 h-5 rounded-md bg-orange-500/15 text-orange-500 font-bold flex items-center justify-center">3</span> <span>Reinvestimento Pimenta (R$ 250/mês)</span></li>
                <li class="flex items-center gap-2"><span class="w-5 h-5 rounded-md bg-rose-500/15 text-rose-500 font-bold flex items-center justify-center">4</span> <span>Dívidas (Notebook / Lucas — valor livre)</span></li>
                <li class="flex items-center gap-2"><span class="w-5 h-5 rounded-md bg-blue-500/15 text-blue-500 font-bold flex items-center justify-center">5</span> <span>Reserva Pessoal, Dia a Dia e Lazer</span></li>
              </ol>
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
    },
    afterRender() {
      renderBankChart();
    }
  });
})();
