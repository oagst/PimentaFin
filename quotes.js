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
                    <span>Total ao Cliente</span>
                    <span class="tabular text-emerald-400">${PF.fmtBRL(t.total)}</span>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <button data-action="copy-quote" class="py-2.5 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copiar p/ WhatsApp
                  </button>
                  <button data-action="save-quote" class="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="save" class="w-3.5 h-3.5"></i> Salvar Proposta
                  </button>
                </div>
              </div>

              <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold uppercase tracking-wider text-emerald-500">Para onde vai essa grana (só meu)</span>
                  <i data-lucide="lock" class="w-3.5 h-3.5 text-emerald-500"></i>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p class="text-emerald-600 dark:text-emerald-400 font-semibold">1/3 Faculdade</p>
                    <p class="text-base font-bold tabular">${PF.fmtBRL(t.facShare)}</p>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70">
                    <p class="text-slate-500 font-semibold">2/3 Restantes</p>
                    <p class="text-base font-bold tabular">${PF.fmtBRL(t.restShare)}</p>
                  </div>
                </div>
                <div class="space-y-1.5 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div class="flex justify-between"><span class="text-slate-500">Nubank • Fatura</span><span class="font-semibold tabular">${PF.fmtBRL(projFatura)}</span></div>
                  <div class="flex justify-between"><span class="text-slate-500">Inter • Reinvestimento</span><span class="font-semibold tabular text-orange-500">${PF.fmtBRL(projReinv)}</span></div>
                  <div class="flex justify-between"><span class="text-slate-500">Nubank • Reserva Pessoal</span><span class="font-semibold tabular">${PF.fmtBRL(projResPessoal)}</span></div>
                  <div class="flex justify-between"><span class="text-slate-500">Nubank • Dia a Dia</span><span class="font-semibold tabular">${PF.fmtBRL(projDia)}</span></div>
                  <div class="flex justify-between"><span class="text-slate-500">Nubank • Lazer</span><span class="font-semibold tabular">${PF.fmtBRL(projLazer)}</span></div>
                </div>
              </div>

              <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-3">
                <h3 class="font-bold text-sm">Orçamentos Salvos (${saved.length})</h3>
                ${saved.length === 0 ? `
                  <p class="text-xs text-slate-500 dark:text-slate-400">Salve uma proposta acima para acompanhar ou converter direto em entrada quando o cliente fechar.</p>
                ` : `
                  <div class="space-y-2 max-h-64 overflow-y-auto">
                    ${saved.slice().reverse().map(sq => `
                      <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <p class="text-sm font-semibold truncate">${PF.esc(sq.project || 'Projeto sem nome')}</p>
                            <p class="text-xs text-slate-500 truncate">${PF.esc(sq.client || 'Cliente')} • ${PF.fmtDateBR(sq.createdAt)}</p>
                          </div>
                          <span class="text-sm font-bold text-emerald-500 tabular shrink-0">${PF.fmtBRL(sq.total)}</span>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${sq.status === 'Pago' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}">${PF.esc(sq.status)}</span>
                          <div class="flex items-center gap-1.5">
                            ${sq.status !== 'Pago' ? `<button data-convert-quote="${sq.id}" class="text-[11px] font-semibold px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white transition">Virou entrada</button>` : ''}
                            <button data-del-quote="${sq.id}" class="p-1 text-slate-400 hover:text-rose-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                          </div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                `}
              </div>
            </div>
          </div>

          <details class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm overflow-hidden">
            <summary class="px-5 py-4 cursor-pointer font-bold text-sm flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <span class="flex items-center gap-2"><i data-lucide="message-square-quote" class="w-4 h-4 text-orange-500"></i> Sugestões / Argumentos de Negociação (10 frases)</span>
              <span class="text-xs font-normal text-slate-400">Clique para abrir</span>
            </summary>
            <div class="p-4 pt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 border-t border-slate-100 dark:border-slate-800">
              ${NEGOTIATION_SCRIPTS.map((txt, idx) => `
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                  <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><strong class="text-orange-500">${idx + 1}.</strong> ${PF.esc(txt)}</p>
                  <button data-copy-script="${idx}" class="shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-orange-500 hover:text-white text-[11px] font-semibold transition">Copiar</button>
                </div>
              `).join('')}
            </div>
          </details>
        </div>
      `;
    },

    bind() {
      const bindQ = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', () => { PF.state.quoteDraft[key] = el.value; PF.saveState(); });
      };
      bindQ('q-client', 'client'); bindQ('q-project', 'project');
      bindQ('q-date', 'quoteDate'); bindQ('q-start', 'projectStart'); bindQ('q-end', 'projectEnd');
      bindQ('q-notes', 'notes');

      const bindQD = (id, key, isBool = true) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', () => {
          PF.state.quoteDraft.discount[key] = isBool ? el.checked : (parseFloat(el.value) || 0);
          PF.saveState(); PF.render();
        });
      };
      bindQD('qd-edit-val-half', 'editValueHalf', true);
      bindQD('qd-edit-scope-half', 'editScopeHalf', true);
      bindQD('qd-cap-half', 'captureHalf', true);
      bindQD('qd-trans-free', 'transportFree', true);
      bindQD('qd-pct', 'totalPct', false);
      bindQD('qd-fixed', 'customFixed', false);

      document.querySelectorAll('[data-add-qitem]').forEach(btn => btn.addEventListener('click', () => {
        const t = btn.dataset.addQitem;
        const items = PF.state.quoteDraft.items;
        if (t === 'captacao') items.push({ id: PF.uid(), type: 'captacao', label: 'Captação com equipamento próprio', qty: 2, unit: 'hora', unitPrice: 200 });
        else if (t === 'edicao') items.push({ id: PF.uid(), type: 'edicao', label: 'Edição de vídeo', qty: 2, unit: 'hora', unitPrice: 100 });
        else if (t === 'transporte') items.push({ id: PF.uid(), type: 'transporte', label: 'Transporte (app de carona)', qty: 1, unit: 'fixo', unitPrice: 0 });
        else if (t === 'equipamento') items.push({ id: PF.uid(), type: 'equipamento', label: 'Amaran 200D', equipPct: 10, qty: 1, unit: 'fixo', unitPrice: 0 });
        else items.push({ id: PF.uid(), type: 'extra', label: 'Item adicional', qty: 1, unit: 'unidade', unitPrice: 100 });
        PF.saveState(); PF.render();
      }));

      document.querySelectorAll('[data-del-qitem]').forEach(btn => btn.addEventListener('click', () => {
        PF.state.quoteDraft.items = PF.state.quoteDraft.items.filter(x => x.id !== btn.dataset.delQitem);
        PF.saveState(); PF.render();
      }));

      document.querySelectorAll('[data-qfield]').forEach(inp => inp.addEventListener('change', () => {
        const it = PF.state.quoteDraft.items.find(x => x.id === inp.dataset.qid);
        if (!it) return;
        const f = inp.dataset.qfield;
        it[f] = (f === 'label' || f === 'unit') ? inp.value : (parseFloat(inp.value) || 0);
        PF.saveState(); PF.render();
      }));

      document.querySelectorAll('[data-copy-script]').forEach(btn => btn.addEventListener('click', () => {
        PF.copyText(NEGOTIATION_SCRIPTS[Number(btn.dataset.copyScript)] || '');
      }));

      document.querySelectorAll('[data-action="open-packages-modal"]').forEach(btn => btn.addEventListener('click', () => {
        PF.openModal(`
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Carregar Pacote</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <div class="space-y-2">
              <p class="text-xs font-bold uppercase text-purple-500">Fotografia (R$ 100/h + R$ 10/foto)</p>
              <button data-load-pkg="foto_entrada" class="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 transition flex justify-between"><span class="text-sm font-semibold">Entrada (1h30 + 10 fotos)</span><span class="text-sm font-bold text-emerald-500">R$ 250</span></button>
              <button data-load-pkg="foto_essencial" class="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 transition flex justify-between"><span class="text-sm font-semibold">Essencial (2h + 20 fotos)</span><span class="text-sm font-bold text-emerald-500">R$ 400</span></button>
              <button data-load-pkg="foto_estendido" class="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 transition flex justify-between"><span class="text-sm font-semibold">Estendido (2h30 + 30 fotos)</span><span class="text-sm font-bold text-emerald-500">R$ 550</span></button>
              <p class="text-xs font-bold uppercase text-orange-500 pt-2">Vídeo Mensal</p>
              <button data-load-pkg="video_mensal" class="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-orange-500 transition flex justify-between"><span class="text-sm font-semibold">Padrão (4 vídeos: 2h cap. + 5h ed.)</span><span class="text-sm font-bold text-emerald-500">R$ 700</span></button>
            </div>
          </div>
        `);
        document.querySelectorAll('[data-load-pkg]').forEach(pbtn => pbtn.addEventListener('click', () => {
          const k = pbtn.dataset.loadPkg;
          if (k === 'foto_entrada') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 1.5, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 10, unit: 'unidade', unitPrice: 10 }
          ];
          else if (k === 'foto_essencial') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 2, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 20, unit: 'unidade', unitPrice: 10 }
          ];
          else if (k === 'foto_estendido') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 2.5, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 30, unit: 'unidade', unitPrice: 10 }
          ];
          else if (k === 'video_mensal') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (1 visita / 4 vídeos)', qty: 2, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (4 vídeos)', qty: 5, unit: 'hora', unitPrice: 100 }
          ];
          PF.saveState(); PF.closeModal(); PF.toast('Pacote carregado!'); PF.render();
        }));
      }));

      document.querySelectorAll('[data-action="open-ai-import-modal"]').forEach(btn => btn.addEventListener('click', () => {
        PF.openModal(`
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Importar Orçamento da IA (JSON)</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <textarea id="ai-json-input" rows="8" placeholder='{"client":"João","project":"Ensaio","projectStart":"2026-12-30","items":[{"type":"captacao","label":"Captação","qty":2,"unit":"hora","unitPrice":100}]}' class="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"></textarea>
            <div class="flex justify-end gap-2">
              <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
              <button id="btn-apply-ai-json" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold">Preencher</button>
            </div>
          </div>
        `);
        document.getElementById('btn-apply-ai-json').addEventListener('click', () => {
          try {
            const data = JSON.parse(document.getElementById('ai-json-input').value);
            const q = ensureQuoteShape();
            if (data.client !== undefined) q.client = data.client;
            if (data.project !== undefined) q.project = data.project;
            if (data.quoteDate) q.quoteDate = data.quoteDate;
            if (data.projectStart !== undefined) q.projectStart = data.projectStart;
            if (data.projectEnd !== undefined) q.projectEnd = data.projectEnd;
            if (data.notes !== undefined) q.notes = data.notes;
            if (Array.isArray(data.items)) {
              q.items = data.items.map(it => ({
                id: PF.uid(),
                type: it.type || 'extra',
                label: it.label || 'Item',
                qty: Number(it.qty) || 1,
                unit: it.unit || 'hora',
                unitPrice: Number(it.unitPrice) || 0,
                equipPct: Number(it.equipPct) || 10
              }));
            }
            if (data.discount && typeof data.discount === 'object') {
              q.discount = { ...q.discount, ...data.discount };
            }
            PF.saveState(); PF.closeModal(); PF.toast('Orçamento importado da IA!'); PF.render();
          } catch { PF.toast('JSON inválido. Verifique as aspas e chaves.', 'error'); }
        });
      }));

      document.querySelectorAll('[data-action="copy-quote"]').forEach(btn => btn.addEventListener('click', () => {
        const q = ensureQuoteShape();
        const t = calcQuoteTotals(q);
        const period = q.projectStart
          ? (q.projectEnd ? `${PF.fmtDateBR(q.projectStart)} até ${PF.fmtDateBR(q.projectEnd)}` : PF.fmtDateBR(q.projectStart))
          : '';
        const lines = [
          `*ORÇAMENTO — PIMENTA AUDIOVISUAL*`,
          q.client ? `Cliente: ${q.client}` : '',
          q.project ? `Projeto: ${q.project}` : '',
          `Data do orçamento: ${PF.fmtDateBR(q.quoteDate)}`,
          period ? `Data do projeto: ${period}` : '',
          ``,
          `*Escopo:*`,
          ...q.items.map(it => {
            if (it.type === 'equipamento') {
              const v = t.servicesSub * ((Number(it.equipPct) || 0) / 100);
              return `• ${it.label} (${it.equipPct}% sobre serviços) = ${PF.fmtBRL(v)}`;
            }
            return `• ${it.label} (${it.qty} ${it.unit} x ${PF.fmtBRL(it.unitPrice)}) = ${PF.fmtBRL(it.qty * it.unitPrice)}`;
          }),
          ``,
          t.editValueDisc > 0 ? `Benefício parceria (-50% edição): -${PF.fmtBRL(t.editValueDisc)}` : '',
          t.editScopeDisc > 0 ? `Escopo reduzido (-50% tempo edição): -${PF.fmtBRL(t.editScopeDisc)}` : '',
          t.capDisc > 0 ? `Desconto captação (-50%): -${PF.fmtBRL(t.capDisc)}` : '',
          t.transDisc > 0 ? `Cortesia no transporte: -${PF.fmtBRL(t.transDisc)}` : '',
          t.totalDiscount > 0 ? `Subtotal: ${PF.fmtBRL(t.grossSubtotal)}\nDesconto total: -${PF.fmtBRL(t.totalDiscount)}` : '',
          `*Investimento total: ${PF.fmtBRL(t.total)}*`,
          q.notes ? `\n${q.notes}` : ''
        ].filter(Boolean);
        PF.copyText(lines.join('\n'));
      }));

      document.querySelectorAll('[data-action="save-quote"]').forEach(btn => btn.addEventListener('click', () => {
        const q = ensureQuoteShape();
        const t = calcQuoteTotals(q);
        if (t.total <= 0) { PF.toast('Adicione pelo menos um item com valor.', 'error'); return; }
        PF.state.savedQuotes.push({ id: PF.uid(), client: q.client, project: q.project, total: t.total, createdAt: PF.todayISO(), status: 'Enviado' });
        PF.saveState(); PF.toast('Orçamento salvo!'); PF.render();
      }));

      document.querySelectorAll('[data-del-quote]').forEach(btn => btn.addEventListener('click', () => {
        PF.state.savedQuotes = PF.state.savedQuotes.filter(x => x.id !== btn.dataset.delQuote);
        PF.saveState(); PF.render();
      }));

      document.querySelectorAll('[data-convert-quote]').forEach(btn => btn.addEventListener('click', () => {
        const sq = PF.state.savedQuotes.find(x => x.id === btn.dataset.convertQuote);
        if (!sq) return;
        sq.status = 'Pago';
        PF.saveState();
        PF.setTab('income');
        const sEl = document.getElementById('inc-source');
        const aEl = document.getElementById('inc-amount');
        if (sEl) sEl.value = `${sq.project || 'Job'} — ${sq.client || 'Cliente'}`;
        if (aEl) { aEl.value = sq.total.toFixed(2); aEl.dispatchEvent(new Event('input')); }
        PF.toast('Preenchido na Entrada! Agora confirme a distribuição.');
      }));
    }
  });
})();
