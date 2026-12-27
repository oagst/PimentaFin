(() => {
  const QUOTE_UNITS = [
    { v: 'hora', l: 'hora' },
    { v: 'diaria', l: 'diária' },
    { v: 'unidade', l: 'unid.' },
    { v: 'km', l: 'km' },
    { v: 'pacote', l: 'pacote' },
    { v: 'fixo', l: 'fixo' },
  ];

  const EQUIP_SUGGESTIONS = ['Amaran 200D', 'Gimbal', 'Monitor', 'Balão Chinês'];

  const NEGOTIATION_SCRIPTS = [
    'Entendo, obrigado por me falar. Você comparou com outro orçamento ou ficou acima do que tinha separado?',
    'Esse valor inclui direção de pose durante todo o ensaio, [25] fotos editadas uma a uma e entrega em galeria online em até [7] dias. Quer que eu te mostre a opção que cabe melhor pra você?',
    'Consigo chegar em R$[X] com um pacote menor: [1h e 15 fotos] em vez de [1h30 e 25]. O que você prefere manter: tempo ou quantidade de fotos?',
    'O ensaio dura [1h30] comigo, mas meu trabalho nele passa de [5h] contando planejamento, seleção e edição de cada foto. É isso que o pacote cobre.',
    'Foto extra é R$[15] porque cada uma passa por seleção e edição individual, igual às do pacote. Se quiser várias, o combo de 10 sai R$[120].',
    'A hora extra é R$[100] porque além de fotografar mais, são mais fotos pra selecionar e editar depois — e sua data fica bloqueada só pra você.',
    'Pra reservar sua data é 50% de sinal e o restante no dia. Sem sinal eu não consigo segurar a agenda, porque outra pessoa pode fechar o horário.',
    'Se outro orçamento estiver mais barato, vale comparar: quantas fotos editadas, quanto tempo, tem direção de pose e qual o prazo de entrega? Às vezes é um pacote menor.',
    'Posso parcelar em até [3x] no cartão, ou no Pix fica R$[X]. Qual forma fica melhor pra você?',
    'Sem problema se não for o momento. O valor dessa tabela vale até [data]; quando quiser, me chama que a gente monta o pacote do seu tamanho.'
  ];

  function ensureQuoteShape() {
    const state = PF.state;
    const q = state.quoteDraft || (state.quoteDraft = PF.defaultState().quoteDraft);
    if (!q.quoteDate) q.quoteDate = PF.todayISO();
    if (q.projectStart === undefined) q.projectStart = '';
    if (q.projectEnd === undefined) q.projectEnd = '';
    if (typeof q.discount !== 'object' || q.discount === null) {
      q.discount = {
        editValueHalf: false,
        editScopeHalf: false,
        captureHalf: false,
        transportFree: false,
        totalPct: 0,
        customFixed: Number(q.discount) || 0
      };
    }
    q.items = (q.items || []).map(it => ({
      unit: it.unit || (it.type === 'transporte' ? 'fixo' : 'hora'),
      equipPct: Number(it.equipPct) || 10,
      ...it
    }));
    return q;
  }

  function calcQuoteTotals(q) {
    const d = q.discount;
    let capSub = 0, editSub = 0, transSub = 0, extraSub = 0;

    q.items.forEach(it => {
      if (it.type === 'equipamento') return;
      const line = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
      if (it.type === 'captacao') capSub += line;
      else if (it.type === 'edicao') editSub += line;
      else if (it.type === 'transporte') transSub += line;
      else extraSub += line;
    });

    const servicesSub = capSub + editSub + extraSub;
    const equipSub = q.items
      .filter(it => it.type === 'equipamento')
      .reduce((s, it) => s + (servicesSub * ((Number(it.equipPct) || 0) / 100)), 0);

    const grossSubtotal = servicesSub + transSub + equipSub;

    const editScopeDisc = d.editScopeHalf ? editSub * 0.5 : 0;
    const editValueDisc = (!d.editScopeHalf && d.editValueHalf) ? editSub * 0.5 : 0;
    const capDisc = d.captureHalf ? capSub * 0.5 : 0;
    const transDisc = d.transportFree ? transSub : 0;

    const afterItemDisc = Math.max(0, grossSubtotal - editScopeDisc - editValueDisc - capDisc - transDisc);
    const pctDisc = afterItemDisc * ((Math.max(0, Number(d.totalPct) || 0)) / 100);
    const fixedDisc = Math.max(0, Number(d.customFixed) || 0);
    const totalDiscount = editScopeDisc + editValueDisc + capDisc + transDisc + pctDisc + fixedDisc;
    const total = Math.max(0, grossSubtotal - totalDiscount);

    return {
      capSub, editSub, transSub, extraSub, equipSub, servicesSub,
      grossSubtotal, editScopeDisc, editValueDisc, capDisc, transDisc,
      pctDisc, fixedDisc, totalDiscount, total,
      facShare: total / 3,
      restShare: total - (total / 3)
    };
  }

  PF.register('quotes', {
    render() {
      const q = ensureQuoteShape();
      const d = q.discount;
      const t = calcQuoteTotals(q);
      const saved = PF.state.savedQuotes || [];

      let rem = t.restShare;
      const alloc = (amt) => { const v = Math.max(0, Math.min(rem, amt)); rem -= v; return v; };
      const projFatura = alloc(150);
      const projReinv = alloc(250);
      const projResPessoal = alloc(rem * 0.35);
      const projDia = alloc(rem * 0.50);
      const projLazer = rem;

      return `
        <div class="space-y-6 fade-in">
          <div class="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <div class="xl:col-span-3 p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-lg font-bold">Montar Orçamento — Pimenta Audiovisual</h2>
                  <p class="text-xs text-slate-500 dark:text-slate-400">Edição R$ 100/h • Captação R$ 200/h (mín. 2h) • Transporte livre</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button data-action="open-packages-modal" class="px-2.5 py-1.5 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 hover:bg-purple-500 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="package" class="w-3.5 h-3.5"></i> Carregar Pacote
                  </button>
                  <button data-action="open-ai-import-modal" class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> Importar da IA
                  </button>
                </div>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <button data-add-qitem="captacao" class="px-2.5 py-1.5 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 hover:bg-orange-500 hover:text-white text-xs font-semibold transition">+ Captação</button>
                <button data-add-qitem="edicao" class="px-2.5 py-1.5 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500 hover:text-white text-xs font-semibold transition">+ Edição</button>
                <button data-add-qitem="transporte" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white text-xs font-semibold transition">+ Transporte</button>
                <button data-add-qitem="equipamento" class="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white text-xs font-semibold transition">+ Equipamento</button>
                <button data-add-qitem="extra" class="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold transition">+ Item extra</button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-medium text-slate-500 mb-1">Cliente</label>
                  <input id="q-client" value="${PF.esc(q.client)}" placeholder="Nome do cliente" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-500 mb-1">Projeto</label>
                  <input id="q-project" value="${PF.esc(q.project)}" placeholder="Ex.: Ensaio / Vídeo Mensal" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-xs font-medium text-slate-500 mb-1">Data do orçamento</label>
                  <input id="q-date" type="date" value="${PF.esc(q.quoteDate)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-500 mb-1">Projeto (Início)</label>
                  <input id="q-start" type="date" value="${PF.esc(q.projectStart)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-500 mb-1">Projeto (Fim / opcional)</label>
                  <input id="q-end" type="date" value="${PF.esc(q.projectEnd)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm" />
                </div>
              </div>

              <div class="space-y-2">
                ${q.items.map(it => {
                  if (it.type === 'equipamento') {
                    const eqVal = t.servicesSub * ((Number(it.equipPct) || 0) / 100);
                    return `
                      <div class="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/20">
                        <div class="col-span-12 sm:col-span-5">
                          <input list="equip-list" data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" placeholder="Qual equipamento?" class="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                        </div>
                        <div class="col-span-5 sm:col-span-3 flex items-center gap-1">
                          <input type="number" step="1" min="0" data-qfield="equipPct" data-qid="${it.id}" value="${it.equipPct}" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs sm:text-sm tabular" title="% sobre serviços" />
                          <span class="text-xs font-semibold text-rose-500">%</span>
                        </div>
                        <div class="col-span-6 sm:col-span-3 text-right text-xs sm:text-sm font-bold tabular text-rose-500">${PF.fmtBRL(eqVal)}</div>
                        <button data-del-qitem="${it.id}" class="col-span-1 flex justify-end text-slate-400 hover:text-rose-500 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                      </div>`;
                  }
                  const line = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
                  return `
                    <div class="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <input data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" class="col-span-12 sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                      <div class="col-span-3 sm:col-span-2">
                        <input type="number" step="0.5" min="0" data-qfield="qty" data-qid="${it.id}" value="${it.qty}" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs tabular" title="Qtd" />
                      </div>
                      <div class="col-span-4 sm:col-span-2">
                        <select data-qfield="unit" data-qid="${it.id}" class="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
                          ${QUOTE_UNITS.map(u => `<option value="${u.v}" ${it.unit === u.v ? 'selected' : ''}>${u.l}</option>`).join('')}
                        </select>
                      </div>
                      <div class="col-span-4 sm:col-span-2">
                        <input type="number" step="1" min="0" data-qfield="unitPrice" data-qid="${it.id}" value="${it.unitPrice}" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs tabular" title="Valor unit." />
                      </div>
                      <div class="col-span-10 sm:col-span-1 text-right text-xs font-bold tabular">${PF.fmtBRL(line)}</div>
                      <button data-del-qitem="${it.id}" class="col-span-2 sm:col-span-1 flex justify-end text-slate-400 hover:text-rose-500 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                    </div>`;
                }).join('')}
                <datalist id="equip-list">${EQUIP_SUGGESTIONS.map(e => `<option value="${e}">`).join('')}</datalist>
              </div>

              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Desconto Inteligente & Escopo</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900">
                    <input type="checkbox" id="qd-edit-val-half" ${d.editValueHalf ? 'checked' : ''} class="rounded" />
                    <span><strong>-50% valor da edição</strong> (parceria/amigo)</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900">
                    <input type="checkbox" id="qd-edit-scope-half" ${d.editScopeHalf ? 'checked' : ''} class="rounded" />
                    <span><strong>-50% tempo de edição</strong> (escopo menor)</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900">
                    <input type="checkbox" id="qd-cap-half" ${d.captureHalf ? 'checked' : ''} class="rounded" />
                    <span>-50% na Captação</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900">
                    <input type="checkbox" id="qd-trans-free" ${d.transportFree ? 'checked' : ''} class="rounded" />
                    <span>Cortesia no Transporte</span>
                  </label>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-1">Desconto % no total</label>
                    <input id="qd-pct" type="number" step="1" min="0" max="100" value="${d.totalPct}" class="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular text-right" />
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-1">Desconto livre (R$)</label>
                    <input id="qd-fixed" type="number" step="1" min="0" value="${d.customFixed}" class="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular text-right" />
                  </div>
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-500 mb-1">Condições / Observações</label>
                <textarea id="q-notes" rows="2" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">${PF.esc(q.notes)}</textarea>
              </div>
            </div>

            <div class="xl:col-span-2 space-y-4">
              <div class="p-6 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white border border-slate-700/60 shadow-xl space-y-4">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold uppercase tracking-wider text-orange-400">Resumo do Orçamento (Cliente)</span>
                  <i data-lucide="clapperboard" class="w-4 h-4 text-orange-400"></i>
                </div>
                <div class="space-y-1.5 text-sm border-b border-slate-700/80 pb-3">
                  ${t.capSub > 0 ? `<div class="flex justify-between text-slate-300"><span>Captação</span><span class="tabular">${PF.fmtBRL(t.capSub)}</span></div>` : ''}
                  ${t.editSub > 0 ? `<div class="flex justify-between text-slate-300"><span>Edição</span><span class="tabular">${PF.fmtBRL(t.editSub)}</span></div>` : ''}
                  ${t.transSub > 0 ? `<div class="flex justify-between text-slate-300"><span>Transporte</span><span class="tabular">${PF.fmtBRL(t.transSub)}</span></div>` : ''}
                  ${t.equipSub > 0 ? `<div class="flex justify-between text-slate-300"><span>Equipamento</span><span class="tabular">${PF.fmtBRL(t.equipSub)}</span></div>` : ''}
                  ${t.extraSub > 0 ? `<div class="flex justify-between text-slate-300"><span>Extras</span><span class="tabular">${PF.fmtBRL(t.extraSub)}</span></div>` : ''}
                  ${t.totalDiscount > 0 ? `<div class="flex justify-between text-amber-300"><span>Desconto</span><span class="tabular">-${PF.fmtBRL(t.totalDiscount)}</span></div>` : ''}
                  <div class="flex justify-between text-xl font-bold pt-2 border-t border-slate-700/60">
