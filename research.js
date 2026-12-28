(() => {
  const STORAGE_KEY = 'pimentafin_research_v1';
  const LEGACY_KEY = 'pimentafin-pesquisa-v1';

  const AREAS = [
    { id: 'profissional', label: 'Profissional', bank: 'Inter', color: 'orange', icon: 'briefcase' },
    { id: 'pessoal', label: 'Pessoal', bank: 'Nubank', color: 'emerald', icon: 'user' },
  ];

  const CATEGORIES = [
    { id: 'equipamento', label: 'Equipamento', color: 'blue' },
    { id: 'transporte', label: 'Transporte', color: 'orange' },
    { id: 'alimentacao', label: 'Alimentação', color: 'green' },
    { id: 'outros', label: 'Outros', color: 'slate' },
  ];

  const STORES = ['Mercado Livre', 'Shopee', 'Shein', 'AliExpress', 'Outros'];
  const LOCAL_SEED_STORES = ['Frajola', 'Cretella', 'Outros'];

  function detectStoreByLink(link) {
    if (!link) return 'Outros';
    const l = String(link).toLowerCase();
    if (/mercadolivre/i.test(l)) return 'Mercado Livre';
    if (/shopee/i.test(l)) return 'Shopee';
    if (/shein/i.test(l)) return 'Shein';
    if (/aliexpress/i.test(l)) return 'AliExpress';
    return 'Outros';
  }

  function defaultState() {
    return {
      activeArea: 'profissional',
      items: [],
      localPrices: [],
      usedStoreNames: [],
      forecast: 0,
    };
  }

  let researchState = loadResearchState();

  function loadResearchState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.items)) {
          return {
            activeArea: p.activeArea || 'profissional',
            items: Array.isArray(p.items) ? p.items : [],
            localPrices: Array.isArray(p.localPrices) ? p.localPrices : [],
            usedStoreNames: Array.isArray(p.usedStoreNames) ? p.usedStoreNames : [],
            forecast: Number(p.forecast) || 0,
          };
        }
      }
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const p = JSON.parse(legacy);
        if (p && Array.isArray(p.items)) {
          const fixed = {
            activeArea: p.activeArea || 'profissional',
            items: p.items,
            localPrices: Array.isArray(p.localPrices) ? p.localPrices : [],
            usedStoreNames: Array.isArray(p.usedStoreNames) ? p.usedStoreNames : [],
            forecast: Number(p.forecast) || 0,
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(fixed));
          localStorage.removeItem(LEGACY_KEY);
          return fixed;
        }
      }
    } catch (e) {}
    return defaultState();
  }

  function saveResearchState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(researchState)); } catch (e) {}
  }

  function uid() {
    return 'res_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fmtBRL(n) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0);
  }

  function areaOf(id) { return AREAS.find(a => a.id === id) || AREAS[0]; }
  function catOf(id) { return CATEGORIES.find(c => c.id === id) || CATEGORIES[3]; }

  function itemsOfArea(areaId) {
    return (researchState.items || []).filter(i => i.area === areaId);
  }

  function localPricesOfArea(areaId) {
    return (researchState.localPrices || []).filter(lp => lp.area === areaId);
  }

  function groupByStore(items) {
    const map = new Map();
    items.forEach(it => { const key = it.store || 'Outros'; if (!map.has(key)) map.set(key, []); map.get(key).push(it); });
    return map;
  }

  function storeSubtotal(storeItems) {
    return storeItems.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
  }

  function grandTotal(items) {
    return items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
  }

  function cheapestByCategory(items) {
    const map = new Map();
    items.forEach(it => {
      const c = it.category || 'outros';
      if (!map.has(c) || (Number(it.price) || 0) < (Number(map.get(c).price) || 0)) map.set(c, it);
    });
    return map;
  }

  function weeklySimulation(items) { return Number((grandTotal(items) * 4.33).toFixed(2)); }

  function freqMultiplier(freq) { return freq === 'dia' ? 30 : freq === 'semana' ? 4.33 : 1; }
  function localItemMonthly(lp) { return Number(((Number(lp.price) || 0) * (Number(lp.qty) || 1) * freqMultiplier(lp.freq)).toFixed(2)); }
  function localMonthlyTotal(areaId) { return localPricesOfArea(areaId).reduce((s, lp) => s + localItemMonthly(lp), 0); }

  function cheapestLocalByItem(lps) {
    const map = new Map();
    lps.forEach(lp => {
      if (!map.has(lp.item) || localItemMonthly(lp) < localItemMonthly(map.get(lp.item))) map.set(lp.item, lp);
    });
    return map;
  }

  PF.reloadResearch = () => { researchState = loadResearchState(); };

  PF.register('research', {
    render() {
      const area = areaOf(researchState.activeArea);
      const items = itemsOfArea(researchState.activeArea);
      const byStore = groupByStore(items);
      const cheapest = cheapestByCategory(items);
      const weekly = weeklySimulation(items);

      const lps = localPricesOfArea(researchState.activeArea);
      const localTotal = localMonthlyTotal(researchState.activeArea);
      const cheapestLocal = cheapestLocalByItem(lps);

      return `
        <div class="space-y-4 fade-in">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold">Pesquisa & Preços</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">Compare ofertas locais e planeje compras por area bancaria.</p>
            </div>
            <div class="flex gap-2 flex-wrap">
              ${AREAS.map(a => `
                <button data-area="${a.id}" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ${researchState.activeArea === a.id
                  ? `bg-${a.color}-500 text-white`
                  : `bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-${a.color}-500 hover:text-white`}">
                  <i data-lucide="${a.icon}" class="w-3.5 h-3.5 inline shrink-0 ${researchState.activeArea === a.id ? 'text-white' : ''}"></i>
                  ${a.label}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span class="w-2 h-2 rounded-full ${area.color === 'orange' ? 'bg-orange-500' : 'bg-emerald-500'}"></span>
            ${area.label} — Banco <strong>${area.bank}</strong>
          </div>

          <!-- Carrinho de pesquisa -->
          <div class="p-4 rounded-2xl squircle-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 class="font-semibold text-sm">Adicionar oferta</h3>
            <form id="form-research-item" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Item / produto</label>
                  <input name="item" required placeholder="Ex: Amaran 200D" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Categoria</label>
                  <select name="category" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm">
                    ${CATEGORIES.map(c => `<option value="${c.id}">${c.label}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Loja (detecta pelo link)</label>
                  <select name="store" id="res-store" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm">
                    ${STORES.map(s => `<option value="${s}">${s}</option>`).join('')}
                  </select>
                </div>
                <div id="res-store-custom-wrap" class="hidden">
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Nome da loja (Outros)</label>
                  <input name="storeCustom" id="res-store-custom" list="res-store-suggestions" placeholder="Ex.: Lucas" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                  <datalist id="res-store-suggestions">
                    ${researchState.usedStoreNames.map(s => `<option value="${PF.esc(s)}">`).join('')}
                  </datalist>
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Link (opcional)</label>
                  <input name="link" id="res-link" placeholder="https://..." class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Preço unitário (R$)</label>
                  <input name="price" type="number" step="0.01" min="0" required placeholder="0,00" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs sm:text-sm tabular" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Quantidade</label>
                  <input name="qty" type="number" step="1" min="1" value="1" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs sm:text-sm tabular" />
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Parcelas (sem juros)</label>
                  <select name="installments" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm">
                    ${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<option value="${n}">${n}x${n > 1 ? ' sem juros' : ''}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] font-medium text-slate-500 mb-1">Grupo do carrinho</label>
                  <input name="group" placeholder="Ex: Equipamento vídeo" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
                </div>
              </div>
              <div class="flex justify-end">
                <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition">Adicionar à pesquisa</button>
              </div>
            </form>
          </div>

          <!-- Carrinho por loja -->
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-semibold text-sm">Carrinho por loja</h3>
              <span class="text-[10px] font-bold text-slate-400">${items.length} oferta(s)</span>
            </div>
            ${items.length === 0
              ? `<div class="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700/50 text-center">
                   <p class="text-xs text-slate-500 dark:text-slate-400">Nenhuma oferta cadastrada nesta area.</p>
                 </div>`
              : `
                <div class="space-y-2">
                  ${Array.from(byStore.entries()).map(([store, storeItems]) => {
                    const sub = storeSubtotal(storeItems);
                    return `
                      <div class="p-3 rounded-xl squircle-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <span class="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">${store}</span>
                            <span class="text-[10px] text-slate-500 dark:text-slate-400">${storeItems.length} item(s)</span>
                          </div>
                          <span class="font-bold tabular text-right">${fmtBRL(sub)}</span>
                        </div>
                        <div class="space-y-1.5">
                          ${storeItems.map(it => {
                            const lineTotal = (Number(it.price) || 0) * (Number(it.qty) || 1);
                            const parcela = Number((lineTotal / Number(it.installments || 1)).toFixed(2));
                            return `
                              <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                                <div class="flex-1 min-w-0">
                                  <div class="flex items-center gap-1">
                                    <span class="text-xs font-semibold truncate">${PF.esc(it.item)}</span>
                                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-${catOf(it.category).color}-100 text-${catOf(it.category).color}-600 dark:text-${catOf(it.category).color}-400">${catOf(it.category).label}</span>
                                  </div>
                                  <div class="text-[10px] text-slate-500 dark:text-slate-400">
                                    ${it.store ? `Loja: ${PF.esc(it.store)}` : ''}${it.link ? ' • Link cadastrado' : ''} • ${it.qty}x ${fmtBRL(it.price)} ${it.installments > 1 ? `• ${it.installments}x de ${fmtBRL(parcela)}` : ''}
                                  </div>
                                  ${it.group ? `<div class="text-[10px] text-slate-400 mt-0.5">Grupo: ${PF.esc(it.group)}</div>` : ''}
                                </div>
                                <div class="flex items-center gap-1">
                                  <span class="text-xs font-bold tabular text-right">${fmtBRL(lineTotal)}</span>
                                  <button data-res-dup="${it.id}" class="p-1.5 rounded hover:bg-amber-500/10 text-amber-500 hover:text-amber-700 dark:hover:text-amber-400 transition" title="Duplicar oferta"><i data-lucide="copy" class="w-3 h-3"></i></button>
                                  <button data-res-del="${it.id}" class="p-1.5 rounded hover:bg-rose-500/10 text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 transition" title="Remover"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                                </div>
                              </div>
                            `;
                          }).join('')}
                        </div>
                        <div class="flex justify-end pt-1">
                          <button data-res-clear-store="${store}" class="text-[10px] font-semibold text-slate-500 hover:text-rose-500 underline underline-offset-4">Limpar loja</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <div class="mt-2 p-3 rounded-xl squircle-md bg-emerald-500/10 border border-emerald-500/20">
                  <div class="flex items-baseline justify-between gap-2">
                    <span class="text-xs font-bold text-emerald-700 dark:text-emerald-400">Subtotal total (area)</span>
                    <span class="text-sm font-bold tabular text-emerald-600 dark:text-emerald-400">${fmtBRL(grandTotal(items))}</span>
                  </div>
                  <div class="text-[10px] text-emerald-500 dark:text-emerald-400 mt-1">
                    Simulacao mensal (× 4,33 semanas): <strong class="font-bold">${fmtBRL(weekly)}</strong>
                  </div>
                </div>
              `}
          </div>

          <!-- Preços locais (seção separada) -->
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-semibold text-sm">Preços locais</h3>
              <span class="text-[10px] font-bold text-slate-400">${lps.length} item(ns)</span>
            </div>

            <!-- Cadastro -->
            <div class="p-3 rounded-xl squircle-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <form id="form-local-price" class="space-y-2">
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <label class="text-[10px] font-medium text-slate-500 mb-1">Local</label>
                    <input name="lpLocal" placeholder="Ex.: Faculdade" class="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular" />
                  </div>
                  <div>
                    <label class="text-[10px] font-medium text-slate-500 mb-1">Estabelecimento</label>
                    <select name="lpStore" class="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular">
                      ${LOCAL_SEED_STORES.map(s => `<option value="${s}">${s}</option>`).join('')}
                    </select>
                  </div>
                  <div id="lpStoreCustomWrap" class="hidden">
                    <label class="text-[10px] font-medium text-slate-500 mb-1">Nome do estabelecimento</label>
                    <input name="lpStoreCustom" placeholder="Ex.: Padaria" class="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular" />
                  </div>
                  <div>
                    <label class="text-[10px] font-medium text-slate-500 mb-1">Item</label>
                    <input name="lpItem" placeholder="Ex.: Salgado" class="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular" />
                  </div>
                  <div>
                    <label class="text-[10px] font-medium text-slate-500 mb-1">Preço (R$)</label>
                    <input name="lpPrice" type="number" step="0.01" min="0" placeholder="0,00" class="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs tabular" />
                  </div>
                </div>
                <div class="flex justify-end">
                  <button type="submit" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold">Adicionar item</button>
                </div>
              </form>
            </div>

            <!-- Tabela visível -->
            <div class="p-3 rounded-xl squircle-md bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-bold uppercase text-slate-500">Itens cadastrados</span>
                <button id="btn-seed-local" class="text-[10px] font-semibold text-slate-500 hover:text-rose-500 underline underline-offset-4" ${lps.length ? 'disabled' : ''}>
                  Carregar semente inicial
                </button>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200 dark:border-slate-700/60">
                      <th class="pb-1.5 text-[10px] font-semibold text-slate-400">Local</th>
                      <th class="pb-1.5 text-[10px] font-semibold text-slate-400">Estabelecimento</th>
                      <th class="pb-1.5 text-[10px] font-semibold text-slate-400">Item</th>
                      <th class="pb-1.5 text-[10px] font-semibold text-slate-400 text-right">Preço</th>
                      <th class="pb-1.5 text-[10px] font-semibold text-slate-400 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lps.length ? lps.map(lp => {
                      const isCheapest = cheapestLocal.has(lp.item) && cheapestLocal.get(lp.item).id === lp.id;
                      return `
                        <tr class="border-b border-slate-100 dark:border-slate-700/40 ${isCheapest ? 'bg-emerald-500/10' : ''}">
                          <td class="py-1.5 text-[10px] truncate max-w-[80px]">${PF.esc(lp.local || '')}</td>
                          <td class="py-1.5 text-[10px] truncate max-w-[100px]">${PF.esc(lp.store)}</td>
                          <td class="py-1.5 text-[10px] truncate max-w-[100px] ${isCheapest ? 'font-bold' : ''}">${PF.esc(lp.item)}</td>
                          <td class="py-1.5 text-[10px] tabular text-right">${fmtBRL(Number(lp.price))}</td>
                          <td class="py-1.5 text-[10px] text-right">
                            <button data-lp-edit="${lp.id}" class="mr-1 p-1 rounded hover:bg-amber-500/10 text-amber-500" title="Editar"><i data-lucide="pencil" class="w-3 h-3"></i></button>
                            <button data-lp-del="${lp.id}" class="p-1 rounded hover:bg-rose-500/10 text-rose-500" title="Excluir"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                          </td>
                        </tr>
                      `;
                    }).join('') : `
                      <tr>
                        <td colspan="5" class="py-3 text-center text-[10px] text-slate-400">Nenhum item cadastrado. Carregue a semente inicial ou adicione acima.</td>
                      </tr>
                    `}
                  </tbody>
                </table>
              </div>
              ${lps.length ? `<div class="flex justify-end gap-1 mt-1">
                <button data-action="local-zero" class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white text-[10px] font-semibold transition">Zerar simulação</button>
                <button data-action="local-add-forecast" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-semibold transition">Adicionar à tabela geral</button>
                <button data-action="local-launch" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-semibold transition">Peguei hoje / Lançar futuro</button>
              </div>` : ''}
            </div>

            <!-- Simulador separado -->
            <div class="p-3 rounded-xl squircle-md bg-emerald-500/10 border border-emerald-500/20 space-y-2">
              <h4 class="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Simulador de custo mensal</h4>
              <form id="form-local-sim" class="space-y-2">
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <label class="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 mb-1">Item</label>
                    <select name="simLpId" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular">
                      ${lps.map(lp => `<option value="${lp.id}">${PF.esc(lp.item)} — ${PF.esc(lp.store)} (${fmtBRL(Number(lp.price))})</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 mb-1">Qtd</label>
                    <input name="simQty" type="number" step="1" min="1" value="1" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right text-xs tabular" />
                  </div>
                  <div>
                    <label class="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 mb-1">Frequência</label>
                    <select name="simFreq" class="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular">
                      <option value="dia">por dia</option>
                      <option value="semana">por semana</option>
                      <option value="mes">por mês</option>
                    </select>
                  </div>
                  <div class="flex items-end">
                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold">Calcular</button>
                  </div>
                </div>
              </form>
              <div id="sim-result" class="mt-1.5 p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <p class="text-[10px] text-slate-500 dark:text-slate-400">Selecione um item e clique em Calcular para ver o custo mensal.</p>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-xs font-bold text-slate-600 dark:text-slate-300">Custo mensal total (preços locais)</span>
              <span class="text-sm font-bold tabular text-emerald-600 dark:text-emerald-400">${fmtBRL(localTotal)}</span>
            </div>
          </div>

          <!-- Acoes de lancamento (carrinho) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button data-action="research-launch-future" class="py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition flex items-center justify-center gap-2">
              <i data-lucide="clock" class="w-4 h-4"></i> Lançar nos gastos futuros
            </button>
            <button data-action="research-bought-today" class="py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm transition flex items-center justify-center gap-2">
              <i data-lucide="shopping-bag" class="w-4 h-4"></i> Peguei hoje
            </button>
          </div>
        </div>
      `;
    },

    bind() {
      const storeSel = document.getElementById('res-store');
      const storeCustomWrap = document.getElementById('res-store-custom-wrap');
      const storeCustom = document.getElementById('res-store-custom');
      const linkInp = document.getElementById('res-link');

      if (storeSel && storeCustomWrap) {
        storeSel.addEventListener('change', () => {
          const show = storeSel.value === 'Outros';
          storeCustomWrap.classList.toggle('hidden', !show);
          if (!show) storeCustom.value = '';
        });
      }

      if (linkInp && storeSel) {
        linkInp.addEventListener('change', () => {
          const detected = detectStoreByLink(linkInp.value);
          if (detected && detected !== 'Outros') {
            storeSel.value = detected;
            storeCustomWrap.classList.add('hidden');
            storeCustom.value = '';
          } else if (detected === 'Outros') {
            storeSel.value = 'Outros';
            storeCustomWrap.classList.remove('hidden');
          }
        });
      }

      const lpStoreSel = document.getElementById('lpStore');
      const lpStoreCustomWrap = document.getElementById('lpStoreCustomWrap');
      const lpStoreCustom = document.getElementById('lpStoreCustom');
      if (lpStoreSel && lpStoreCustomWrap) {
        lpStoreSel.addEventListener('change', () => {
          lpStoreCustomWrap.classList.toggle('hidden', lpStoreSel.value !== 'Outros');
          if (lpStoreSel.value !== 'Outros') lpStoreCustom.value = '';
        });
      }

      const form = document.getElementById('form-research-item');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const item = String(fd.get('item') || '').trim();
          if (!item) return;
          const price = Math.max(0, parseFloat(fd.get('price')) || 0);
          const qty = Math.max(1, parseInt(fd.get('qty'), 10) || 1);
          const installments = Math.max(1, Math.min(10, parseInt(fd.get('installments'), 10) || 1));
          let store = String(fd.get('store') || '').trim() || 'Outros';
          if (store === 'Outros') {
            const custom = String(fd.get('storeCustom') || '').trim();
            if (custom) { store = custom; if (!researchState.usedStoreNames.includes(store)) researchState.usedStoreNames.push(store); }
          }
          const group = String(fd.get('group') || '').trim() || null;

          researchState.items.push({
            id: uid(), area: researchState.activeArea, category: fd.get('category') || 'outros', item, store,
            link: String(fd.get('link') || '').trim() || null, price, qty, installments, group, createdAt: todayISO(),
          });
          saveResearchState();
          form.reset();
          if (storeCustomWrap) storeCustomWrap.classList.add('hidden');
          if (storeCustom) storeCustom.value = '';
          if (storeSel) storeSel.value = STORES[0];
          PF.render();
          PF.toast('Oferta adicionada à pesquisa!');
        });
      }

      document.querySelectorAll('[data-area]').forEach(btn => {
        btn.addEventListener('click', () => {
          researchState.activeArea = btn.dataset.area;
          saveResearchState();
          PF.render();
        });
      });

      document.querySelectorAll('[data-res-dup]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = researchState.items.find(x => x.id === btn.dataset.resDup);
          if (!it) return;
          researchState.items.push({ ...it, id: uid(), createdAt: todayISO() });
          saveResearchState();
          PF.render();
          PF.toast('Oferta duplicada!');
        });
      });

      document.querySelectorAll('[data-res-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          researchState.items = researchState.items.filter(x => x.id !== btn.dataset.resDel);
          saveResearchState();
          PF.render();
          PF.toast('Oferta removida!');
        });
      });

      document.querySelectorAll('[data-res-clear-store]').forEach(btn => {
        btn.addEventListener('click', () => {
          const store = btn.dataset.resClearStore;
          researchState.items = researchState.items.filter(x => x.store !== store);
          saveResearchState();
          PF.render();
          PF.toast(`Itens da loja "${store}" removidos!`);
        });
      });

      // Local price form (cadastro)
      const lpForm = document.getElementById('form-local-price');
      if (lpForm) {
        lpForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(lpForm);
          const local = String(fd.get('lpLocal') || '').trim();
          const item = String(fd.get('lpItem') || '').trim();
          if (!local || !item) return;
          let store = String(fd.get('lpStore') || '').trim() || 'Outros';
          if (store === 'Outros') {
            const custom = String(fd.get('lpStoreCustom') || '').trim();
            if (custom) store = custom;
          }
          researchState.localPrices = researchState.localPrices || [];
          researchState.localPrices.push({
            id: uid(), area: researchState.activeArea, local, store, item,
            price: Math.max(0, parseFloat(fd.get('lpPrice')) || 0),
            createdAt: todayISO(),
          });
          saveResearchState();
          lpForm.reset();
          if (lpStoreCustomWrap) lpStoreCustomWrap.classList.add('hidden');
          PF.render();
          PF.toast('Item local adicionado!');
        });
      }

      // Editar linha de preço local
      document.querySelectorAll('[data-lp-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const lp = researchState.localPrices.find(x => x.id === btn.dataset.lpEdit);
          if (!lp) return;
          const price = prompt('Novo preço para ' + lp.item + ' (R$):', String(lp.price));
          if (price === null) return;
          const p = Math.max(0, parseFloat(price) || 0);
          if (p === 0 && price.trim() !== '') { PF.toast('Preço inválido.', 'error'); return; }
          lp.price = p;
          saveResearchState();
          PF.render();
          PF.toast('Preço atualizado!');
        });
      });

      document.querySelectorAll('[data-lp-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          researchState.localPrices = researchState.localPrices.filter(x => x.id !== btn.dataset.lpDel);
          saveResearchState();
          PF.render();
          PF.toast('Item local removido!');
        });
      });

      // Simulador de custo mensal
      const simForm = document.getElementById('form-local-sim');
      const simResult = document.getElementById('sim-result');
      if (simForm && simResult) {
        simForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(simForm);
          const lpId = fd.get('simLpId') || '';
          const qty = Math.max(1, parseInt(fd.get('simQty'), 10) || 1);
          const freq = fd.get('simFreq') || 'dia';
          const lp = lps.find(x => x.id === lpId);
          if (!lp) { simResult.innerHTML = '<p class="text-[10px] text-rose-500">Item não encontrado.</p>'; return; }
          const mult = freqMultiplier(freq);
          const custo = Number((Number(lp.price) * qty * mult).toFixed(2));
          simResult.innerHTML = `
            <p class="text-xs font-bold text-emerald-600 dark:text-emerald-400">${PF.esc(lp.item)} — ${PF.esc(lp.store)}</p>
            <p class="text-[10px] text-slate-500 dark:text-slate-400">${fmtBRL(Number(lp.price))} x ${qty} x ${freq === 'dia' ? '30 dias' : freq === 'semana' ? '4,33 semanas' : '1 mês'} = <strong class="text-emerald-600 dark:text-emerald-400 tabular">${fmtBRL(custo)}/mês</strong></p>
          `;
        });
      }

      document.getElementById('btn-seed-local')?.addEventListener('click', () => {
        if (localPricesOfArea(researchState.activeArea).length > 0) return;
        const seed = [
          { local: 'Faculdade', store: 'Frajola', item: 'Salgado', price: 10.00 },
          { local: 'Faculdade', store: 'Frajola', item: 'Coca lata', price: 8.00 },
          { local: 'Faculdade', store: 'Cretella', item: '5 pães de queijo', price: 5.00 },
          { local: 'Faculdade', store: 'Cretella', item: 'Coca caçula', price: 3.50 },
        ];
        researchState.localPrices = researchState.localPrices || [];
        seed.forEach(s => researchState.localPrices.push({ id: uid(), area: researchState.activeArea, ...s, createdAt: todayISO() }));
        saveResearchState();
        PF.render();
        PF.toast('Semente inicial carregada (Frajola / Cretella)!');
      });

      document.querySelectorAll('[data-action="local-zero"]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!confirm('Zerar todos os itens de preços locais desta área?')) return;
          researchState.localPrices = researchState.localPrices.filter(x => x.area !== researchState.activeArea);
          saveResearchState();
          PF.render();
          PF.toast('Simulação de preços locais zerada!');
        });
      });

      document.querySelectorAll('[data-action="local-add-forecast"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const total = localMonthlyTotal(researchState.activeArea);
          if (total <= 0) { PF.toast('Não há itens locais para somar à previsão.', 'error'); return; }
          researchState.forecast = Number((researchState.forecast + total).toFixed(2));
          saveResearchState();
          PF.render();
          PF.toast(`Adicionado à previsão mensal: ${fmtBRL(total)}`);
        });
      });

      document.querySelectorAll('[data-action="local-launch"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const lps = localPricesOfArea(researchState.activeArea);
          if (lps.length === 0) { PF.toast('Não há itens locais para lançar.', 'error'); return; }
          const area = areaOf(researchState.activeArea);
          const listHtml = lps.map(lp => `
            <label class="flex items-center justify-between p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <div class="flex items-center gap-2 min-w-0">
                <input type="checkbox" data-lp-sel="${lp.id}" checked class="rounded" />
                <span class="text-xs font-medium truncate">${PF.esc(lp.item)}</span>
                <span class="text-[10px] text-slate-500">${PF.esc(lp.store)} • ${fmtBRL(localItemMonthly(lp))}/mês</span>
              </div>
              <span class="text-xs font-bold tabular">${fmtBRL(localItemMonthly(lp))}</span>
            </label>
          `).join('');
          PF.openModal(`
            <form id="form-local-launch" class="p-6 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="text-lg font-bold">Confirmar lançamento (item a item)</h3>
                <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="x" class="w-5 h-5"></i></button>
              </div>
              <p class="text-xs text-slate-500">Marque os itens que deseja lançar nos gastos futuros (source: research).</p>
              <div class="max-h-48 overflow-y-auto space-y-1">${listHtml}</div>
              <div class="flex items-baseline justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">Total selecionado</span>
                <span id="local-launch-total" class="text-sm font-bold tabular text-emerald-600 dark:text-emerald-400">${fmtBRL(localTotal)}</span>
              </div>
              <div class="flex justify-end gap-2">
                <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">Cancelar</button>
                <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold">Confirmar lançamento</button>
              </div>
            </form>
          `);
          const totalEl = document.getElementById('local-launch-total');
          const updateTotal = () => {
            const checked = [...document.querySelectorAll('[data-lp-sel]:checked')].map(cb => cb.dataset.lpSel);
            const t = lps.filter(lp => checked.includes(lp.id)).reduce((s, lp) => s + localItemMonthly(lp), 0);
            if (totalEl) totalEl.textContent = fmtBRL(Number(t.toFixed(2)));
          };
          document.querySelectorAll('[data-lp-sel]').forEach(cb => cb.addEventListener('change', updateTotal));
          document.getElementById('form-local-launch')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const checked = [...document.querySelectorAll('[data-lp-sel]:checked')].map(cb => cb.dataset.lpSel);
            const selected = lps.filter(lp => checked.includes(lp.id));
            if (selected.length === 0) { PF.toast('Selecione ao menos um item.', 'error'); return; }
            const total = selected.reduce((s, lp) => s + localItemMonthly(lp), 0);
            selected.forEach(lp => {
              PF.state.bills.push({
                id: PF.uid(),
                name: `Local: ${lp.item} (${lp.store})`,
                amount: localItemMonthly(lp),
                bank: area.bank,
                dueDay: 10,
                recurring: false,
                paid: false,
                source: 'research',
                researchRefId: 'local_' + researchState.activeArea + '_' + lp.id,
                note: `Preço local: ${lp.qtd || lp.qty}x/${lp.freq} • ${fmtBRL(Number(lp.price))}`,
              });
            });
            PF.saveState();
            PF.closeModal();
            PF.render();
            PF.toast(`Lançado ${selected.length} item(ns): ${fmtBRL(Number(total.toFixed(2)))}`);
          });
        });
      });

      // Lançar nos gastos futuros (carrinho)
      document.querySelectorAll('[data-action="research-launch-future"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const itens = itemsOfArea(researchState.activeArea);
          if (itens.length === 0) { PF.toast('Nenhuma oferta para lançar nesta área.', 'error'); return; }
          const total = grandTotal(itens);
          const already = PF.state.bills.some(b => b.source === 'research' && b.researchRefId === 'area_' + researchState.activeArea);
          if (already) { PF.toast('Já existe lançamento futuro para esta área.', 'error'); return; }
          PF.state.bills.push({
            id: PF.uid(),
            name: `Pesquisa ${area.label} — ${itens.length} oferta(s)`,
            amount: total,
            bank: area.bank,
            dueDay: 10,
            recurring: false,
            paid: false,
            source: 'research',
            researchRefId: 'area_' + researchState.activeArea,
            note: `Carrinho de pesquisa (${area.label}). Subtotal: ${fmtBRL(total)}`,
          });
          PF.saveState();
          PF.toast(`Lançado nos gastos futuros: ${fmtBRL(total)}`);
        });
      });

      // Peguei hoje (carrinho)
      document.querySelectorAll('[data-action="research-bought-today"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const itens = itemsOfArea(researchState.activeArea);
          if (itens.length === 0) { PF.toast('Nenhuma oferta para marcar como comprada.', 'error'); return; }
          const total = grandTotal(itens);
          const already = PF.state.bills.some(b => b.source === 'research' && b.researchRefId === 'bought_' + researchState.activeArea + '_' + todayISO());
          if (already) { PF.toast('Compra de hoje já registrada para esta área.', 'error'); return; }
          PF.state.bills.push({
            id: PF.uid(),
            name: `Compra pesquisa ${area.label}`,
            amount: total,
            bank: area.bank,
            dueDay: new Date().getDate(),
            recurring: false,
            paid: true,
            source: 'research',
            researchRefId: 'bought_' + researchState.activeArea + '_' + todayISO(),
            note: `Compra realizada hoje (${area.label}). Total: ${fmtBRL(total)}`,
          });
          PF.saveState();
          PF.toast(`Compra registrada: ${fmtBRL(total)}`);
        });
      });
    },
  });
})();
