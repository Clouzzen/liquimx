(function () {
  'use strict';

  const C = window.LiquiCalculator;
  const HISTORY_KEY = 'liquimx_ios_history_v1';
  const MONTHS_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function defaultStartIso() {
    const d = C.addYears(C.parseIsoDate(todayIso()), -3);
    return C.toIsoDate(d);
  }

  const state = {
    tab: 'calculator',
    terminationType: 'LIQUIDACION',
    salaryPeriod: 'MONTHLY',
    salaryZone: 'GENERAL',
    startDateIso: defaultStartIso(),
    endDateIso: todayIso(),
    activeResult: null,
    history: loadHistory(),
    modalTarget: null,
    modalDateIso: todayIso(),
    modalMode: 'fast'
  };

  const $ = (id) => document.getElementById(id);

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    state.history = list;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
      // ignore quota error
    }
    renderHistory();
  }

  function fmtDateShort(iso) {
    const d = C.parseIsoDate(iso);
    return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  function fmtDateLong(iso) {
    const d = C.parseIsoDate(iso);
    return `${DAYS_ES[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS_ES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
  }

  function fmtSeniority(y, m, d) {
    const parts = [];
    if (y > 0) parts.push(`${y} ${y === 1 ? 'año' : 'años'}`);
    if (m > 0) parts.push(`${m} ${m === 1 ? 'mes' : 'meses'}`);
    if (d > 0 || parts.length === 0) parts.push(`${d} ${d === 1 ? 'día' : 'días'}`);
    return parts.join(', ');
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // Render tipo de terminación
  function renderTerminationOptions() {
    const container = $('termination-list');
    container.innerHTML = '';
    Object.values(C.TERMINATION_TYPES).forEach((t) => {
      const div = document.createElement('div');
      div.className = 'type-option' + (state.terminationType === t.id ? ' active' : '');
      div.innerHTML = `
        <div class="type-option-head">
          <span class="type-option-title">${t.fullTitle}</span>
          <span class="pill">${t.shortTitle}</span>
        </div>
        <div class="type-option-sub">${t.subtitle}</div>
        <div class="type-option-law">${t.legalReference}</div>
      `;
      div.addEventListener('click', () => {
        state.terminationType = t.id;
        renderTerminationOptions();
        $('btn-calculate').textContent = `Calcular ${t.shortTitle}`;
      });
      container.appendChild(div);
    });
    $('btn-calculate').textContent = `Calcular ${C.TERMINATION_TYPES[state.terminationType].shortTitle}`;
  }

  function updateSalaryPreview() {
    const val = parseFloat($('input-salary').value);
    const labelEl = $('salary-field-label');
    const equivEl = $('salary-equiv');
    labelEl.textContent = state.salaryPeriod === 'MONTHLY'
      ? 'Salario mensual bruto (MXN)'
      : 'Salario diario bruto (MXN)';

    if (!isNaN(val) && val > 0) {
      equivEl.textContent = state.salaryPeriod === 'MONTHLY'
        ? `Equivalente a ${C.fmtMoney(val / 30)} diarios (base 30 días)`
        : `Equivalente a ${C.fmtMoney(val * 30)} mensuales (base 30 días)`;
    } else {
      equivEl.textContent = 'Ingresa un salario válido mayor a $0.';
    }
  }

  function updateDatePreviews() {
    $('display-start-date').textContent = fmtDateShort(state.startDateIso);
    $('display-end-date').textContent = fmtDateShort(state.endDateIso);

    const preview = C.previewSeniority(state.startDateIso, state.endDateIso);
    const box = $('seniority-preview');
    if (preview) {
      box.style.background = '';
      box.style.color = '';
      box.innerHTML = `
        <strong>Antigüedad: ${fmtSeniority(preview.years, preview.months, preview.days)}</strong>
        <span>Vacaciones de ley correspondientes: ${preview.legalVacationDays} días/año (Art. 76 LFT)</span>
      `;
      $('input-custom-vac').placeholder = `Automático: ${preview.legalVacationDays} días (Art. 76 LFT)`;
    } else {
      box.style.background = 'var(--danger-soft)';
      box.style.color = 'var(--danger)';
      box.innerHTML = '<strong>Fecha inválida</strong><span>La fecha de baja no puede ser anterior a la de ingreso.</span>';
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    state.activeResult = null;
    $('view-calculator').classList.toggle('hidden', tab !== 'calculator');
    $('view-history').classList.toggle('hidden', tab !== 'history');
    $('view-guide').classList.toggle('hidden', tab !== 'guide');
    $('view-result').classList.add('hidden');
    $('tab-bar').classList.remove('hidden');

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openResult(result) {
    state.activeResult = result;
    $('view-calculator').classList.add('hidden');
    $('view-history').classList.add('hidden');
    $('view-guide').classList.add('hidden');
    $('view-result').classList.remove('hidden');
    $('tab-bar').classList.add('hidden');

    const tInfo = C.TERMINATION_TYPES[result.input.terminationType];
    $('res-title').textContent = result.input.label || tInfo.shortTitle;
    $('res-subtitle').textContent = tInfo.fullTitle;

    const isr = result.isrBreakdown;
    const sepConcepts = result.concepts.filter((c) => c.category === 'SEPARATION');
    const finConcepts = result.concepts.filter((c) => c.category === 'FINIQUITO');

    const renderConceptsCard = (title, subtotal, list) => {
      if (!list.length) return '';
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="color:var(--primary);font-size:0.93rem;">${title}</strong>
            <strong style="font-size:0.95rem;">${C.fmtMoney(subtotal)}</strong>
          </div>
          ${list.map((c) => `
            <div class="concept-item" data-toggle-concept>
              <div class="concept-top">
                <div>
                  <div class="concept-name">${c.title}</div>
                  <span class="concept-badge">${c.legalBasis}</span>
                </div>
                <div class="concept-amt">${c.isApplicable ? C.fmtMoney(c.amount) : 'No aplica'}</div>
              </div>
              <div class="concept-details hidden">
                <div class="concept-formula">Fórmula: ${c.formula}</div>
                <div>${c.explanation}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    };

    const zoneLabel = (C.SALARY_ZONES[result.input.salaryZone] || C.SALARY_ZONES.GENERAL).label;

    $('result-content').innerHTML = `
      <div class="hero-card">
        <div class="hero-label">${isr.included ? 'NETO ESTIMADO A RECIBIR' : 'TOTAL BRUTO ESTIMADO'}</div>
        <div class="hero-amount">${C.fmtMoney(result.netTotal)} MXN</div>
        <div class="hero-pills">
          <div class="hero-pill">
            <span>Total Bruto</span>
            <strong>${C.fmtMoney(result.grossTotal)}</strong>
          </div>
          <div class="hero-pill">
            <span>${isr.included ? 'ISR Estimado' : 'ISR'}</span>
            <strong>${isr.included ? '-' + C.fmtMoney(isr.totalIsr) : 'Omitido'}</strong>
          </div>
        </div>
      </div>

      <div class="actions-3 no-print">
        <button type="button" id="btn-export-pdf" class="btn-tonal">📄 PDF</button>
        <button type="button" id="btn-share-text" class="btn-tonal">📤 Compartir</button>
        <button type="button" id="btn-edit-copy" class="btn-tonal">✏️ Editar</button>
      </div>

      <div class="card">
        <h3 class="card-title">📋 Base salarial y antigüedad</h3>
        <div class="kv-row"><span>Periodo laboral</span><strong>${fmtDateShort(result.input.startDateIso)} – ${fmtDateShort(result.input.endDateIso)}</strong></div>
        <div class="kv-row"><span>Antigüedad exacta</span><strong>${fmtSeniority(result.serviceYears, result.serviceMonths, result.serviceDays)} (${C.fmtDec(result.exactYears)} años)</strong></div>
        <hr class="divider" />
        <div class="kv-row"><span>Salario Diario (SD)</span><strong>${C.fmtMoney(result.dailySalary)}</strong></div>
        <div class="kv-row"><span>Factor de Integración</span><strong>${result.integrationFactor.toFixed(4)}</strong></div>
        <div class="kv-row"><span>Salario Diario Integrado (SDI)</span><strong style="color:var(--primary);">${C.fmtMoney(result.integratedDailySalary)}</strong></div>
        <div class="kv-row"><span>Tope Prima Antigüedad (${zoneLabel})</span><strong>${C.fmtMoney(result.seniorityCapDaily)} / día</strong></div>
      </div>

      ${renderConceptsCard('Indemnización y Separación', result.separationSubtotal, sepConcepts)}
      ${renderConceptsCard('Finiquito y Prestaciones', result.finiquitoSubtotal, finConcepts)}

      <div class="card">
        <h3 class="card-title">🧾 Estimación Fiscal (ISR 2026)</h3>
        <div class="kv-row"><span>Total Bruto</span><strong>${C.fmtMoney(result.grossTotal)}</strong></div>
        <div class="kv-row"><span>Exento Separación (90 UMA × ${isr.serviceYearsForExemption} años)</span><strong>${C.fmtMoney(isr.separationExemptAmount)}</strong></div>
        <div class="kv-row"><span>Exento Aguinaldo (hasta 30 UMA)</span><strong>${C.fmtMoney(isr.aguinaldoExemptAmount)}</strong></div>
        <div class="kv-row"><span>Exento Prima Vacacional (hasta 15 UMA)</span><strong>${C.fmtMoney(isr.primaVacacionalExemptAmount)}</strong></div>
        <div class="kv-row"><span>Base Gravada Total</span><strong>${C.fmtMoney(isr.totalTaxable)}</strong></div>
        ${isr.included ? `
          <hr class="divider" />
          <div class="kv-row"><span>ISR Finiquito (Tarifa Art. 96)</span><strong>-${C.fmtMoney(isr.isrOrdinary)}</strong></div>
          ${isr.isrSeparation > 0 ? `<div class="kv-row"><span>ISR Separación (Tasa efectiva ${C.fmtDec(isr.effectiveRatePercent)}%)</span><strong>-${C.fmtMoney(isr.isrSeparation)}</strong></div>` : ''}
          <div class="kv-row"><span>ISR Total Retenido Estimado</span><strong>-${C.fmtMoney(isr.totalIsr)}</strong></div>
        ` : ''}
        <p class="hint" style="margin-top:8px;line-height:1.4;">${isr.methodNote}</p>
      </div>

      <div class="card" style="background:var(--gold-soft);border-color:var(--gold);">
        <p style="margin:0;font-size:0.78rem;line-height:1.42;color:var(--text);">
          <strong>Aviso informativo:</strong> Cálculo orientativo basado en la LFT y LISR 2026. Para asesoría y defensa gratuita contacta a <strong>PROFEDET: 800 911 7877</strong>.
        </p>
      </div>
    `;

    // Toggle detalles de cada concepto
    $('result-content').querySelectorAll('[data-toggle-concept]').forEach((item) => {
      item.addEventListener('click', () => {
        item.querySelector('.concept-details').classList.toggle('hidden');
      });
    });

    $('btn-export-pdf').addEventListener('click', () => {
      // Expandir todos los conceptos antes de imprimir/generar PDF en iOS Safari
      $('result-content').querySelectorAll('.concept-details').forEach((d) => d.classList.remove('hidden'));
      window.print();
    });

    $('btn-share-text').addEventListener('click', () => shareResultText(result));
    $('btn-edit-copy').addEventListener('click', () => loadIntoCalculator(result));

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function buildPlainText(result) {
    const tInfo = C.TERMINATION_TYPES[result.input.terminationType];
    const title = result.input.label || tInfo.fullTitle;
    const lines = [
      '══════════════════════════════',
      'LIQUIMX · CÁLCULO LABORAL MÉXICO (2026)',
      '══════════════════════════════',
      `Referencia: ${title}`,
      `Tipo: ${tInfo.fullTitle}`,
      `Periodo: ${fmtDateShort(result.input.startDateIso)} al ${fmtDateShort(result.input.endDateIso)}`,
      `Antigüedad: ${fmtSeniority(result.serviceYears, result.serviceMonths, result.serviceDays)} (${C.fmtDec(result.exactYears)} años)`,
      `Salario Diario: ${C.fmtMoney(result.dailySalary)} | SDI: ${C.fmtMoney(result.integratedDailySalary)}`,
      '',
      '── DESGLOSE ──'
    ];
    result.concepts.forEach((c) => {
      lines.push(`• ${c.title}: ${c.isApplicable ? C.fmtMoney(c.amount) : '$0.00 (No aplica)'}`);
      lines.push(`  Base: ${c.legalBasis} | ${c.formula}`);
    });
    lines.push('');
    lines.push(`Total Bruto: ${C.fmtMoney(result.grossTotal)} MXN`);
    if (result.isrBreakdown.included) {
      lines.push(`ISR Estimado: -${C.fmtMoney(result.isrBreakdown.totalIsr)} MXN`);
    }
    lines.push(`NETO ESTIMADO A RECIBIR: ${C.fmtMoney(result.netTotal)} MXN`);
    lines.push('');
    lines.push('Cálculo orientativo LFT/LISR 2026. PROFEDET gratuito: 800 911 7877.');
    return lines.join('\n');
  }

  async function shareResultText(result) {
    const text = buildPlainText(result);
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Cálculo LiquiMX',
          text
        });
        return;
      } catch {
        // usuario canceló o falló, intentar copiar
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumen copiado al portapapeles');
    } catch {
      showToast('No se pudo copiar automáticamente');
    }
  }

  function loadIntoCalculator(result) {
    const inp = result.input;
    state.terminationType = inp.terminationType;
    state.salaryPeriod = inp.salaryPeriod;
    state.salaryZone = inp.salaryZone;
    state.startDateIso = inp.startDateIso;
    state.endDateIso = inp.endDateIso;

    $('input-label').value = inp.label || '';
    $('input-salary').value = inp.salaryAmount;
    $('input-pending-salary').value = inp.pendingSalaryDays || 0;
    $('input-pending-vac').value = inp.pendingPreviousVacationDays || 0;
    $('input-aguinaldo').value = inp.aguinaldoDays || 15;
    $('input-prima-vac').value = inp.primaVacacionalPercent || 25;
    $('input-custom-vac').value = inp.customAnnualVacationDays || '';
    $('input-extra-daily').value = inp.extraDailyIntegrableBenefits || 0;
    $('input-bonuses').value = inp.pendingBonusesAmount || 0;
    $('toggle-isr').checked = inp.includeIsrEstimate !== false;

    $('seg-monthly').classList.toggle('active', state.salaryPeriod === 'MONTHLY');
    $('seg-daily').classList.toggle('active', state.salaryPeriod === 'DAILY');
    $('zone-general').classList.toggle('active', state.salaryZone === 'GENERAL');
    $('zone-border').classList.toggle('active', state.salaryZone === 'NORTHERN_BORDER');

    renderTerminationOptions();
    updateSalaryPreview();
    updateDatePreviews();
    switchTab('calculator');
  }

  function renderHistory() {
    const list = state.history;
    const badge = $('history-badge');
    badge.textContent = String(Math.min(list.length, 99));
    badge.classList.toggle('hidden', list.length === 0);

    $('history-count-text').textContent = `${list.length} ${list.length === 1 ? 'registro guardado' : 'registros guardados'} en este dispositivo`;
    $('btn-clear-history').classList.toggle('hidden', list.length === 0);

    const container = $('history-list');
    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div style="font-size:2.8rem;margin-bottom:8px;">🕘</div>
          <div style="font-weight:700;color:var(--text);margin-bottom:4px;">Aún no tienes cálculos guardados</div>
          <div style="font-size:0.82rem;">Cada liquidación o finiquito que calcules aparecerá aquí guardado de forma privada en tu celular.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    list.forEach((item) => {
      const res = item.result;
      const tInfo = C.TERMINATION_TYPES[res.input.terminationType];
      const savedDate = new Date(item.savedAt).toLocaleString('es-MX', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      const div = document.createElement('div');
      div.className = 'history-item';
      div.innerHTML = `
        <div class="history-head">
          <span class="history-tag">${tInfo.shortTitle}</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:0.74rem;color:var(--text-muted);">${savedDate}</span>
            <button type="button" class="banner-close" data-del="${item.id}" title="Eliminar">🗑</button>
          </div>
        </div>
        <div class="history-title">${res.input.label || tInfo.fullTitle}</div>
        <div class="history-meta">Antigüedad: ${fmtSeniority(res.serviceYears, res.serviceMonths, res.serviceDays)} · SD ${C.fmtMoney(res.dailySalary)}</div>
        <div class="history-foot">
          <span style="font-size:0.76rem;color:var(--text-muted);">Bruto: ${C.fmtMoney(res.grossTotal)}</span>
          <span class="history-net">${C.fmtMoney(res.netTotal)} MXN</span>
        </div>
      `;
      div.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-del]');
        if (delBtn) {
          e.stopPropagation();
          saveHistory(state.history.filter((h) => h.id !== delBtn.dataset.del));
          showToast('Cálculo eliminado');
          return;
        }
        openResult(res);
      });
      container.appendChild(div);
    });
  }

  // Modal Selector Rápido de Fechas
  function openDateModal(target) {
    state.modalTarget = target;
    state.modalDateIso = target === 'start' ? state.startDateIso : state.endDateIso;
    state.modalMode = 'fast';
    $('date-modal-title').textContent = target === 'start' ? 'Fecha de ingreso' : 'Fecha de baja';
    renderDateModalShortcuts(target === 'start');
    syncDateModalControls();
    $('date-modal').classList.remove('hidden');
  }

  function renderDateModalShortcuts(isStart) {
    const container = $('dm-shortcuts');
    container.innerHTML = '';
    const ref = C.parseIsoDate(isStart ? state.endDateIso : todayIso());
    const shortcuts = isStart
      ? [
          ['Hace 1 año', C.toIsoDate(C.addYears(ref, -1))],
          ['Hace 3 años', C.toIsoDate(C.addYears(ref, -3))],
          ['Hace 5 años', C.toIsoDate(C.addYears(ref, -5))],
          ['Hace 10 años', C.toIsoDate(C.addYears(ref, -10))],
          ['Hace 15 años', C.toIsoDate(C.addYears(ref, -15))],
          [`Inicio ${ref.getUTCFullYear()}`, `${ref.getUTCFullYear()}-01-01`]
        ]
      : [
          ['Hoy', todayIso()],
          ['Ayer', C.toIsoDate(C.addDays(ref, -1))],
          ['Quincena', `${ref.getUTCFullYear()}-${String(ref.getUTCMonth() + 1).padStart(2, '0')}-15`],
          ['Fin de mes', `${ref.getUTCFullYear()}-${String(ref.getUTCMonth() + 1).padStart(2, '0')}-${String(C.daysInMonth(ref.getUTCFullYear(), ref.getUTCMonth() + 1)).padStart(2, '0')}`],
          [`31 Dic ${ref.getUTCFullYear()}`, `${ref.getUTCFullYear()}-12-31`]
        ];

    shortcuts.forEach(([label, iso]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shortcut-chip';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        state.modalDateIso = iso;
        syncDateModalControls();
      });
      container.appendChild(btn);
    });
  }

  function setModalYMD(year, month, day) {
    const y = Math.min(2050, Math.max(1950, year));
    const m = Math.min(12, Math.max(1, month));
    const d = Math.min(C.daysInMonth(y, m), Math.max(1, day));
    state.modalDateIso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    syncDateModalControls();
  }

  function syncDateModalControls() {
    const d = C.parseIsoDate(state.modalDateIso);
    $('date-modal-long').textContent = fmtDateLong(state.modalDateIso);
    $('dm-year').value = d.getUTCFullYear();
    $('dm-month').value = String(d.getUTCMonth() + 1);
    $('dm-day').value = d.getUTCDate();
    $('dm-native-date').value = state.modalDateIso;

    $('dm-mode-fast').classList.toggle('active', state.modalMode === 'fast');
    $('dm-mode-cal').classList.toggle('active', state.modalMode === 'cal');
    $('dm-fast-pane').classList.toggle('hidden', state.modalMode !== 'fast');
    $('dm-cal-pane').classList.toggle('hidden', state.modalMode !== 'cal');
  }

  // Inicialización de eventos
  function init() {
    // Meses en español para select
    const monthSelect = $('dm-month');
    MONTHS_ES.forEach((name, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx + 1);
      opt.textContent = name;
      monthSelect.appendChild(opt);
    });

    // Detectar iPhone Safari no instalado para mostrar banner amigable
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    if (isIos && !isStandalone && !localStorage.getItem('liquimx_hide_ios_banner')) {
      $('ios-install-banner').classList.remove('hidden');
    }
    $('btn-close-banner').addEventListener('click', () => {
      $('ios-install-banner').classList.add('hidden');
      localStorage.setItem('liquimx_hide_ios_banner', '1');
    });

    renderTerminationOptions();
    updateSalaryPreview();
    updateDatePreviews();
    renderHistory();

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Salario
    $('seg-monthly').addEventListener('click', () => {
      state.salaryPeriod = 'MONTHLY';
      $('seg-monthly').classList.add('active');
      $('seg-daily').classList.remove('active');
      updateSalaryPreview();
    });
    $('seg-daily').addEventListener('click', () => {
      state.salaryPeriod = 'DAILY';
      $('seg-daily').classList.add('active');
      $('seg-monthly').classList.remove('active');
      updateSalaryPreview();
    });
    $('input-salary').addEventListener('input', updateSalaryPreview);

    // Zona salarial
    $('zone-general').addEventListener('click', () => {
      state.salaryZone = 'GENERAL';
      $('zone-general').classList.add('active');
      $('zone-border').classList.remove('active');
    });
    $('zone-border').addEventListener('click', () => {
      state.salaryZone = 'NORTHERN_BORDER';
      $('zone-border').classList.add('active');
      $('zone-general').classList.remove('active');
    });

    // Fechas
    $('btn-start-date').addEventListener('click', () => openDateModal('start'));
    $('btn-end-date').addEventListener('click', () => openDateModal('end'));

    $('dm-mode-fast').addEventListener('click', () => { state.modalMode = 'fast'; syncDateModalControls(); });
    $('dm-mode-cal').addEventListener('click', () => { state.modalMode = 'cal'; syncDateModalControls(); });
    $('dm-year-dec').addEventListener('click', () => {
      const d = C.parseIsoDate(state.modalDateIso);
      setModalYMD(d.getUTCFullYear() - 1, d.getUTCMonth() + 1, d.getUTCDate());
    });
    $('dm-year-inc').addEventListener('click', () => {
      const d = C.parseIsoDate(state.modalDateIso);
      setModalYMD(d.getUTCFullYear() + 1, d.getUTCMonth() + 1, d.getUTCDate());
    });
    $('dm-year').addEventListener('input', () => {
      const y = parseInt($('dm-year').value, 10);
      if (y >= 1950 && y <= 2050) {
        const d = C.parseIsoDate(state.modalDateIso);
        const day = Math.min(d.getUTCDate(), C.daysInMonth(y, d.getUTCMonth() + 1));
        state.modalDateIso = `${y}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        $('date-modal-long').textContent = fmtDateLong(state.modalDateIso);
        $('dm-day').value = day;
        $('dm-native-date').value = state.modalDateIso;
      }
    });
    $('dm-month').addEventListener('change', () => {
      const d = C.parseIsoDate(state.modalDateIso);
      setModalYMD(d.getUTCFullYear(), parseInt($('dm-month').value, 10), d.getUTCDate());
    });
    $('dm-day-dec').addEventListener('click', () => {
      state.modalDateIso = C.toIsoDate(C.addDays(C.parseIsoDate(state.modalDateIso), -1));
      syncDateModalControls();
    });
    $('dm-day-inc').addEventListener('click', () => {
      state.modalDateIso = C.toIsoDate(C.addDays(C.parseIsoDate(state.modalDateIso), 1));
      syncDateModalControls();
    });
    $('dm-day').addEventListener('input', () => {
      const day = parseInt($('dm-day').value, 10);
      const d = C.parseIsoDate(state.modalDateIso);
      const maxD = C.daysInMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
      if (day >= 1 && day <= maxD) {
        state.modalDateIso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        $('date-modal-long').textContent = fmtDateLong(state.modalDateIso);
        $('dm-native-date').value = state.modalDateIso;
      }
    });
    $('dm-native-date').addEventListener('change', () => {
      if ($('dm-native-date').value) {
        state.modalDateIso = $('dm-native-date').value;
        syncDateModalControls();
      }
    });

    $('dm-cancel').addEventListener('click', () => $('date-modal').classList.add('hidden'));
    $('dm-confirm').addEventListener('click', () => {
      if (state.modalTarget === 'start') state.startDateIso = state.modalDateIso;
      else state.endDateIso = state.modalDateIso;
      $('date-modal').classList.add('hidden');
      updateDatePreviews();
    });

    // Acordeón prestaciones superiores
    $('accordion-toggle').addEventListener('click', () => {
      const body = $('accordion-body');
      const hidden = body.classList.toggle('hidden');
      $('accordion-chevron').textContent = hidden ? '▾' : '▴';
    });

    // Reset
    $('btn-reset').addEventListener('click', () => {
      state.terminationType = 'LIQUIDACION';
      state.salaryPeriod = 'MONTHLY';
      state.salaryZone = 'GENERAL';
      state.startDateIso = defaultStartIso();
      state.endDateIso = todayIso();
      $('input-label').value = '';
      $('input-salary').value = '15000';
      $('input-pending-salary').value = '0';
      $('input-pending-vac').value = '0';
      $('input-aguinaldo').value = '15';
      $('input-prima-vac').value = '25';
      $('input-custom-vac').value = '';
      $('input-extra-daily').value = '0';
      $('input-bonuses').value = '0';
      $('toggle-isr').checked = true;
      $('seg-monthly').classList.add('active');
      $('seg-daily').classList.remove('active');
      $('zone-general').classList.add('active');
      $('zone-border').classList.remove('active');
      $('form-error').classList.add('hidden');
      renderTerminationOptions();
      updateSalaryPreview();
      updateDatePreviews();
      showToast('Valores restablecidos');
    });

    // Calcular
    $('btn-calculate').addEventListener('click', () => {
      const errEl = $('form-error');
      errEl.classList.add('hidden');
      const salary = parseFloat($('input-salary').value);
      if (isNaN(salary) || salary <= 0) {
        errEl.textContent = 'Ingresa un salario válido mayor a $0.';
        errEl.classList.remove('hidden');
        return;
      }
      if (!C.previewSeniority(state.startDateIso, state.endDateIso)) {
        errEl.textContent = 'La fecha de baja no puede ser anterior a la fecha de ingreso.';
        errEl.classList.remove('hidden');
        return;
      }

      const customVacRaw = parseInt($('input-custom-vac').value, 10);
      const input = {
        label: $('input-label').value.trim(),
        terminationType: state.terminationType,
        salaryAmount: salary,
        salaryPeriod: state.salaryPeriod,
        salaryZone: state.salaryZone,
        startDateIso: state.startDateIso,
        endDateIso: state.endDateIso,
        pendingSalaryDays: Math.max(0, parseFloat($('input-pending-salary').value) || 0),
        pendingPreviousVacationDays: Math.max(0, parseFloat($('input-pending-vac').value) || 0),
        aguinaldoDays: Math.max(15, parseFloat($('input-aguinaldo').value) || 15),
        primaVacacionalPercent: Math.max(25, parseFloat($('input-prima-vac').value) || 25),
        customAnnualVacationDays: !isNaN(customVacRaw) && customVacRaw > 0 ? customVacRaw : null,
        extraDailyIntegrableBenefits: Math.max(0, parseFloat($('input-extra-daily').value) || 0),
        pendingBonusesAmount: Math.max(0, parseFloat($('input-bonuses').value) || 0),
        includeIsrEstimate: $('toggle-isr').checked
      };

      const result = C.calculate(input);
      const saved = {
        id: String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7),
        savedAt: Date.now(),
        result
      };
      saveHistory([saved, ...state.history]);
      openResult(result);
      showToast('Cálculo guardado en el historial');
    });

    $('btn-back-result').addEventListener('click', () => switchTab(state.tab));

    $('btn-clear-history').addEventListener('click', () => {
      if (confirm(`¿Eliminar los ${state.history.length} cálculos guardados en este dispositivo?`)) {
        saveHistory([]);
        showToast('Historial limpiado');
      }
    });

    // Registrar Service Worker para modo 100% offline en iPhone
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  init();
})();
