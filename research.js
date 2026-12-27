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

  const STORE_BY_LINK = [
    { test: /amazon/i, name: 'Amazon' },
    { test: /magazineluiza|magalu/i, name: 'Magazine Luiza' },
    { test: /mercadolivre/i, name: 'Mercado Livre' },
    { test: /americanas/i, name: 'Americanas' },
    { test: /submarino/i, name: 'Submarino' },
    { test: /shoptime/i, name: 'Shoptime' },
    { test: /ebay/i, name: 'eBay' },
    { test: /aliexpress/i, name: 'AliExpress' },
    { test: /shein/i, name: 'SHEIN' },
    { test: /shopee/i, name: 'Shopee' },
  ];

  function detectStore(link) {
    if (!link) return '';
    const found = STORE_BY_LINK.find(s => s.test.test(link));
    return found ? found.name : 'Outros';
  }

  function defaultState() {
    return {
      activeArea: 'profissional',
      items: [],
    };
  }

  let researchState = loadResearchState();

  function loadResearchState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.items)) return p;
      }
      // Migracao automatica do storage legado
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const p = JSON.parse(legacy);
        if (p && Array.isArray(p.items)) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
          localStorage.removeItem(LEGACY_KEY);
          return p;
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

  function areaOf(id) {
    return AREAS.find(a => a.id === id) || AREAS[0];
  }

  function catOf(id) {
    return CATEGORIES.find(c => c.id === id) || CATEGORIES[3];
  }

  function itemsOfArea(areaId) {
    return (researchState.items || []).filter(i => i.area === areaId);
  }

  function groupByStore(items) {
    const map = new Map();
    items.forEach(it => {
      const key = it.store || 'Outros';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(it);
    });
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
      if (!map.has(c) || (Number(it.price) || 0) < (Number(map.get(c).price) || 0)) {
        map.set(c, it);
      }
    });
    return map;
  }

  function weeklySimulation(items) {
    const total = grandTotal(items);
    return Number((total * 4.33).toFixed(2));
  }

  PF.register('research', {
    render() {
      const area = areaOf(researchState.activeArea);
      const items = itemsOfArea(researchState.activeArea);
      const byStore = groupByStore(items);
      const cheapest = cheapestByCategory(items);
      const weekly = weeklySimulation(items);

      return `
        <div class="space-y-6 fade-in">
          <!-- Header + seletor de area -->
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

          <!-- Area atual: banco vinculado -->
          <div class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span class="w-2 h-2 rounded-full ${area.color === 'orange' ? 'bg-orange-500' : 'bg-emerald-500'}"></span>
            ${area.label} — Banco <strong>${area.bank}</strong>
          </div>

          <!-- Form adicionar oferta -->
          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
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
                  <input name="store" id="res-store" placeholder="Ou digite 'Outros'" class="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm" />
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
                      <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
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
                <div class="mt-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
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

          <!-- Preços locais -->
          <div class="space-y-3">
            <h3 class="font-semibold text-sm">Preços locais</h3>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <!-- Combo por lugar -->
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p class="text-[10px] font-bold uppercase text-slate-500 mb-2">Combo por lugar</p>
                <div class="space-y-1.5 text-xs">
                  ${Array.from(byStore.entries()).map(([store, storeItems]) => `
                    <div class="flex justify-between gap-2">
                      <span class="truncate text-slate-600 dark:text-slate-300">${PF.esc(store)}</span>
                      <span class="font-semibold tabular text-right">${fmtBRL(storeSubtotal(storeItems))}</span>
                    </div>
                  `).join('') || '<p class="text-[10px] text-slate-400">Sem itens</p>'}
                </div>
              </div>
              <!-- Mais barato da categoria -->
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p class="text-[10px] font-bold uppercase text-slate-500 mb-2">Mais barato por categoria</p>
                <div class="space-y-1.5 text-xs">
                  ${Array.from(cheapest.entries()).map(([catId, it]) => `
                    <div class="flex justify-between gap-2">
                      <span class="truncate text-slate-600 dark:text-slate-300">${catOf(catId).label}</span>
                      <span class="font-semibold tabular text-right">${fmtBRL(it.price)}</span>
                    </div>
                    <div class="text-[10px] text-slate-400 truncate">${PF.esc(it.item)}</div>
                  `).join('') || '<p class="text-[10px] text-slate-400">Sem itens</p>'}
                </div>
              </div>
              <!-- Cenarios -->
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p class="text-[10px] font-bold uppercase text-slate-500 mb-2">Cenarios (area atual)</p>
                <div class="space-y-1.5 text-xs">
                  <div class="flex justify-between gap-2">
                    <span class="text-slate-600 dark:text-slate-300">Total atual</span>
                    <span class="font-semibold tabular text-right">${fmtBRL(grandTotal(items))}</span>
                  </div>
                  <div class="flex justify-between gap-2">
                    <span class="text-slate-600 dark:text-slate-300">Mensal (× 4,33)</span>
                    <span class="font-semibold tabular text-right">${fmtBRL(weekly)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Acoes de lancamento -->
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
      // Detecta loja ao digitar link
      const linkInp = document.getElementById('res-link');
      const storeInp = document.getElementById('res-store');
      if (linkInp && storeInp) {
        linkInp.addEventListener('change', () => {
          const detected = detectStore(linkInp.value);
          if (detected && (!storeInp.value || storeInp.value === 'Outros')) {
            storeInp.value = detected;
          }
        });
      }

      // Adicionar oferta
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
          const store = String(fd.get('store') || '').trim() || detectStore(String(fd.get('link') || '')) || 'Outros';
          const group = String(fd.get('group') || '').trim() || null;

          researchState.items.push({
            id: uid(),
            area: researchState.activeArea,
            category: fd.get('category') || 'outros',
            item,
            store,
            link: String(fd.get('link') || '').trim() || null,
            price,
            qty,
            installments,
            group,
            createdAt: todayISO(),
          });
          saveResearchState();
          form.reset();
          PF.render();
          PF.toast('Oferta adicionada à pesquisa!');
        });
      }

      // Troca de area
      document.querySelectorAll('[data-area]').forEach(btn => {
        btn.addEventListener('click', () => {
          researchState.activeArea = btn.dataset.area;
          saveResearchState();
          PF.render();
        });
      });

      // Duplicar oferta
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

      // Remover oferta
      document.querySelectorAll('[data-res-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          researchState.items = researchState.items.filter(x => x.id !== btn.dataset.resDel);
          saveResearchState();
          PF.render();
          PF.toast('Oferta removida!');
        });
      });

      // Limpar loja
      document.querySelectorAll('[data-res-clear-store]').forEach(btn => {
        btn.addEventListener('click', () => {
          const store = btn.dataset.resClearStore;
          researchState.items = researchState.items.filter(x => x.store !== store);
          saveResearchState();
          PF.render();
          PF.toast(`Itens da loja "${store}" removidos!`);
        });
      });

      // Lançar nos gastos futuros (→ bills com source: research)
      document.querySelectorAll('[data-action="research-launch-future"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const items = itemsOfArea(researchState.activeArea);
          if (items.length === 0) {
            PF.toast('Nenhuma oferta para lançar nesta área.', 'error');
            return;
          }
          const total = grandTotal(items);
          const area = areaOf(researchState.activeArea);
          const already = PF.state.bills.some(b => b.source === 'research' && b.researchRefId === 'area_' + researchState.activeArea);
          if (already) {
            PF.toast('Já existe lançamento futuro para esta área.', 'error');
            return;
          }
          PF.state.bills.push({
            id: PF.uid(),
            name: `Pesquisa ${area.label} — ${items.length} oferta(s)`,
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

      // Peguei hoje (despesa imediata paga, source: research)
      document.querySelectorAll('[data-action="research-bought-today"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const items = itemsOfArea(researchState.activeArea);
          if (items.length === 0) {
            PF.toast('Nenhuma oferta para marcar como comprada.', 'error');
            return;
          }
          const total = grandTotal(items);
          const area = areaOf(researchState.activeArea);
          const already = PF.state.bills.some(b => b.source === 'research' && b.researchRefId === 'bought_' + researchState.activeArea + '_' + todayISO());
          if (already) {
            PF.toast('Compra de hoje já registrada para esta área.', 'error');
            return;
          }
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
