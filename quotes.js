(() => {
  const CUSTOM_PACKAGES_KEY = 'pimentafin_custom_packages_v1';

  const QUOTE_UNITS = [
    { v: 'hora', l: 'hora' },
    { v: 'diaria', l: 'diária' },
    { v: 'unidade', l: 'unid.' },
    { v: 'km', l: 'km' },
    { v: 'pacote', l: 'pacote' },
    { v: 'fixo', l: 'fixo' },
  ];

  const VIDEO_PRESETS = [
    { id: 'simples', label: 'Simples', hours: 0.5 },
    { id: 'intermediario', label: 'Intermediário', hours: 1 },
    { id: 'avancado', label: 'Avançado', hours: 2 },
    { id: 'complexo', label: 'Complexo', hours: 3 },
  ];

  const DELIVERABLE_STATUSES = ['Pendente', 'Em edição', 'Revisão', 'Aprovado'];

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

  const SECRETARY_PROMPT = [
    'Você é a secretária comercial da Pimenta Audiovisual. Antes de montar o orçamento, faça no máximo 6 perguntas curtas e objetivas ao usuário (ex.: cliente, tipo de projeto, datas, quantidade/nível de vídeos ou fotos, transporte/equipamento, desconto ou observações).',
    'Depois que o usuário responder, gere EXCLUSIVAMENTE um JSON puro válido (sem markdown, sem ```json, sem comentários ou texto extra) seguindo exatamente este formato:',
    '{"client":"","project":"","quoteDate":"YYYY-MM-DD","projectStart":"","projectEnd":"","items":[{"type":"captacao|edicao|transporte|equipamento|extra","label":"","qty":1,"unit":"hora|diaria|unidade|km|pacote|fixo","unitPrice":0,"videoCount":1,"videoHours":1,"presetId":"intermediario","equipPct":10}],"discount":{"editValueHalf":false,"editScopeHalf":false,"captureHalf":false,"transportFree":false,"totalPct":0,"customFixed":0},"deliverables":[{"title":"","qty":1,"status":"Pendente","note":""}],"notes":""}'
  ].join('\n');

  const SCHEMA_JSON = JSON.stringify({
    client: 'Nome do cliente',
    project: 'Título do projeto',
    quoteDate: '2026-12-27',
    projectStart: '2026-12-30',
    projectEnd: '',
    items: [
      {
        type: 'captacao',
        label: 'Captação com equipamento próprio',
        qty: 2,
        unit: 'hora',
        unitPrice: 200
      },
      {
        type: 'edicao',
        label: 'Edição de vídeo',
        qty: 3,
        unit: 'hora',
        unitPrice: 100,
        videoCount: 3,
        videoHours: 1,
        presetId: 'intermediario'
      }
    ],
    discount: {
      editValueHalf: false,
      editScopeHalf: false,
      captureHalf: false,
      transportFree: false,
      totalPct: 0,
      customFixed: 0
    },
    deliverables: [
      { title: 'Vídeo final editado', qty: 3, status: 'Pendente', note: 'Formato vertical 9:16' }
    ],
    notes: 'Entrega em até 7 dias úteis após aprovação. Sinal de 50% para início.'
  }, null, 2);

  function fmtHours(h) {
    const num = Math.max(0, Number(h) || 0);
    const rounded = Math.round(num * 100) / 100;
    return `${String(rounded).replace('.', ',')}h`;
  }

  function isIsoDate(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
  }

  function loadCustomPackages() {
    try {
      const raw = localStorage.getItem(CUSTOM_PACKAGES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveCustomPackages(list) {
    try {
      localStorage.setItem(CUSTOM_PACKAGES_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function buildDefaultDeliverablesFromItems(items) {
    const list = (items || [])
      .filter(it => it.type !== 'transporte' && it.type !== 'equipamento')
      .map(it => {
        const qty = it.type === 'edicao' && it.videoMode !== false
          ? Math.max(1, Number(it.videoCount) || Number(it.qty) || 1)
          : Math.max(1, Number(it.qty) || 1);
        return {
          id: PF.uid(),
          title: it.label || 'Entregável',
          qty,
          status: 'Pendente',
          note: it.type === 'edicao' && it.videoMode !== false
            ? `${qty} vídeo(s) • ${fmtHours(it.videoHours || 1)}/vídeo`
            : ''
        };
      });
    return list.length ? list : [{ id: PF.uid(), title: 'Entrega principal', qty: 1, status: 'Pendente', note: '' }];
  }

  function ensureQuoteShape() {
    const state = PF.state;
    const q = state.quoteDraft || (state.quoteDraft = PF.defaultState().quoteDraft);
    if (!isIsoDate(q.quoteDate)) q.quoteDate = PF.todayISO();
    if (q.projectStart === undefined || (q.projectStart && !isIsoDate(q.projectStart))) q.projectStart = '';
    if (q.projectEnd === undefined || (q.projectEnd && !isIsoDate(q.projectEnd))) q.projectEnd = '';

    if (typeof q.discount !== 'object' || q.discount === null) {
      q.discount = {
        editValueHalf: false,
        editScopeHalf: false,
        captureHalf: false,
        transportFree: false,
        totalPct: 0,
        customFixed: Number(q.discount) || 0
      };
    } else {
      q.discount.editValueHalf = Boolean(q.discount.editValueHalf);
      q.discount.editScopeHalf = Boolean(q.discount.editScopeHalf);
      q.discount.captureHalf = Boolean(q.discount.captureHalf);
      q.discount.transportFree = Boolean(q.discount.transportFree);
      q.discount.totalPct = Math.max(0, Math.min(100, Number(q.discount.totalPct) || 0));
      q.discount.customFixed = Math.max(0, Number(q.discount.customFixed) || 0);
      // Evita duplicar desconto de escopo e valor quando ambos vierem ativos
      if (q.discount.editScopeHalf && q.discount.editValueHalf) {
        q.discount.editValueHalf = false;
      }
    }

    const validUnits = new Set(QUOTE_UNITS.map(u => u.v));
    q.items = (q.items || []).map(it => {
      const unit = validUnits.has(it.unit) ? it.unit : (it.type === 'transporte' ? 'fixo' : 'hora');
      const isEdit = it.type === 'edicao';
      const videoMode = isEdit ? (it.videoMode !== undefined ? Boolean(it.videoMode) : unit === 'hora') : false;
      const videoCount = Math.max(0.5, Number(it.videoCount) || Number(it.qty) || 1);
      const videoHours = Math.max(0.25, Number(it.videoHours) || 1);
      const qty = isEdit && videoMode
        ? Number((videoCount * videoHours).toFixed(2))
        : Math.max(0, Number(it.qty) || 0);

      return {
        ...it,
        unit,
        qty,
        videoMode,
        videoCount,
        videoHours,
        presetId: it.presetId || 'intermediario',
        equipPct: Number(it.equipPct) || 10
      };
    });

    if (!Array.isArray(q.deliverables)) {
      q.deliverables = buildDefaultDeliverablesFromItems(q.items);
    }

    if (typeof q.rentalMode !== 'string') q.rentalMode = 'show';
    if (!['show', 'discount', 'hide'].includes(q.rentalMode)) q.rentalMode = 'show';
    q.rentalDiscountPct = Math.max(0, Math.min(100, Number(q.rentalDiscountPct) || 0));

    q.items = q.items.map(it => {
      it.hideUnitPrice = Boolean(it.hideUnitPrice);
      return it;
    });

    return q;
  }

  function newQuote() {
    PF.state.quoteDraft = {
      client: '',
      project: '',
      quoteDate: PF.todayISO(),
      projectStart: '',
      projectEnd: '',
      notes: 'Entrega em até 7 dias úteis após aprovação. Sinal de 50% para início.',
      discount: {
        editValueHalf: false,
        editScopeHalf: false,
        captureHalf: false,
        transportFree: false,
        totalPct: 0,
        customFixed: 0
      },
      rentalMode: 'show',
      rentalDiscountPct: 0,
      items: [],
      deliverables: []
    };
    PF.saveState();
    PF.render();
  }

  // Detecta pacote mensal de vídeo: item de edição em modo vídeo com múltiplos vídeos
  function detectPackageKind(q) {
    const items = q && q.items ? q.items : [];
    const hasMultiVideoEdit = items.some(it =>
      it.type === 'edicao' && it.videoMode && (Number(it.videoCount) || 0) >= 2
    );
    const hasVideoEdit = items.some(it => it.type === 'edicao' && it.videoMode);
    if (hasMultiVideoEdit) return 'pacote_mensal';
    if (hasVideoEdit) return 'video';
    return 'padrao';
  }

  function calcQuoteTotals(q) {
    const d = q.discount;
    let capSub = 0, editGrossSub = 0, editEffectiveSub = 0, transSub = 0, extraSub = 0;
    const scopeFactor = d.editScopeHalf ? 0.5 : 1;

    const itemMetrics = q.items.map(it => {
      if (it.type === 'equipamento') return { id: it.id, isEquip: true };
      const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
      const isEdit = it.type === 'edicao';
      const baseQty = isEdit && it.videoMode
        ? (Number(it.videoCount) || 0) * (Number(it.videoHours) || 0)
        : (Number(it.qty) || 0);
      const effectiveQty = isEdit ? Number((baseQty * scopeFactor).toFixed(2)) : baseQty;
      const grossLine = baseQty * unitPrice;
      const effectiveLine = effectiveQty * unitPrice;

      if (it.type === 'captacao') capSub += grossLine;
      else if (it.type === 'edicao') {
        editGrossSub += grossLine;
        editEffectiveSub += effectiveLine;
      } else if (it.type === 'transporte') transSub += grossLine;
      else extraSub += grossLine;

      return { id: it.id, isEquip: false, baseQty, effectiveQty, grossLine, effectiveLine };
    });

    const servicesSub = capSub + editEffectiveSub + extraSub;
    const equipSub = q.items
      .filter(it => it.type === 'equipamento' && q.rentalMode !== 'hide')
      .reduce((s, it) => {
        let v = servicesSub * ((Number(it.equipPct) || 0) / 100);
        if (q.rentalMode === 'discount') v *= 1 - (q.rentalDiscountPct / 100);
        return s + v;
      }, 0);

    const grossSubtotal = capSub + editGrossSub + transSub + equipSub + extraSub;

    const editScopeDisc = Math.max(0, editGrossSub - editEffectiveSub);
    const editValueDisc = (!d.editScopeHalf && d.editValueHalf) ? editEffectiveSub * 0.5 : 0;
    const capDisc = d.captureHalf ? capSub * 0.5 : 0;
    const transDisc = d.transportFree ? transSub : 0;

    const afterItemDisc = Math.max(0, grossSubtotal - editScopeDisc - editValueDisc - capDisc - transDisc);
    const pctDisc = afterItemDisc * ((Math.max(0, Number(d.totalPct) || 0)) / 100);
    const fixedDisc = Math.max(0, Number(d.customFixed) || 0);
    const totalDiscount = editScopeDisc + editValueDisc + capDisc + transDisc + pctDisc + fixedDisc;
    const total = Math.max(0, grossSubtotal - totalDiscount);
    const signal50 = total * 0.5;

    return {
      capSub,
      editSub: editGrossSub,
      editEffectiveSub,
      transSub,
      extraSub,
      equipSub,
      servicesSub,
      grossSubtotal,
      editScopeDisc,
      editValueDisc,
      capDisc,
      transDisc,
      pctDisc,
      fixedDisc,
      totalDiscount,
      total,
      signal50,
      balance50: Math.max(0, total - signal50),
      facShare: total / 3,
      restShare: total - (total / 3),
      itemMetrics
    };
  }

  function openCreatePackageModal(currentDraft) {
    const q = ensureQuoteShape();
    const base = currentDraft || q;
    PF.openModal(`
      <form id="form-create-pkg" class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">Criar Novo Pacote</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-xs pf-text-paper-soft">Salva os itens atuais do orçamento como um pacote reutilizável no navegador.</p>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Nome do pacote</label>
          <input name="name" required placeholder="Ex.: Reels Mensal Clínicas" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium pf-text-paper-soft mb-1">Categoria</label>
          <select name="category" class="w-full px-3 py-2.5 rounded-xl pf-bg-surface border pf-border-paper text-sm">
            <option value="Vídeo">Vídeo</option>
            <option value="Fotografia">Fotografia</option>
            <option value="Híbrido">Híbrido</option>
          </select>
        </div>
        <div class="p-3 rounded-xl pf-bg-surface border pf-border-paper text-xs pf-text-paper-soft">
          Itens incluídos: <strong>${base.items.length}</strong>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
          <button type="submit" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Salvar Pacote</button>
        </div>
      </form>
    `);

    document.getElementById('form-create-pkg').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const custom = loadCustomPackages();
      custom.push({
        id: PF.uid(),
        name,
        category: fd.get('category') || 'Vídeo',
        items: base.items.map(it => ({ ...it, id: PF.uid() }))
      });
      saveCustomPackages(custom);
      PF.closeModal();
      PF.toast(`Pacote "${name}" salvo!`);
      PF.render();
    });
  }

  PF.register('quotes', {
    render() {
      const q = ensureQuoteShape();
      const d = q.discount;
      const t = calcQuoteTotals(q);
      const saved = PF.data ? PF.data.activeItems(PF.state, 'savedQuotes') : (PF.state.savedQuotes || []);
      const customPkgs = loadCustomPackages();
      const metricsMap = new Map(t.itemMetrics.map(m => [m.id, m]));

      let rem = t.restShare;
      const alloc = (amt) => { const v = Math.max(0, Math.min(rem, amt)); rem -= v; return v; };
      const projFatura = alloc(150);
      const projReinv = alloc(250);
      const projResPessoal = alloc(rem * 0.35);
      const projDia = alloc(rem * 0.50);
      const projLazer = rem;
      const nubankPix = Number((t.facShare + projFatura + projResPessoal + projDia + projLazer).toFixed(2));
      const interPix = Number(projReinv.toFixed(2));

      return `
        <div class="space-y-6 fade-in">
          <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-6 w-full">
            <div class="p-5 sm:p-6 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-5 w-full">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-lg font-bold">Montar Orçamento — Pimenta Audiovisual</h2>
                  <p class="text-xs pf-text-paper-soft">Edição R$ 100/h • Captação R$ 200/h (mín. 2h) • Transporte livre</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button data-action="new-quote" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Novo Orçamento
                  </button>
                  <button data-action="open-packages-modal" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="package" class="w-3.5 h-3.5"></i> Carregar Pacote
                  </button>
                  <button data-action="open-create-pkg-modal" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="folder-plus" class="w-3.5 h-3.5"></i> Criar Pacote
                  </button>
                  <button data-action="open-ai-import-modal" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1">
                    <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> Importar da IA
                  </button>
                </div>
              </div>

              <!-- Área 1 — Quem é o cliente e qual o projeto -->
              <section class="p-4 rounded-xl pf-bg-surface border pf-border-paper space-y-3">
                <div class="flex items-center gap-2">
                  <i data-lucide="user" class="w-4 h-4 pf-text-paper-soft"></i>
                  <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Área 1 — Quem é o cliente e qual o projeto</span>
                </div>
                <p class="text-[11px] pf-text-paper-soft">Dados do cliente e do projeto.</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-medium pf-text-paper-soft mb-1">Cliente</label>
                    <input id="q-client" value="${PF.esc(q.client)}" placeholder="Nome do cliente" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium pf-text-paper-soft mb-1">Projeto</label>
                    <input id="q-project" value="${PF.esc(q.project)}" placeholder="Ex.: Ensaio / Vídeo Mensal" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data do orçamento</label>
                    <input id="q-date" type="date" value="${PF.esc(q.quoteDate)}" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium pf-text-paper-soft mb-1">Projeto (Início)</label>
                    <input id="q-start" type="date" value="${PF.esc(q.projectStart)}" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium pf-text-paper-soft mb-1">Projeto (Fim / opcional)</label>
                    <input id="q-end" type="date" value="${PF.esc(q.projectEnd)}" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-sm" />
                  </div>
                </div>
              </section>

              <!-- Área 2 — Quantas horas vou gastar no projeto -->
              <section class="p-4 rounded-xl pf-bg-surface border pf-border-paper space-y-3">
                <div class="flex items-center gap-2">
                  <i data-lucide="clock" class="w-4 h-4 pf-text-paper-soft"></i>
                  <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Área 2 — Quantas horas vou gastar no projeto</span>
                </div>
                <p class="text-[11px] pf-text-paper-soft">Captação e edição (tempo gasto no projeto).</p>
                <div class="flex flex-wrap gap-1.5">
                  <button data-add-qitem="captacao" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition">+ Captação</button>
                  <button data-add-qitem="edicao" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition">+ Edição</button>
                </div>

              <div class="space-y-2">
                ${q.items.filter(it => it.type === 'captacao' || it.type === 'edicao').map(it => {
                  const m = metricsMap.get(it.id) || { baseQty: it.qty, effectiveQty: it.qty, grossLine: 0, effectiveLine: 0 };
                  const isEdit = it.type === 'edicao';

                  if (isEdit && it.videoMode) {
                    return `
                      <div class="p-3 rounded-xl bg-red/10 border border-red/20 space-y-2.5">
                        <div class="grid grid-cols-12 gap-2 items-center">
                          <input data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" class="col-span-10 sm:col-span-7 px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs sm:text-sm" />
                          <button type="button" data-toggle-videomode="${it.id}" class="col-span-2 sm:col-span-4 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft text-[11px] font-semibold hover:bg-red/10 hover:text-white transition">Modo Livre</button>
                          <button data-del-qitem="${it.id}" class="col-span-1 flex justify-end pf-text-paper-soft hover:bg-red/10 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label class="block text-[10px] pf-text-paper-soft mb-0.5">Qtd. vídeos</label>
                            <input type="number" step="1" min="1" data-qfield="videoCount" data-qid="${it.id}" value="${it.videoCount}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" />
                          </div>
                          <div>
                            <label class="block text-[10px] pf-text-paper-soft mb-0.5">Preset</label>
                            <select data-qfield="presetId" data-qid="${it.id}" class="w-full px-1.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs">
                              ${VIDEO_PRESETS.map(p => `<option value="${p.id}" ${it.presetId === p.id ? 'selected' : ''}>${p.label} (${fmtHours(p.hours)})</option>`).join('')}
                              <option value="custom" ${it.presetId === 'custom' ? 'selected' : ''}>Personalizado</option>
                            </select>
                          </div>
                          <div>
                            <label class="block text-[10px] pf-text-paper-soft mb-0.5">Horas/vídeo</label>
                            <input type="number" step="0.25" min="0.25" data-qfield="videoHours" data-qid="${it.id}" value="${it.videoHours}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" />
                          </div>
                          <div>
                            <label class="block text-[10px] pf-text-paper-soft mb-0.5">R$/hora</label>
                            <input type="number" step="1" min="0" data-qfield="unitPrice" data-qid="${it.id}" value="${it.unitPrice}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" />
                          </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-red/20">
                          <span class="pf-text-paper tabular">
                            ${it.videoCount} vídeo(s) × ${fmtHours(it.videoHours)} =
                            ${d.editScopeHalf
                              ? `<span class="line-through pf-text-paper-soft">${fmtHours(m.baseQty)}</span> <strong class="pf-text-paper">${fmtHours(m.effectiveQty)} (-50% escopo)</strong>`
                              : `<strong>${fmtHours(m.baseQty)}</strong>`}
                          </span>
                          <span class="font-bold tabular">
                            ${d.editScopeHalf
                              ? `<span class="line-through pf-text-paper-soft mr-1">${PF.fmtBRL(m.grossLine)}</span><span class="pf-text-paper">${PF.fmtBRL(m.effectiveLine)}</span>`
                              : PF.fmtBRL(m.grossLine)}
                          </span>
                        </div>
                      </div>`;
                  }

                  return `
                    <div class="p-2.5 rounded-xl pf-bg-surface border pf-border-paper space-y-2">
                      <div class="flex flex-wrap items-center gap-2 min-w-0">
                        <input data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs sm:text-sm" />
                        <div class="flex items-center gap-2 min-w-0">
                          <input type="number" step="0.5" min="0" data-qfield="qty" data-qid="${it.id}" value="${it.qty}" class="w-20 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" title="Qtd" />
                          <select data-qfield="unit" data-qid="${it.id}" class="w-28 px-1.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs min-w-0">
                            ${QUOTE_UNITS.map(u => `<option value="${u.v}" ${it.unit === u.v ? 'selected' : ''}>${u.l}</option>`).join('')}
                          </select>
                        </div>
                        <input type="number" step="1" min="0" data-qfield="unitPrice" data-qid="${it.id}" value="${it.unitPrice}" class="w-24 px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" title="Valor unit." />
                        <label class="flex items-center gap-1 text-[10px] whitespace-nowrap min-w-0">
                          <input type="checkbox" data-qfield="hideUnitPrice" data-qid="${it.id}" ${it.hideUnitPrice ? 'checked' : ''} class="rounded" />
                          <span class="pf-text-paper-soft whitespace-nowrap text-xs">ocultar valor unitário</span>
                        </label>
                        <div class="text-right text-xs font-bold tabular min-w-[56px]">
                          ${isEdit && d.editScopeHalf ? `<span class="pf-text-paper">${PF.fmtBRL(m.effectiveLine)}</span>` : PF.fmtBRL(m.grossLine)}
                        </div>
                        <button data-del-qitem="${it.id}" class="flex-0 shrink-0 pf-text-paper-soft hover:bg-red/10 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                      </div>
                      ${isEdit ? `<div class="flex justify-end"><button type="button" data-toggle-videomode="${it.id}" class="text-[11px] font-semibold pf-text-paper-soft hover:bg-red/10">Usar presets de vídeo (Qtd × Preset)</button></div>` : ''}
                    </div>`;
                }).join('')}
              </div>

              <div class="p-4 rounded-xl pf-bg-surface border pf-border-paper space-y-3">
                <p class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Desconto Inteligente & Escopo</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label class="flex items-center gap-2 p-2 rounded-lg border pf-border-paper cursor-pointer hover:bg-red/10 pf-text-paper-soft">
                    <input type="checkbox" id="qd-edit-val-half" ${d.editValueHalf ? 'checked' : ''} class="rounded" />
                    <span><strong>-50% valor da edição</strong> (parceria/amigo)</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border pf-border-paper cursor-pointer hover:bg-red/10 pf-text-paper-soft">
                    <input type="checkbox" id="qd-edit-scope-half" ${d.editScopeHalf ? 'checked' : ''} class="rounded" />
                    <span><strong>-50% tempo de edição</strong> (escopo menor)</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border pf-border-paper cursor-pointer hover:bg-red/10 pf-text-paper-soft">
                    <input type="checkbox" id="qd-cap-half" ${d.captureHalf ? 'checked' : ''} class="rounded" />
                    <span>-50% na Captação</span>
                  </label>
                  <label class="flex items-center gap-2 p-2 rounded-lg border pf-border-paper cursor-pointer hover:bg-red/10 pf-text-paper-soft">
                    <input type="checkbox" id="qd-trans-free" ${d.transportFree ? 'checked' : ''} class="rounded" />
                    <span>Cortesia no Transporte</span>
                  </label>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-[11px] pf-text-paper-soft mb-1">Desconto % no total</label>
                    <input id="qd-pct" type="number" step="1" min="0" max="100" value="${d.totalPct}" class="w-full px-3 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs tabular text-right" />
                  </div>
                  <div>
                    <label class="block text-[11px] pf-text-paper-soft mb-1">Desconto livre (R$)</label>
                    <input id="qd-fixed" type="number" step="1" min="0" value="${d.customFixed}" class="w-full px-3 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs tabular text-right" />
                  </div>
                </div>
              </div>
            </section>

            <!-- Área 3 — O que vou precisar entregar -->
            <section class="p-4 rounded-xl pf-bg-surface border pf-border-paper space-y-3">
              <div class="flex items-center gap-2">
                <i data-lucide="check-circle" class="w-4 h-4 pf-text-paper-soft"></i>
                <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Área 3 — O que vou precisar entregar</span>
              </div>
              <p class="text-[11px] pf-text-paper-soft">Entregáveis vinculados ao orçamento.</p>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Entregáveis (Base Ilha de Edição)</p>
                  <p class="text-[11px] pf-text-paper-soft">Checklist vinculado ao orçamento para revisão.</p>
                </div>
                  <div class="flex gap-1.5">
                    <button type="button" data-action="sync-deliverables" class="px-2.5 py-1 rounded-lg border pf-border-paper text-[11px] font-semibold pf-text-paper-soft hover:bg-red/10 hover:text-white">Sincronizar itens</button>
                    <button type="button" data-action="add-deliverable" class="px-2.5 py-1 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft text-[11px] font-semibold hover:bg-red/10 hover:text-white transition">+ Entregável</button>
                  </div>
                </div>
                <div class="space-y-2">
                  ${q.deliverables.map(del => `
                    <div class="grid grid-cols-12 gap-2 items-center p-2 rounded-lg pf-bg-surface border pf-border-paper">
                      <input data-delfield="title" data-delid="${del.id}" value="${PF.esc(del.title)}" placeholder="Entregável" class="col-span-6 sm:col-span-4 px-2 py-1 rounded border pf-border-paper bg-transparent text-xs" />
                      <input type="number" min="1" data-delfield="qty" data-delid="${del.id}" value="${del.qty}" class="col-span-2 sm:col-span-1 px-1.5 py-1 rounded border pf-border-paper bg-transparent text-xs text-right tabular" />
                      <select data-delfield="status" data-delid="${del.id}" class="col-span-4 sm:col-span-2 px-1.5 py-1 rounded border pf-border-paper pf-bg-surface text-xs">
                        ${DELIVERABLE_STATUSES.map(st => `<option value="${st}" ${del.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                      </select>
                      <input data-delfield="note" data-delid="${del.id}" value="${PF.esc(del.note)}" placeholder="Obs." class="col-span-10 sm:col-span-4 px-2 py-1 rounded border pf-border-paper bg-transparent text-xs" />
                      <button type="button" data-del-deliverable="${del.id}" class="col-span-2 sm:col-span-1 flex justify-end pf-text-paper-soft hover:bg-red/10"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </section>
          </div>
          <div class="space-y-4 pt-2">
              <div class="flex items-center gap-2">
                <i data-lucide="package" class="w-4 h-4 pf-text-paper-soft"></i>
                <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Área 4 — O que vou precisar levar de material</span>
              </div>
              <p class="text-[11px] pf-text-paper-soft">Equipamento, transporte e extras.</p>

              <div class="p-3 rounded-xl pf-bg-surface border pf-border-paper space-y-2">
                <p class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Modo de aluguel</p>
                <select id="q-rental-mode" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs">
                  <option value="show" ${q.rentalMode === 'show' ? 'selected' : ''}>Mostrar valor do aluguel</option>
                  <option value="discount" ${q.rentalMode === 'discount' ? 'selected' : ''}>Mostrar valor do aluguel mas com desconto</option>
                  <option value="hide" ${q.rentalMode === 'hide' ? 'selected' : ''}>Não citar itens no orçamento</option>
                </select>
                <div id="q-rental-discount-wrap" class="${q.rentalMode === 'discount' ? '' : 'hidden'}">
                  <label class="block text-[11px] pf-text-paper-soft mb-1">Desconto no aluguel (%)</label>
                  <input id="q-rental-discount" type="number" step="1" min="0" max="100" value="${q.rentalDiscountPct}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" />
                </div>
                <div class="flex items-center gap-2 text-xs">
                  <input type="checkbox" id="q-hide-rental-price" ${q.hideRentalPrice ? 'checked' : ''} class="rounded" />
                  <label for="q-hide-rental-price" class="pf-text-paper-soft">Ocultar valor do aluguel no orçamento</label>
                </div>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <button data-add-qitem="transporte" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition">+ Transporte</button>
                <button data-add-qitem="equipamento" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition">+ Equipamento</button>
                <button data-add-qitem="extra" class="px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition">+ Item extra</button>
              </div>

              <div class="space-y-2">
                ${q.items.filter(it => it.type === 'transporte' || it.type === 'equipamento' || it.type === 'extra').map(it => {
                  if (it.type === 'equipamento') {
                    const eqVal = t.servicesSub * ((Number(it.equipPct) || 0) / 100);
                    return `
                      <div class="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-red/10 border border-red/20">
                        <div class="col-span-12 sm:col-span-5">
                          <input list="equip-list" data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" placeholder="Qual equipamento?" class="w-full px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs sm:text-sm" />
                        </div>
                        <div class="col-span-5 sm:col-span-3 flex items-center gap-1">
                          <input type="number" step="1" min="0" data-qfield="equipPct" data-qid="${it.id}" value="${it.equipPct}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs sm:text-sm tabular" title="% sobre serviços" />
                          <span class="text-xs font-semibold pf-text-paper">%</span>
                        </div>
                        <div class="col-span-4 sm:col-span-3 text-right text-xs sm:text-sm font-bold tabular pf-text-paper">${PF.fmtBRL(eqVal)}</div>
                        <div class="col-span-2 sm:col-span-1 flex items-center gap-1">
                          <label class="flex items-center gap-1 text-[10px]">
                            <input type="checkbox" data-qfield="hideUnitPrice" data-qid="${it.id}" ${it.hideUnitPrice ? 'checked' : ''} class="rounded" />
                            <span class="pf-text-paper-soft">ocultar valor</span>
                          </label>
                        </div>
                        <button data-del-qitem="${it.id}" class="col-span-1 flex justify-end pf-text-paper-soft hover:bg-red/10 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                      </div>`;
                  }

                  const m = metricsMap.get(it.id) || { baseQty: it.qty, effectiveQty: it.qty, grossLine: 0, effectiveLine: 0 };
                  return `
                    <div class="p-2.5 rounded-xl pf-bg-surface border pf-border-paper space-y-2">
                      <div class="grid grid-cols-12 gap-2 items-center">
                        <input data-qfield="label" data-qid="${it.id}" value="${PF.esc(it.label)}" class="col-span-12 sm:col-span-4 px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs sm:text-sm" />
                        <div class="col-span-3 sm:col-span-2">
                          <input type="number" step="0.5" min="0" data-qfield="qty" data-qid="${it.id}" value="${it.qty}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" title="Qtd" />
                        </div>
                        <div class="col-span-4 sm:col-span-2">
                          <select data-qfield="unit" data-qid="${it.id}" class="w-full px-1.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-xs">
                            ${QUOTE_UNITS.map(u => `<option value="${u.v}" ${it.unit === u.v ? 'selected' : ''}>${u.l}</option>`).join('')}
                          </select>
                        </div>
                        <div class="col-span-4 sm:col-span-2">
                          <input type="number" step="1" min="0" data-qfield="unitPrice" data-qid="${it.id}" value="${it.unitPrice}" class="w-full px-2 py-1.5 rounded-lg pf-bg-surface border pf-border-paper text-right text-xs tabular" title="Valor unit." />
                        </div>
                        <div class="col-span-4 sm:col-span-2 flex items-center gap-1">
                          <label class="flex items-center gap-1 text-[10px]">
                            <input type="checkbox" data-qfield="hideUnitPrice" data-qid="${it.id}" ${it.hideUnitPrice ? 'checked' : ''} class="rounded" />
                            <span class="pf-text-paper-soft">ocultar valor unitário</span>
                          </label>
                        </div>
                        <div class="col-span-10 sm:col-span-1 text-right text-xs font-bold tabular">
                          ${PF.fmtBRL(m.grossLine)}
                        </div>
                        <button data-del-qitem="${it.id}" class="col-span-2 sm:col-span-1 flex justify-end pf-text-paper-soft hover:bg-red/10 p-1"><i data-lucide="x" class="w-4 h-4"></i></button>
                      </div>
                    </div>`;
                }).join('')}
                <datalist id="equip-list">${EQUIP_SUGGESTIONS.map(e => `<option value="${e}">`).join('')}</datalist>
              </div>

              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Condições / Observações</label>
                <textarea id="q-notes" rows="2" class="w-full px-3 py-2 rounded-xl pf-bg-surface border pf-border-paper text-xs">${PF.esc(q.notes)}</textarea>
              </div>
            </section>
          </div>

            <div class="space-y-4">
              <div class="p-6 rounded-2xl pf-bg-surface border pf-border-paper pf-text-paper shadow-xl space-y-4">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold uppercase tracking-wider pf-text-paper-soft">Resumo do Orçamento (Cliente)</span>
                  <i data-lucide="clapperboard" class="w-4 h-4 pf-text-paper-soft"></i>
                </div>
                <div class="space-y-1.5 text-sm border-b pf-border-paper pb-3">
                  ${t.capSub > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Captação</span><span class="tabular">${PF.fmtBRL(t.capSub)}</span></div>` : ''}
                  ${t.editSub > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Edição</span><span class="tabular">${PF.fmtBRL(t.editEffectiveSub)}</span></div>` : ''}
                  ${t.transSub > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Transporte</span><span class="tabular">${PF.fmtBRL(t.transSub)}</span></div>` : ''}
                  ${t.equipSub > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Equipamento</span><span class="tabular">${PF.fmtBRL(t.equipSub)}</span></div>` : ''}
                  ${t.extraSub > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Extras</span><span class="tabular">${PF.fmtBRL(t.extraSub)}</span></div>` : ''}
                  ${t.editValueDisc > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Parceria (-50% valor edição)</span><span class="tabular">-${PF.fmtBRL(t.editValueDisc)}</span></div>` : ''}
                  ${t.totalDiscount > 0 ? `<div class="flex justify-between pf-text-paper-soft"><span>Desconto total</span><span class="tabular">-${PF.fmtBRL(t.totalDiscount)}</span></div>` : ''}
                  <div class="flex justify-between text-xl font-bold pt-2 border-t pf-border-paper">
                    <span>Total ao Cliente</span>
                    <span class="tabular pf-text-paper">${PF.fmtBRL(t.total)}</span>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div class="p-2.5 rounded-xl bg-red/10 border border-red/20">
                    <p class="pf-text-paper-soft font-medium">Sinal (50%)</p>
                    <p class="text-sm font-bold tabular pf-text-paper mt-0.5">${PF.fmtBRL(t.signal50)}</p>
                  </div>
                  <div class="p-2.5 rounded-xl pf-bg-surface2 border pf-border-paper">
                    <p class="pf-text-paper-soft font-medium">Saldo entrega (50%)</p>
                    <p class="text-sm font-bold tabular pf-text-paper mt-0.5">${PF.fmtBRL(t.balance50)}</p>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <button data-action="copy-quote" class="py-2.5 px-3 rounded-xl pf-btn-red font-semibold text-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copiar p/ WhatsApp
                  </button>
                  <button data-action="save-quote" class="py-2.5 px-3 rounded-xl pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white font-semibold text-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="save" class="w-3.5 h-3.5"></i> Salvar Proposta
                  </button>
                </div>
              </div>

              <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Para onde vai essa grana (só meu)</span>
                  <i data-lucide="lock" class="w-3.5 h-3.5 pf-text-paper-soft"></i>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs mb-3">
                  <div class="p-2.5 rounded-xl bg-red/10 border border-red/20">
                    <p class="pf-text-paper font-semibold">Pix Nubank</p>
                    <div class="flex items-baseline gap-1">
                      <span class="text-sm font-bold tabular pf-text-paper">${PF.fmtBRL(nubankPix)}</span>
                      <button data-copy-pix-nubank data-pix-value="${nubankPix.toFixed(2)}" class="p-1.5 rounded-lg pf-text-paper-soft hover:bg-red/10 hover:text-white text-[10px] font-semibold transition flex items-center gap-1" title="Copiar valor Pix Nubank">
                        <i data-lucide="copy" class="w-3 h-3"></i> Copiar
                      </button>
                    </div>
                    <p class="text-[10px] pf-text-paper-soft mt-1">Faculdade + caixinhas Nubank</p>
                  </div>
                  <div class="p-2.5 rounded-xl bg-red/10 border border-red/20">
                    <p class="pf-text-paper font-semibold">Pix Inter</p>
                    <div class="flex items-baseline gap-1">
                      <span class="text-sm font-bold tabular pf-text-paper">${PF.fmtBRL(interPix)}</span>
                      <button data-copy-pix-inter data-pix-value="${interPix.toFixed(2)}" class="p-1.5 rounded-lg pf-text-paper-soft hover:bg-red/10 hover:text-white text-[10px] font-semibold transition flex items-center gap-1" title="Copiar valor Pix Inter">
                        <i data-lucide="copy" class="w-3 h-3"></i> Copiar
                      </button>
                    </div>
                    <p class="text-[10px] pf-text-paper-soft mt-1">Caixinhas Inter</p>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div class="p-2.5 rounded-xl bg-red/10 border border-red/20">
                    <p class="pf-text-paper font-semibold">1/3 Faculdade</p>
                    <p class="text-base font-bold tabular">${PF.fmtBRL(t.facShare)}</p>
                  </div>
                  <div class="p-2.5 rounded-xl pf-bg-surface2 border pf-border-paper">
                    <p class="pf-text-paper-soft font-semibold">2/3 Restantes</p>
                    <p class="text-base font-bold tabular">${PF.fmtBRL(t.restShare)}</p>
                  </div>
                </div>
                <div class="space-y-1.5 text-xs pt-1 border-t pf-border-paper">
                  <div class="flex justify-between"><span class="pf-text-paper-soft">Nubank • Fatura</span><span class="font-semibold tabular">${PF.fmtBRL(projFatura)}</span></div>
                  <div class="flex justify-between"><span class="pf-text-paper-soft">Inter • Reinvestimento</span><span class="font-semibold tabular pf-text-paper">${PF.fmtBRL(projReinv)}</span></div>
                  <div class="flex justify-between"><span class="pf-text-paper-soft">Nubank • Reserva Pessoal</span><span class="font-semibold tabular">${PF.fmtBRL(projResPessoal)}</span></div>
                  <div class="flex justify-between"><span class="pf-text-paper-soft">Nubank • Dia a Dia</span><span class="font-semibold tabular">${PF.fmtBRL(projDia)}</span></div>
                  <div class="flex justify-between"><span class="pf-text-paper-soft">Nubank • Lazer</span><span class="font-semibold tabular">${PF.fmtBRL(projLazer)}</span></div>
                </div>
              </div>

              <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-3">
                <h3 class="font-bold text-sm">Orçamentos Salvos (${saved.length})</h3>
                ${saved.length === 0 ? `
                  <p class="text-xs pf-text-paper-soft">Salve uma proposta acima para acompanhar ou converter direto em entrada quando o cliente fechar.</p>
                ` : `
                  <div class="space-y-2 max-h-64 overflow-y-auto">
                    ${saved.slice()
                      .sort((a, b) => {
                        const pa = a.kind === 'pacote_mensal' ? 2 : a.kind === 'video' ? 1 : 0;
                        const pb = b.kind === 'pacote_mensal' ? 2 : b.kind === 'video' ? 1 : 0;
                        return pb - pa || new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
                      })
                      .map(sq => {
                        const kindLabel = sq.kind === 'pacote_mensal' ? 'Pacote mensal' : sq.kind === 'video' ? 'Vídeo' : 'Padrão';
                        const kindBg = 'bg-red/10 border border-red/20 pf-text-paper-soft';
                        return `
                      <div class="p-3 rounded-xl pf-bg-surface border pf-border-paper space-y-2">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0 flex items-center gap-2">
                            <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${kindBg}">${kindLabel}</span>
                            <p class="text-sm font-semibold truncate">${PF.esc(sq.project || 'Projeto sem nome')}</p>
                          </div>
                          <span class="text-sm font-bold tabular pf-text-paper shrink-0">${PF.fmtBRL(sq.total)}</span>
                        </div>
                        <p class="text-xs pf-text-paper-soft truncate">${PF.esc(sq.client || 'Cliente')} • ${PF.fmtDateBR(sq.createdAt)}</p>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red/10 border border-red/20 pf-text-paper-soft">${PF.esc(sq.status)}</span>
                          <div class="flex items-center gap-1.5">
                            <button data-action="open-quote-detail" data-quote-id="${sq.id}" class="text-[11px] font-semibold px-2 py-1 rounded-lg border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white transition">Detalhes</button>
                            ${sq.status !== 'Pago' ? `<button data-convert-quote="${sq.id}" class="text-[11px] font-semibold px-2 py-1 rounded-lg pf-btn-red transition">Virou entrada</button>` : ''}
                            <button data-del-quote="${sq.id}" class="p-1 pf-text-paper-soft hover:bg-red/10"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                          </div>
                        </div>
                      </div>
                    `;
                      }).join('')}
                  </div>
                `}
              </div>
            </div>
          </div>

          <details class="rounded-2xl pf-bg-surface border pf-border-paper shadow-sm overflow-hidden">
            <summary class="px-5 py-4 cursor-pointer font-bold text-sm flex items-center justify-between hover:bg-red/10 pf-text-paper-soft transition">
              <span class="flex items-center gap-2"><i data-lucide="message-square-quote" class="w-4 h-4 pf-text-paper-soft"></i> Sugestões / Argumentos de Negociação (10 frases)</span>
              <span class="text-xs pf-text-paper-soft">Clique para abrir</span>
            </summary>
            <div class="p-4 pt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 border-t pf-border-paper">
              ${NEGOTIATION_SCRIPTS.map((txt, idx) => `
                <div class="p-3 rounded-xl pf-bg-surface border pf-border-paper flex items-start justify-between gap-3">
                  <p class="text-xs pf-text-paper leading-relaxed"><strong class="pf-text-paper-soft">${idx + 1}.</strong> ${PF.esc(txt)}</p>
                  <button data-copy-script="${idx}" class="shrink-0 px-2.5 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-[11px] font-semibold transition">Copiar</button>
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

      document.getElementById('q-rental-mode')?.addEventListener('change', () => {
        const qd = PF.state.quoteDraft;
        qd.rentalMode = document.getElementById('q-rental-mode').value;
        if (qd.rentalMode !== 'discount') qd.rentalDiscountPct = 0;
        PF.saveState(); PF.render();
      });
      document.getElementById('q-rental-discount')?.addEventListener('change', () => {
        PF.state.quoteDraft.rentalDiscountPct = parseFloat(document.getElementById('q-rental-discount').value) || 0;
        PF.saveState(); PF.render();
      });
      document.getElementById('q-hide-rental-price')?.addEventListener('change', () => {
        PF.state.quoteDraft.hideRentalPrice = document.getElementById('q-hide-rental-price').checked;
        PF.saveState();
      });
      document.querySelectorAll('[data-action="new-quote"]').forEach(btn => btn.addEventListener('click', () => {
        newQuote();
        PF.toast('Orçamento iniciado do zero.');
      }));

      const bindQD = (id, key, isBool = true) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', () => {
          const disc = PF.state.quoteDraft.discount;
          disc[key] = isBool ? el.checked : (parseFloat(el.value) || 0);
          if (key === 'editScopeHalf' && disc.editScopeHalf) disc.editValueHalf = false;
          if (key === 'editValueHalf' && disc.editValueHalf) disc.editScopeHalf = false;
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
        else if (t === 'edicao') items.push({ id: PF.uid(), type: 'edicao', label: 'Edição de vídeo', qty: 2, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 2, videoHours: 1, presetId: 'intermediario' });
        else if (t === 'transporte') items.push({ id: PF.uid(), type: 'transporte', label: 'Transporte (app de carona)', qty: 1, unit: 'fixo', unitPrice: 0 });
        else if (t === 'equipamento') items.push({ id: PF.uid(), type: 'equipamento', label: 'Amaran 200D', equipPct: 10, qty: 1, unit: 'fixo', unitPrice: 0 });
        else items.push({ id: PF.uid(), type: 'extra', label: 'Item adicional', qty: 1, unit: 'unidade', unitPrice: 100 });
        PF.saveState(); PF.render();
      }));

      document.querySelectorAll('[data-toggle-videomode]').forEach(btn => btn.addEventListener('click', () => {
        const it = PF.state.quoteDraft.items.find(x => x.id === btn.dataset.toggleVideomode);
        if (!it) return;
        it.videoMode = !it.videoMode;
        if (it.videoMode) {
          it.unit = 'hora';
          it.videoCount = Math.max(1, Number(it.videoCount) || 1);
          it.videoHours = Math.max(0.25, Number(it.videoHours) || 1);
          it.qty = Number((it.videoCount * it.videoHours).toFixed(2));
        }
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
        if (f === 'label' || f === 'unit' || f === 'presetId') {
          it[f] = inp.value;
          if (f === 'presetId') {
            const found = VIDEO_PRESETS.find(p => p.id === inp.value);
            if (found) it.videoHours = found.hours;
          }
        } else {
          it[f] = parseFloat(inp.value) || 0;
          if (f === 'videoHours') it.presetId = 'custom';
        }
        if (it.type === 'edicao' && it.videoMode) {
          it.qty = Number(((Number(it.videoCount) || 0) * (Number(it.videoHours) || 0)).toFixed(2));
        }
        PF.saveState(); PF.render();
      }));

      // Deliverables bindings
      document.querySelectorAll('[data-action="add-deliverable"]').forEach(btn => btn.addEventListener('click', () => {
        PF.state.quoteDraft.deliverables.push({ id: PF.uid(), title: '', qty: 1, status: 'Pendente', note: '' });
        PF.saveState(); PF.render();
      }));
      document.querySelectorAll('[data-action="sync-deliverables"]').forEach(btn => btn.addEventListener('click', () => {
        PF.state.quoteDraft.deliverables = buildDefaultDeliverablesFromItems(PF.state.quoteDraft.items);
        PF.saveState(); PF.toast('Entregáveis sincronizados com os itens!'); PF.render();
      }));
      document.querySelectorAll('[data-del-deliverable]').forEach(btn => btn.addEventListener('click', () => {
        PF.state.quoteDraft.deliverables = PF.state.quoteDraft.deliverables.filter(x => x.id !== btn.dataset.delDeliverable);
        PF.saveState(); PF.render();
      }));
      document.querySelectorAll('[data-delfield]').forEach(inp => inp.addEventListener('change', () => {
        const del = PF.state.quoteDraft.deliverables.find(x => x.id === inp.dataset.delid);
        if (!del) return;
        const f = inp.dataset.delfield;
        del[f] = f === 'qty' ? Math.max(1, parseInt(inp.value, 10) || 1) : inp.value;
        PF.saveState();
      }));

      document.querySelectorAll('[data-copy-script]').forEach(btn => btn.addEventListener('click', () => {
        PF.copyText(NEGOTIATION_SCRIPTS[Number(btn.dataset.copyScript)] || '');
      }));

      document.querySelectorAll('[data-copy-pix-nubank]').forEach(btn => {
        btn.addEventListener('click', () => PF.copyText(btn.dataset.pixValue || ''));
      });
      document.querySelectorAll('[data-copy-pix-inter]').forEach(btn => {
        btn.addEventListener('click', () => PF.copyText(btn.dataset.pixValue || ''));
      });

      document.querySelectorAll('[data-action="open-create-pkg-modal"]').forEach(btn => btn.addEventListener('click', () => {
        openCreatePackageModal(PF.state.quoteDraft);
      }));

      document.querySelectorAll('[data-action="open-packages-modal"]').forEach(btn => btn.addEventListener('click', () => {
        const customPkgs = loadCustomPackages();
        PF.openModal(`
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Carregar Pacote</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <div class="space-y-2">
              <p class="text-xs font-bold uppercase pf-text-paper-soft">Fotografia (R$ 100/h + R$ 10/foto)</p>
              <button data-load-pkg="foto_entrada" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Entrada (1h30 + 10 fotos)</span><span class="text-sm font-bold pf-text-paper">R$ 250</span></button>
              <button data-load-pkg="foto_essencial" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Essencial (2h + 20 fotos)</span><span class="text-sm font-bold pf-text-paper">R$ 400</span></button>
              <button data-load-pkg="foto_estendido" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Estendido (2h30 + 30 fotos)</span><span class="text-sm font-bold pf-text-paper">R$ 550</span></button>
              <p class="text-xs font-bold uppercase pf-text-paper-soft pt-2">Vídeo Mensal</p>
              <button data-load-pkg="video_mensal" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Padrão (4 vídeos: 2h cap. + 5h ed.)</span><span class="text-sm font-bold pf-text-paper">R$ 700</span></button>
              <button data-load-pkg="video_reels" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Reels (1 vídeo: 1h cap. + 1h ed.)</span><span class="text-sm font-bold pf-text-paper">R$ 300</span></button>
              <button data-load-pkg="video_entrevista" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Entrevista (2h cap. + 3h ed.)</span><span class="text-sm font-bold pf-text-paper">R$ 500</span></button>
              <button data-load-pkg="video_evento" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Evento Completo (4h cap. + 6h ed.)</span><span class="text-sm font-bold pf-text-paper">R$ 1.200</span></button>
              <button data-load-pkg="video_conteudo" class="w-full text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between"><span class="text-sm font-semibold">Conteúdo Mensal (8 vídeos: 4h cap. + 8h ed.)</span><span class="text-sm font-bold pf-text-paper">R$ 1.400</span></button>
              ${customPkgs.length ? `
                <p class="text-xs font-bold uppercase pf-text-paper-soft pt-2">Meus Pacotes Salvos</p>
                ${customPkgs.map(cp => `
                  <div class="flex items-center gap-2">
                    <button data-load-custom-pkg="${cp.id}" class="flex-1 text-left p-3 rounded-xl border pf-border-paper hover:border-red/30 transition flex justify-between">
                      <span class="text-sm font-semibold">${PF.esc(cp.name)}</span>
                      <span class="text-xs pf-text-paper-soft">${PF.esc(cp.category)}</span>
                    </button>
                    <button data-del-custom-pkg="${cp.id}" class="p-2.5 rounded-xl border pf-border-paper pf-text-paper-soft hover:bg-red/10" title="Excluir pacote"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                  </div>
                `).join('')}
              ` : ''}
            </div>
          </div>
        `);

        document.querySelectorAll('[data-load-pkg]').forEach(pbtn => pbtn.addEventListener('click', () => {
          const k = pbtn.dataset.loadPkg;
          if (k === 'foto_entrada') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 1.5, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 10, unit: 'unidade', unitPrice: 10, videoMode: false }
          ];
          else if (k === 'foto_essencial') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 2, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 20, unit: 'unidade', unitPrice: 10, videoMode: false }
          ];
          else if (k === 'foto_estendido') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação fotográfica', qty: 2.5, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Fotos editadas', qty: 30, unit: 'unidade', unitPrice: 10, videoMode: false }
          ];
          else if (k === 'video_mensal') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (1 visita / 4 vídeos)', qty: 2, unit: 'hora', unitPrice: 100 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (4 vídeos)', qty: 5, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 4, videoHours: 1.25, presetId: 'custom' }
          ];
          else if (k === 'video_reels') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (Reels)', qty: 1, unit: 'hora', unitPrice: 200 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (Reels)', qty: 1, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 1, videoHours: 1, presetId: 'custom' }
          ];
          else if (k === 'video_entrevista') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (Entrevista)', qty: 2, unit: 'hora', unitPrice: 200 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (Entrevista)', qty: 3, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 2, videoHours: 1.5, presetId: 'custom' }
          ];
          else if (k === 'video_evento') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (Evento)', qty: 4, unit: 'hora', unitPrice: 200 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (Evento)', qty: 6, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 4, videoHours: 1.5, presetId: 'custom' }
          ];
          else if (k === 'video_conteudo') PF.state.quoteDraft.items = [
            { id: PF.uid(), type: 'captacao', label: 'Captação (Conteúdo Mensal)', qty: 4, unit: 'hora', unitPrice: 200 },
            { id: PF.uid(), type: 'edicao', label: 'Edição (Conteúdo Mensal)', qty: 8, unit: 'hora', unitPrice: 100, videoMode: true, videoCount: 8, videoHours: 1, presetId: 'custom' }
          ];
          PF.state.quoteDraft.deliverables = buildDefaultDeliverablesFromItems(PF.state.quoteDraft.items);
          PF.saveState(); PF.closeModal(); PF.toast('Pacote carregado!'); PF.render();
        }));

        document.querySelectorAll('[data-load-custom-pkg]').forEach(pbtn => pbtn.addEventListener('click', () => {
          const found = loadCustomPackages().find(x => x.id === pbtn.dataset.loadCustomPkg);
          if (!found) return;
          PF.state.quoteDraft.items = (found.items || []).map(it => ({ ...it, id: PF.uid() }));
          PF.state.quoteDraft.deliverables = buildDefaultDeliverablesFromItems(PF.state.quoteDraft.items);
          PF.saveState(); PF.closeModal(); PF.toast(`Pacote "${found.name}" carregado!`); PF.render();
        }));

        document.querySelectorAll('[data-del-custom-pkg]').forEach(pbtn => pbtn.addEventListener('click', () => {
          const next = loadCustomPackages().filter(x => x.id !== pbtn.dataset.delCustomPkg);
          saveCustomPackages(next);
          PF.closeModal(); PF.toast('Pacote removido.'); PF.render();
        }));
      }));

      // Modal dedicado: editar, excluir ou converter um orçamento existente
      function openQuoteDetailModal(sq) {
        if (!sq) return;
        const kindLabel = sq.kind === 'pacote_mensal' ? 'Pacote mensal de vídeo' : sq.kind === 'video' ? 'Vídeo' : 'Orçamento padrão';
        PF.openModal(`
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Detalhes do Orçamento</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red/10 border border-red/20 pf-text-paper-soft">${kindLabel}</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Cliente</label>
                <input id="qd-detail-client" value="${PF.esc(sq.client || '')}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Projeto</label>
                <input id="qd-detail-project" value="${PF.esc(sq.project || '')}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Valor (R$)</label>
                <input id="qd-detail-total" type="number" step="0.01" min="0" value="${Number(sq.total || 0).toFixed(2)}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm tabular text-right" />
              </div>
              <div>
                <label class="block text-xs font-medium pf-text-paper-soft mb-1">Status</label>
                <select id="qd-detail-status" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm">
                  <option value="Enviado" ${sq.status === 'Enviado' ? 'selected' : ''}>Enviado</option>
                  <option value="Pago" ${sq.status === 'Pago' ? 'selected' : ''}>Pago</option>
                  <option value="Cancelado" ${sq.status === 'Cancelado' ? 'selected' : ''}>Cancelado</option>
                </select>
              </div>
            </div>
            <p class="text-xs pf-text-paper-soft">Salvo em ${PF.fmtDateBR(sq.createdAt)}</p>
            <div class="flex justify-end gap-2">
              <button type="button" data-action="delete-quote-detail" data-quote-id="${sq.id}" class="px-4 py-2 rounded-lg border pf-border-paper pf-text-paper-soft hover:bg-red/10 text-xs font-semibold">Excluir</button>
              <button type="button" data-action="save-quote-detail" data-quote-id="${sq.id}" class="px-5 py-2 rounded-lg pf-btn-red text-xs font-semibold">Salvar alterações</button>
            </div>
            <div class="border-t pf-border-paper pt-3 flex items-center justify-between gap-2">
              <span class="text-xs pf-text-paper-soft">Converter em projeto?</span>
              <button type="button" data-action="convert-quote-detail" data-quote-id="${sq.id}" class="px-4 py-2 rounded-lg pf-btn-red text-xs font-semibold transition">Criar projeto</button>
            </div>
          </div>
        `);

        document.getElementById('save-quote-detail')?.addEventListener('click', () => {
          const id = document.getElementById('save-quote-detail').dataset.quoteId;
          const sq2 = PF.state.savedQuotes.find(x => x.id === id);
          if (!sq2) return;
          sq2.client = document.getElementById('qd-detail-client').value || '';
          sq2.project = document.getElementById('qd-detail-project').value || '';
          sq2.total = Math.max(0, parseFloat(document.getElementById('qd-detail-total').value) || 0);
          sq2.status = document.getElementById('qd-detail-status').value || 'Enviado';
          sq2.updatedAt = new Date().toISOString();
          PF.saveState(); PF.closeModal(); PF.toast('Orçamento atualizado!'); PF.render();
        });

        document.getElementById('delete-quote-detail')?.addEventListener('click', () => {
          const id = document.getElementById('delete-quote-detail').dataset.quoteId;
          if (!confirm('Excluir este orçamento?')) return;
          PF.data.softDeleteItem(PF.state, 'savedQuotes', id);
          PF.saveState(); PF.closeModal(); PF.toast('Orçamento excluído.'); PF.render();
        });

        document.querySelectorAll('[data-action="convert-quote-detail"]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.quoteId;
            const sq2 = PF.state.savedQuotes.find(x => x.id === id);
            if (!sq2) return;
            sq2.status = 'Pago';
            PF.saveState();
            PF.closeModal();
            PF.setTab('projects'); // abre a aba Projetos (criada na Etapa 2)
            PF.toast('Marcado como pago — abra a aba Projetos para criar o projeto.');
          });
        });
      }

      document.querySelectorAll('[data-action="open-ai-import-modal"]').forEach(btn => btn.addEventListener('click', () => {
        PF.openModal(`
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold">Importar Orçamento da IA (JSON)</h3>
              <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-red/10 pf-text-paper-soft transition"><i data-lucide="x" class="w-5 h-5"></i></button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" id="btn-copy-secretary-prompt" class="px-3 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1.5">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copiar Prompt Secretária
              </button>
              <button type="button" id="btn-copy-schema-json" class="px-3 py-1.5 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft hover:bg-red/10 hover:text-white text-xs font-semibold transition flex items-center gap-1.5">
                <i data-lucide="braces" class="w-3.5 h-3.5"></i> Copiar Schema JSON
              </button>
            </div>
            <textarea id="ai-json-input" rows="8" placeholder='{"client":"João","project":"Ensaio","projectStart":"2026-12-30","items":[{"type":"captacao","label":"Captação","qty":2,"unit":"hora","unitPrice":200}]}' class="w-full p-3 rounded-xl pf-bg-surface border pf-border-paper text-xs font-mono"></textarea>
            <p id="ai-json-feedback" class="text-xs pf-text-paper-soft"></p>
            <div class="flex justify-end gap-2">
              <button type="button" data-close-modal class="px-4 py-2 rounded-xl border pf-border-paper text-sm pf-text-paper-soft">Cancelar</button>
              <button id="btn-apply-ai-json" class="px-5 py-2 rounded-xl pf-btn-red text-sm font-semibold">Preencher</button>
            </div>
          </div>
        `);

        document.getElementById('btn-copy-secretary-prompt').addEventListener('click', () => PF.copyText(SECRETARY_PROMPT));
        document.getElementById('btn-copy-schema-json').addEventListener('click', () => PF.copyText(SCHEMA_JSON));

        document.getElementById('btn-apply-ai-json').addEventListener('click', () => {
          const raw = (document.getElementById('ai-json-input').value || '').trim();
          const fb = document.getElementById('ai-json-feedback');
          if (!raw) {
            if (fb) fb.textContent = 'Cole um JSON válido antes de importar.';
            PF.toast('Cole um JSON antes de importar.', 'error');
            return;
          }
          try {
            const clean = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
            const data = JSON.parse(clean);
            if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
              throw new Error('O JSON precisa conter o array "items".');
            }

            const q = ensureQuoteShape();
            const validUnits = new Set(QUOTE_UNITS.map(u => u.v));
            if (data.client !== undefined) q.client = String(data.client || '');
            if (data.project !== undefined) q.project = String(data.project || '');
            q.quoteDate = isIsoDate(data.quoteDate) ? data.quoteDate : PF.todayISO();
            q.projectStart = isIsoDate(data.projectStart) ? data.projectStart : '';
            q.projectEnd = isIsoDate(data.projectEnd) ? data.projectEnd : '';
            if (data.notes !== undefined) q.notes = String(data.notes || '');

            q.items = data.items.map(it => {
              const type = ['captacao', 'edicao', 'transporte', 'equipamento', 'extra'].includes(it.type) ? it.type : 'extra';
              const unit = validUnits.has(it.unit) ? it.unit : (type === 'transporte' ? 'fixo' : 'hora');
              const videoCount = Math.max(1, Number(it.videoCount) || Number(it.qty) || 1);
              const videoHours = Math.max(0.25, Number(it.videoHours) || 1);
              const videoMode = type === 'edicao' && unit === 'hora' && (it.videoMode !== false);
              return {
                id: PF.uid(),
                type,
                label: String(it.label || 'Item'),
                qty: videoMode ? Number((videoCount * videoHours).toFixed(2)) : Math.max(0, Number(it.qty) || 0),
                unit,
                unitPrice: Math.max(0, Number(it.unitPrice) || 0),
                videoMode,
                videoCount,
                videoHours,
                presetId: it.presetId || 'intermediario',
                equipPct: Math.max(0, Number(it.equipPct) || 10)
              };
            });

            if (data.discount && typeof data.discount === 'object') {
              const editScopeHalf = Boolean(data.discount.editScopeHalf);
              const editValueHalf = editScopeHalf ? false : Boolean(data.discount.editValueHalf);
              q.discount = {
                editValueHalf,
                editScopeHalf,
                captureHalf: Boolean(data.discount.captureHalf),
                transportFree: Boolean(data.discount.transportFree),
                totalPct: Math.max(0, Math.min(100, Number(data.discount.totalPct) || 0)),
                customFixed: Math.max(0, Number(data.discount.customFixed) || 0)
              };
            }

            if (Array.isArray(data.deliverables) && data.deliverables.length) {
              q.deliverables = data.deliverables.map(del => ({
                id: PF.uid(),
                title: String(del.title || 'Entregável'),
                qty: Math.max(1, parseInt(del.qty, 10) || 1),
                status: DELIVERABLE_STATUSES.includes(del.status) ? del.status : 'Pendente',
                note: String(del.note || '')
              }));
            } else {
              q.deliverables = buildDefaultDeliverablesFromItems(q.items);
            }

            PF.saveState(); PF.closeModal(); PF.toast('Orçamento importado da IA!'); PF.render();
          } catch (err) {
            const msg = err && err.message ? err.message : 'JSON inválido. Verifique as aspas e chaves.';
            if (fb) fb.textContent = msg;
            PF.toast(msg, 'error');
          }
        });
      }));

      document.querySelectorAll('[data-action="copy-quote"]').forEach(btn => btn.addEventListener('click', () => {
        const q = ensureQuoteShape();
        const t = calcQuoteTotals(q);
        const map = new Map(t.itemMetrics.map(m => [m.id, m]));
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
          ...q.items.filter(it => !(q.rentalMode === 'hide' && it.type === 'equipamento')).map(it => {
            const m = map.get(it.id) || { effectiveQty: it.qty, effectiveLine: it.qty * it.unitPrice };
            if (it.hideUnitPrice) {
              if (it.type === 'edicao' && it.videoMode) {
                return `• ${it.label} (${m.effectiveQty}h)`;
              }
              return `• ${it.label} (${m.effectiveQty} ${it.unit})`;
            }
            if (it.type === 'equipamento') {
              const v = t.servicesSub * ((Number(it.equipPct) || 0) / 100);
              return `• ${it.label} (${it.equipPct}% sobre serviços) = ${PF.fmtBRL(v)}`;
            }
            if (it.type === 'edicao' && it.videoMode) {
              return `• ${it.label} (${it.videoCount} vídeo(s) × ${fmtHours(it.videoHours)} = ${fmtHours(m.effectiveQty)} × ${PF.fmtBRL(it.unitPrice)}/h) = ${PF.fmtBRL(m.effectiveLine)}`;
            }
            return `• ${it.label} (${m.effectiveQty} ${it.unit} × ${PF.fmtBRL(it.unitPrice)}) = ${PF.fmtBRL(m.effectiveLine)}`;
          }),
          ``,
          t.editValueDisc > 0 ? `Benefício parceria (-50% edição): -${PF.fmtBRL(t.editValueDisc)}` : '',
          `Subtotal: ${PF.fmtBRL(t.grossSubtotal)}`,
          t.totalDiscount > 0 ? `Desconto total: -${PF.fmtBRL(t.totalDiscount)}` : '',
          `*Investimento total: ${PF.fmtBRL(t.total)}*`,
          `Sinal 50%: ${PF.fmtBRL(t.signal50)}`,
          `Saldo 50%: ${PF.fmtBRL(t.balance50)}`,
          ``,
          `Entrega em até 7 dias úteis após aprovação. Sinal de 50% para início.`,
          q.notes ? `${q.notes}` : ''
        ].filter(Boolean);
        PF.copyText(lines.join('\n'));
      }));

      document.querySelectorAll('[data-action="save-quote"]').forEach(btn => btn.addEventListener('click', () => {
        const q = ensureQuoteShape();
        const t = calcQuoteTotals(q);
        if (t.total <= 0) { PF.toast('Adicione pelo menos um item com valor.', 'error'); return; }
        const jaExiste = PF.state.savedQuotes.some(sq =>
          sq.client === q.client && sq.project === q.project && sq.total === t.total && sq.createdAt === PF.todayISO()
        );
        if (jaExiste) { PF.toast('Orçamento duplicado ignorado.'); PF.render(); return; }
        PF.data.createItem(PF.state, 'savedQuotes', { id: PF.uid(), client: q.client, project: q.project, total: t.total, createdAt: PF.todayISO(), status: 'Enviado', kind: detectPackageKind(q), updatedAt: new Date().toISOString(), deletedAt: null });
        PF.saveState(); PF.toast('Orçamento salvo!'); PF.render();
      }));

      document.querySelectorAll('[data-del-quote]').forEach(btn => btn.addEventListener('click', () => {
        const id = btn.dataset.delQuote;
        PF.data.softDeleteItem(PF.state, 'savedQuotes', id);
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

      document.querySelectorAll('[data-action="open-quote-detail"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const sq = PF.state.savedQuotes.find(x => x.id === btn.dataset.quoteId);
          if (sq) openQuoteDetailModal(sq);
        });
      });

      // Se a aba Projetos solicitou abertura de orçamento, abre o modal de detalhes
      const openQuoteId = PF.state._openQuoteId;
      if (openQuoteId) {
        PF.state._openQuoteId = null;
        PF.saveState();
        const sq = PF.state.savedQuotes.find(x => x.id === openQuoteId);
        if (sq) openQuoteDetailModal(sq);
      }
    }
  });
})();