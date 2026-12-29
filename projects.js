/* PimentaFin - projects.js : módulo Projetos & Entregas
 *
 * Projeto vinculado a um orçamento salvo (savedQuotes), com:
 *  - cliente, título, datas de início e entrega/encerramento
 *  - escopo, valor do orçamento vinculado, status
 *  - links do Google Drive (brutos, editáveis, entregas)
 *  - cálculo de retenção ("apagar em X dias" a partir da entrega)
 *  - área de documentos legais (termos copiáveis/imprimíveis)
 *
 * Persistência: coleção 'projects' via PF.data (localStorage + Firestore + backup JSON).
 */
(() => {
  const PROJECT_STATUSES = ['Em andamento', 'Concluído', 'Pausado', 'Cancelado'];
  const DEFAULT_RETENTION_DAYS = 30;

  function fmtDays(n) {
    const d = Math.max(0, Math.round(Number(n) || 0));
    return d === 0 ? 'Hoje' : d === 1 ? '1 dia' : `${d} dias`;
  }

  function retentionInfo(endDate, retentionDays) {
    if (!endDate) return null;
    const delivery = new Date(endDate + 'T00:00:00').getTime();
    const limit = delivery + (Number(retentionDays) || DEFAULT_RETENTION_DAYS) * 86400000;
    const now = new Date().getTime();
    const daysRemaining = Math.ceil((limit - now) / 86400000);
    const expired = daysRemaining <= 0;
    const urgent = daysRemaining > 0 && daysRemaining <= 7;
    return { limit, daysRemaining, expired, urgent };
  }

  function projectDriveLinksHtml(project) {
    const links = Array.isArray(project.driveLinks) ? project.driveLinks : [];
    if (!links.length) {
      return `
        <div class="text-xs pf-text-paper-soft text-center py-2">Sem links do Drive cadastrados.</div>
        <button data-action="add-drive-link" data-project-id="${project.id}" class="w-full py-2 px-3 rounded-lg border border-dashed pf-border-paper text-xs pf-text-paper-soft hover:bg-red/10 transition">+ Adicionar link do Google Drive</button>
      `;
    }
    return links.map((ln, i) => `
      <div class="flex items-center gap-2 p-2 rounded-lg pf-bg-surface border pf-border-paper">
        <input data-drivefield="name" data-project-id="${project.id}" data-index="${i}" value="${PF.esc(ln.name || '')}" placeholder="Nome da entrega" class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-transparent border pf-border-paper text-xs" />
        <input data-drivefield="url" data-project-id="${project.id}" data-index="${i}" value="${PF.esc(ln.url || '')}" placeholder="https://drive.google.com/..." class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-transparent border pf-border-paper text-xs" />
        <button data-action="remove-drive-link" data-project-id="${project.id}" data-index="${i}" class="p-1 pf-text-paper-soft hover:bg-red/10"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
      </div>
    `).join('') + `
      <button data-action="add-drive-link" data-project-id="${project.id}" class="w-full py-1.5 px-3 rounded-lg border border-dashed pf-border-paper text-xs pf-text-paper-soft hover:bg-red/10 transition mt-2">+ Adicionar outro link</button>
    `;
  }

  PF.register('projects', {
    render() {
      const state = PF.state;
      const projects = (PF.data ? PF.data.activeItems(state, 'projects') : (state.projects || []))
        .slice()
        .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
      const quotes = state.savedQuotes || [];
      const pendingQuoteId = state._pendingProjectQuoteId || null;

      return `
        <div class="space-y-6 fade-in">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold">Projetos &amp; Entregas — Pimenta Audiovisual</h2>
              <p class="text-xs pf-text-paper-soft">Crie projetos a partir de orçamentos, acompanhe entregas no Drive e prazos de retenção.</p>
            </div>
            <button data-action="new-project" ${pendingQuoteId ? 'data-project-quote="' + pendingQuoteId + '"' : ''} class="px-4 py-2.5 rounded-xl pf-btn-red font-semibold text-sm transition flex items-center gap-2">
              <i data-lucide="plus" class="w-4 h-4"></i> ${pendingQuoteId ? 'Criar projeto do orçamento' : 'Novo Projeto'}
            </button>
          </div>

          ${projects.length === 0 ? `
            <div class="p-8 rounded-2xl pf-bg-surface border pf-border-paper text-center">
              <i data-lucide="folder-kanban" class="w-10 h-10 pf-text-paper-soft mx-auto mb-3"></i>
              <h3 class="text-sm font-semibold pf-text-paper">Nenhum projeto ainda</h3>
              <p class="text-xs pf-text-paper-soft mt-1">Salve um orçamento no Construtor e converta em projeto, ou crie manualmente abaixo.</p>
            </div>
          ` : `
            <div class="grid gap-3">
              ${projects.map(p => {
                const ret = retentionInfo(p.endDate, p.retentionDays);
                const retCls = ret && (ret.expired || ret.urgent) ? 'pf-text-red' : 'pf-text-paper-soft';
                const retTxt = ret
                  ? ret.expired ? 'Retenção expirada — apagar'
                  : ret.daysRemaining === 0 ? 'Vence hoje'
                  : `Apagar em ${fmtDays(ret.daysRemaining)}`
                  : 'Sem data de entrega';
                const q = quotes.find(x => x.id === p.quoteId);
                return `
                <div class="p-3.5 rounded-xl pf-bg-surface border pf-border-paper shadow-sm">
                  <div class="flex items-start justify-between gap-3 mb-1.5">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="text-sm font-semibold truncate">${PF.esc(p.title || 'Projeto sem título')}</p>
                        <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red/10 border border-red/20 pf-text-paper-soft">${PF.esc(p.status)}</span>
                      </div>
                      <p class="text-xs pf-text-paper-soft truncate">${PF.esc(p.client || 'Cliente')} • ${p.scope ? PF.esc(p.scope).slice(0, 60) + (p.scope.length > 60 ? '…' : '') : ''}</p>
                    </div>
                    <div class="text-right text-xs">
                      ${q ? `<div class="tabular pf-text-paper">${PF.fmtBRL(q.total)}</div><div class="text-[10px] pf-text-paper-soft">Orçamento vinculado</div>` : '<div class="text-[10px] pf-text-paper-soft">Sem orçamento</div>'}
                    </div>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs mb-2">
                    <div><span class="block pf-text-paper-soft">Início</span><span class="font-medium">${p.startDate ? PF.fmtDateBR(p.startDate) : '—'}</span></div>
                    <div><span class="block pf-text-paper-soft">Entrega</span><span class="font-medium">${p.endDate ? PF.fmtDateBR(p.endDate) : '—'}</span></div>
                    <div><span class="block pf-text-paper-soft">Retenção</span><span class="font-medium ${retCls}">${retTxt}</span></div>
                    <div><span class="block pf-text-paper-soft">Links Drive</span><span class="font-medium tabular">${Array.isArray(p.driveLinks) ? p.driveLinks.length : 0}</span></div>
                  </div>
                  <div class="flex items-center gap-2">
                    <button data-action="open-project-detail" data-project-id="${p.id}" class="flex-1 px-3 py-2 rounded-lg border pf-border-paper pf-text-paper-soft text-xs font-medium hover:bg-red/10 hover:text-white transition flex items-center justify-center gap-1.5">
                      <i data-lucide="edit-3" class="w-3.5 h-3.5"></i> Editar
                    </button>
                    <button data-action="delete-project" data-project-id="${p.id}" class="p-2 pf-text-paper-soft hover:bg-red/10"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                    ${q ? `<button data-action="open-quote-from-project" data-quote-id="${q.id}" class="p-2 pf-text-paper-soft hover:bg-red/10 hover:text-white" title="Abrir orçamento"><i data-lucide="file-spreadsheet" class="w-4 h-4"></i></button>` : ''}
                  </div>
                </div>
                `;
              }).join('')}
            </div>
          `}

          <!-- Documentos legais -->
          <div class="p-5 rounded-2xl pf-bg-surface border pf-border-paper shadow-sm space-y-3">
            <div class="flex items-center gap-2">
              <i data-lucide="file-text" class="w-4 h-4 pf-text-paper-soft"></i>
              <span class="text-xs font-bold uppercase tracking-wider pf-text-paper-soft">Documentos legais (copiar / imprimir)</span>
            </div>
            <p class="text-xs pf-text-paper-soft">Modelos prontos para termo de direito de imagem e autorização de uso. Preencha, copie e imprima ou salve como PDF.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-3 rounded-lg border pf-border-paper pf-bg-surface">
                <p class="text-xs font-semibold pf-text-paper mb-2">Termo de Direito de Imagem</p>
                <button data-action="copy-legal-image" class="w-full py-2 px-3 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft text-xs text-left font-semibold hover:bg-red/10 transition flex items-center justify-between gap-2">
                  <span>Copiar termo</span>
                  <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                </button>
              </div>
              <div class="p-3 rounded-lg border pf-border-paper pf-bg-surface">
                <p class="text-xs font-semibold pf-text-paper mb-2">Autorização de Uso de Imagem</p>
                <button data-action="copy-legal-use" class="w-full py-2 px-3 rounded-lg pf-bg-surface border pf-border-paper pf-text-paper-soft text-xs text-left font-semibold hover:bg-red/10 transition flex items-center justify-between gap-2">
                  <span>Copiar termo</span>
                  <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    },

    bind() {
      document.querySelectorAll('[data-action="new-project"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const quoteId = btn.dataset.projectQuote || null;
          openProjectModal(quoteId ? PF.state.savedQuotes.find(x => x.id === quoteId) : null);
          if (quoteId) {
            // consome o pending para não reabrir automaticamente toda vez
            PF.state._pendingProjectQuoteId = null;
            PF.saveState();
          }
        });
      });

      document.querySelectorAll('[data-action="open-project-detail"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const p = (PF.state.projects || []).find(x => x.id === btn.dataset.projectId);
          if (p) openProjectModal(p);
        });
      });

      document.querySelectorAll('[data-action="delete-project"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.projectId;
          if (!confirm('Excluir este projeto?')) return;
          PF.data.softDeleteItem(PF.state, 'projects', id);
          PF.saveState(); PF.render();
        });
      });

      document.querySelectorAll('[data-action="open-quote-from-project"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const quoteId = btn.dataset.quoteId;
          const sq = PF.state.savedQuotes.find(x => x.id === quoteId);
          if (!sq) return;
          PF.state._openQuoteId = quoteId;
          PF.saveState();
          PF.setTab('quotes');
        });
      });

      // Links do Drive
      document.querySelectorAll('[data-action="add-drive-link"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.projectId;
          const p = (PF.state.projects || []).find(x => x.id === id);
          if (!p) return;
          if (!Array.isArray(p.driveLinks)) p.driveLinks = [];
          p.driveLinks.push({ id: PF.uid(), name: '', url: '' });
          PF.saveState(); PF.render();
        });
      });
      document.querySelectorAll('[data-drivefield]').forEach(inp => {
        inp.addEventListener('change', () => {
          const id = inp.dataset.projectId;
          const idx = Number(inp.dataset.index);
          const field = inp.dataset.drivefield;
          const p = (PF.state.projects || []).find(x => x.id === id);
          if (!p || !Array.isArray(p.driveLinks) || !p.driveLinks[idx]) return;
          p.driveLinks[idx][field] = inp.value;
          p.driveLinks[idx].updatedAt = new Date().toISOString();
          PF.saveState();
        });
      });
      document.querySelectorAll('[data-action="remove-drive-link"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.projectId;
          const idx = Number(btn.dataset.index);
          const p = (PF.state.projects || []).find(x => x.id === id);
          if (!p || !Array.isArray(p.driveLinks)) return;
          p.driveLinks.splice(idx, 1);
          PF.saveState(); PF.render();
        });
      });

      // Documentos legais
      document.querySelectorAll('[data-action="copy-legal-image"]').forEach(btn => {
        btn.addEventListener('click', () => PF.copyText(LEGAL_IMAGE_TERM));
      });
      document.querySelectorAll('[data-action="copy-legal-use"]').forEach(btn => {
        btn.addEventListener('click', () => PF.copyText(LEGAL_USE_TERM));
      });
    },

    afterRender() {
      if (window.lucide) window.lucide.createIcons();
    }
  });

  // ---------- Modal de criar/editar projeto ----------
  function openProjectModal(project) {
    const isEdit = !!project;
    const p = project || {
      client: '', title: '', quoteId: '', quoteTotal: 0,
      startDate: '', endDate: '', scope: '', status: 'Em andamento',
      driveLinks: [], retentionDays: DEFAULT_RETENTION_DAYS
    };
    const quotes = (PF.state.savedQuotes || []).filter(q => (q.deletedAt == null));
    const quoteOptions = quotes.map(q => `<option value="${q.id}" ${p.quoteId === q.id ? 'selected' : ''}>${PF.esc(q.project || 'Projeto sem nome')} — ${PF.esc(q.client || 'Cliente')} (${PF.fmtBRL(q.total)})</option>`).join('');

    PF.openModal(`
      <div class="p-6 space-y-4 max-w-lg w-full">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">${isEdit ? 'Editar Projeto' : 'Novo Projeto'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg pf-text-paper-soft hover:bg-red/10 transition"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <form id="form-project" class="space-y-3">
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Título do projeto</label>
            <input name="title" value="${PF.esc(p.title)}" required class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Cliente</label>
            <input name="client" value="${PF.esc(p.client)}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Orçamento vinculado (opcional)</label>
            <select name="quoteId" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm">
              <option value="">Nenhum</option>
              ${quoteOptions}
            </select>
            ${p.quoteTotal ? `<p class="text-[10px] pf-text-paper-soft mt-1">Valor do orçamento: ${PF.fmtBRL(p.quoteTotal)}</p>` : ''}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data de início</label>
              <input name="startDate" type="date" value="${p.startDate || ''}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
            </div>
            <div>
              <label class="block text-xs font-medium pf-text-paper-soft mb-1">Data de entrega / encerramento</label>
              <input name="endDate" type="date" value="${p.endDate || ''}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Escopo (resumo das entregas)</label>
            <textarea name="scope" rows="2" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm">${PF.esc(p.scope || '')}</textarea>
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Status</label>
            <select name="status" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm">
              ${PROJECT_STATUSES.map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium pf-text-paper-soft mb-1">Retenção: apagar após X dias da entrega</label>
            <input name="retentionDays" type="number" step="1" min="0" value="${p.retentionDays || DEFAULT_RETENTION_DAYS}" class="w-full px-3 py-2 rounded-lg pf-bg-surface border pf-border-paper text-sm tabular text-right" />
            <p class="text-[10px] pf-text-paper-soft mt-1">O cálculo começa na data de entrega. Use 0 para não calcular.</p>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" data-close-modal class="px-4 py-2 rounded-lg border pf-border-paper pf-text-paper-soft text-sm">Cancelar</button>
            <button type="submit" class="px-5 py-2 rounded-lg pf-btn-red text-sm font-semibold">Salvar Projeto</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('form-project')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const data = {
        client: String(fd.get('client') || ''),
        title: String(fd.get('title') || ''),
        quoteId: String(fd.get('quoteId') || '') || null,
        quoteTotal: p.quoteTotal || 0,
        startDate: String(fd.get('startDate') || ''),
        endDate: String(fd.get('endDate') || ''),
        scope: String(fd.get('scope') || ''),
        status: String(fd.get('status') || 'Em andamento'),
        driveLinks: p.driveLinks || [],
        retentionDays: Math.max(0, Number(fd.get('retentionDays')) || DEFAULT_RETENTION_DAYS),
        updatedAt: new Date().toISOString()
      };
      if (isEdit) {
        data.id = p.id;
        data.createdAt = p.createdAt || new Date().toISOString();
        PF.data.updateItem(PF.state, 'projects', p.id, data);
      } else {
        // se veio de orçamento pendente, copia valor do orçamento
        const pendingQuote = p.quoteId ? quotes.find(q => q.id === p.quoteId) : null;
        if (pendingQuote && !data.quoteTotal) data.quoteTotal = pendingQuote.total;
        data.createdAt = new Date().toISOString();
        PF.data.createItem(PF.state, 'projects', data);
      }
      PF.state._pendingProjectQuoteId = null;
      PF.saveState(); PF.closeModal(); PF.toast(isEdit ? 'Projeto atualizado!' : 'Projeto criado!'); PF.render();
    });
  }

  // ---------- Templates de documentos legais ----------
  const LEGAL_IMAGE_TERM = [
    'TERMO DE DIREITO DE IMAGEM',
    '',
    'Eu, ___________________________________________, portador do CPF nº _______________________,',
    'resident(e) e domiciliad(o/a) à ___________________________________________________________,',
    'por este instrumento particular, autorizo a Pimenta Audiovisual a captar, editar, reproduzir,',
    'divulgar e utilizar minha imagem em fotografias e vídeos produzidos no projeto/ensaio',
    '"___________________________________________", para divulgação em redes sociais, site e',
    'materiais de portfólio, por prazo indeterminado, sem ônus.',
    '',
    'Local e data: ________________________________________',
    'Assinatura: ________________________________________'
  ].join('\n');

  const LEGAL_USE_TERM = [
    'AUTORIZAÇÃO DE USO DE IMAGEM',
    '',
    'Autorizo a Pimenta Audiovisual a utilizar minha imagem, voz e nome nas mídias sociais,',
    'website e materiais promocionais da empresa, relativos ao projeto',
    '"___________________________________________", realizado em ____/____/____.',
    '',
    'Esta autorização é gratuita e vale por tempo indeterminado, podendo ser revogada',
    'mediante aviso prévio por escrito.',
    '',
    'Local e data: ________________________________________',
    'Assinatura: ________________________________________'
  ].join('\n');

})();
