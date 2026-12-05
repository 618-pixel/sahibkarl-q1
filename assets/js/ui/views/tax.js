import { icon, escapeHtml, toast, copyText } from '../../lib/dom.js';
import {
  calculatePayroll, grossFromNet, rateTable, lowBracketRate,
  TAX_YEARS, money
} from '../../lib/tax.js';
import { todayISO } from '../../lib/format.js';

/**
 * Vergi hesablayıcısı — Azərbaycan 2026-2028.
 * İki rejim: 1) maaşdan vergiyə, 2) xalis məbləğdən bruttoya.
 */
let ui = {
  mode: 'fromGross', // 'fromGross' | 'fromNet'
  amount: 1200,
  year: 2026,
  sector: 'private',
  employeeName: '',
  applyToPayroll: false
};

export default function renderTax(root, ctx) {
  const currency = ctx.currency || 'AZN';
  const result = ui.mode === 'fromNet'
    ? buildFromNet(ui.amount, ui.year, ui.sector)
    : calculatePayroll(ui.amount, ui.year, ui.sector);

  const rows = rateTable(ui.year, ui.sector);
  const lowRate = Math.round(lowBracketRate(ui.year, ui.sector) * 1000) / 10;

  root.innerHTML = `
    <section class="card tax-hero">
      <div class="card__body">
        <div class="tax-hero__top">
          <div>
            <h2 class="tax-hero__title">Vergi hesablayıcısı</h2>
            <p class="card__sub">Azərbaycan qanunvericiliyinə uyğun əmək haqqı vergiləri — ${ui.year} ili</p>
          </div>
          <div class="tax-hero__seal">
            ${icon('i-shield', 14)}
            <span>2026 dəyişiklikləri</span>
          </div>
        </div>

        <div class="tax-controls">
          <div class="segmented segmented--inline tax-mode" role="tablist" aria-label="Hesablama rejimi">
            <button type="button" class="segmented__btn ${ui.mode === 'fromGross' ? 'is-active' : ''}" data-tax-mode="fromGross" role="tab" aria-selected="${ui.mode === 'fromGross'}">Bruttodan</button>
            <button type="button" class="segmented__btn ${ui.mode === 'fromNet' ? 'is-active' : ''}" data-tax-mode="fromNet" role="tab" aria-selected="${ui.mode === 'fromNet'}">Xalisdan</button>
          </div>

          <div class="field tax-field">
            <label for="tax-amount">${ui.mode === 'fromNet' ? 'Ələ keçən (xalis) məbləğ' : 'Aylıq əmək haqqı (brutto)'}</label>
            <div class="tax-input-wrap">
              <input
                id="tax-amount"
                type="number"
                inputmode="decimal"
                min="0"
                step="0.01"
                value="${escapeHtml(String(ui.amount))}"
                aria-describedby="tax-amount-hint"
              />
              <span class="tax-input-wrap__suffix">${escapeHtml(currency === 'AZN' ? '₼' : currency)}</span>
            </div>
            <p class="field__hint" id="tax-amount-hint">${ui.mode === 'fromNet' ? 'İşçinin ələ keçən məbləği — brutto avtomatik tapılır' : 'Vergidən əvvəl hesablanmış məbləğ'}</p>
          </div>

          <div class="tax-selects">
            <div class="field">
              <label for="tax-year">İl</label>
              <div class="field__control select-wrap">
                <select id="tax-year">
                  ${TAX_YEARS.map((y) => `<option value="${y}"${y === ui.year ? ' selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="tax-sector">Sektor</label>
              <div class="field__control select-wrap">
                <select id="tax-sector">
                  <option value="private"${ui.sector === 'private' ? ' selected' : ''}>Qeyri-neft/qaz özəl</option>
                  <option value="public"${ui.sector === 'public' ? ' selected' : ''}>Dövlət</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div class="tax-quick">
          <span class="tiny muted">Sürətli:</span>
          ${[400, 800, 1200, 2500, 5000, 9000].map((v) => `
            <button type="button" class="chip" data-tax-quick="${v}">${v} ₼</button>
          `).join('')}
        </div>
      </div>
    </section>

    <div class="tax-result" id="tax-result">${renderResult(result, ui, currency, lowRate)}</div>

    <div class="grid grid--2 tax-explain">
      <section class="card">
        <div class="card__head">
          <div>
            <h3 class="card__title">Tətbiq olunan dərəcələr</h3>
            <p class="card__sub">${ui.year} · ${ui.sector === 'public' ? 'Dövlət sektoru' : 'Özəl sektor'}</p>
          </div>
        </div>
        <div class="card__body card__body--flush">
          <div class="table-wrap">
            <table class="data tax-rates">
              <thead>
                <tr><th>Aylıq gəlir</th><th class="num">Dərəcə</th><th>Qeyd</th></tr>
              </thead>
              <tbody>
                ${rows.map((r) => `
                  <tr>
                    <td data-label="Aylıq gəlir">${r.from} ₼${r.to === null ? '-dən yuxarı' : ` – ${r.to} ₼`}</td>
                    <td class="num" data-label="Dərəcə"><strong>${escapeHtml(r.rate)}</strong></td>
                    <td data-label="Qeyd"><span class="tiny muted">${escapeHtml(r.note)}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card__foot">
          <p class="tiny muted" style="line-height:1.6">
            Gəlir vergisi ilə yanaşı işçidən <strong>DSMF 3%/10%</strong>, <strong>işsizlik 0.5%</strong> və
            <strong>İTS 2%/0.5%</strong> tutulur. İşəgötürən əlavə olaraq DSMF, işsizlik və İTS ödəyir.
          </p>
        </div>
      </section>

      <section class="card">
        <div class="card__head">
          <div>
            <h3 class="card__title">Hesablaşmanı biznesə tətbiq et</h3>
            <p class="card__sub">Vergi ilə maaş cədvəli</p>
          </div>
        </div>
        <div class="card__body">
          <div class="banner" style="margin-bottom:12px">
            ${icon('i-info', 16)}
            <span>
              <strong>Nə üçün lazımdır?</strong>
              Əməkhaqqı cədvəlində işçilər üzrə vergi tutulmasını görmək üçün bu rejimi aktiv edin.
              Bu, yalnız görünüşdür — bazada heç nə dəyişmir.
            </span>
          </div>

          <label class="checkbox" style="margin-bottom:12px">
            <input type="checkbox" id="tax-apply" ${ui.applyToPayroll ? 'checked' : ''} />
            <span>Əməkhaqqı cədvəlində vergi sütunlarını göstər</span>
          </label>

          <div class="field">
            <label for="tax-emp-name">İşçi adı (istəyə bağlı)</label>
            <div class="field__control">
              <input id="tax-emp-name" type="text" placeholder="Məsələn: Nigar Əliyeva" value="${escapeHtml(ui.employeeName)}" />
            </div>
          </div>

          <div class="row" style="gap:7px;margin-top:12px;flex-wrap:wrap">
            <button class="btn btn--ghost btn--sm" type="button" id="tax-copy">${icon('i-copy', 13)} Nəticəni kopyala</button>
            <button class="btn btn--ghost btn--sm" type="button" id="tax-print">${icon('i-print', 13)} Çap</button>
          </div>
        </div>
      </section>
    </div>

    <p class="tiny muted tax-disclaimer">
      Qeyd: hesablamalar Vergi Məcəlləsinin 2026-cı il yanvarın 1-dən qüvvədə olan dərəcələrinə əsaslanır.
      Fərdi hallar (müddətli müqavilə, əlillik, veteran statusu və s.) üçün mühasibə müraciət edin.
      Son yenilənmə: ${escapeHtml(todayISO())}.
    </p>
  `;

  bind(root, ctx, currency);
}

function buildFromNet(targetNet, year, sector) {
  const gross = grossFromNet(targetNet, year, sector);
  return calculatePayroll(gross, year, sector);
}

function renderResult(r, state, currency, lowRate) {
  const isFromNet = state.mode === 'fromNet';

  return `
    <div class="tax-cards">
      <article class="tax-stat tax-stat--net">
        <span class="tax-stat__label">Ələ keçən (net)</span>
        <strong class="tax-stat__value">${money(r.net, currency)}</strong>
        <span class="tax-stat__hint">${isFromNet ? 'Hədəf məbləğ' : 'İşçinin aldığı pul'}</span>
      </article>

      <article class="tax-stat tax-stat--gross">
        <span class="tax-stat__label">Brutto (hesablanmış)</span>
        <strong class="tax-stat__value">${money(r.gross, currency)}</strong>
        <span class="tax-stat__hint">Vergidən əvvəl</span>
      </article>

      <article class="tax-stat tax-stat--tax">
        <span class="tax-stat__label">İşçidən tutulan</span>
        <strong class="tax-stat__value">${money(r.employeeDeductions, currency)}</strong>
        <span class="tax-stat__hint">Effektiv ${r.effectiveRate.toFixed(1)}%</span>
      </article>

      <article class="tax-stat tax-stat--cost">
        <span class="tax-stat__label">İşəgötürənə xərci</span>
        <strong class="tax-stat__value">${money(r.employerCost, currency)}</strong>
        <span class="tax-stat__hint">+${r.totalCostRate.toFixed(1)}% yük</span>
      </article>
    </div>

    <section class="card tax-break">
      <div class="card__head">
        <div>
          <h3 class="card__title">Detallı hesablaşma</h3>
          <p class="card__sub">${r.year} · ${r.sector === 'public' ? 'Dövlət sektoru' : 'Özəl sektor'} · 2500 ₼-dək dərəcə: ${lowRate}%</p>
        </div>
      </div>
      <div class="card__body card__body--flush">
        <div class="breakdown">
          <div class="breakdown__row breakdown__row--head">
            <span>Göstərici</span>
            <span class="num">İşçi</span>
            <span class="num">İşəgötürən</span>
          </div>
          <div class="breakdown__row">
            <span>Hesablanmış əmək haqqı</span>
            <span class="num">${money(r.gross, currency)}</span>
            <span class="num">${money(r.gross, currency)}</span>
          </div>
          <div class="breakdown__row">
            <span>Gəlir vergisi (FŞGV)</span>
            <span class="num breakdown__minus">−${money(r.incomeTax, currency)}</span>
            <span class="num muted">—</span>
          </div>
          <div class="breakdown__row">
            <span>DSMF (sosial sığorta)</span>
            <span class="num breakdown__minus">−${money(r.socialEmployee, currency)}</span>
            <span class="num breakdown__plus">+${money(r.socialEmployer, currency)}</span>
          </div>
          <div class="breakdown__row">
            <span>İşsizlikdən sığorta (0.5%)</span>
            <span class="num breakdown__minus">−${money(r.unemploymentEmployee, currency)}</span>
            <span class="num breakdown__plus">+${money(r.unemploymentEmployer, currency)}</span>
          </div>
          <div class="breakdown__row">
            <span>İcbari tibbi sığorta (İTS)</span>
            <span class="num breakdown__minus">−${money(r.medicalEmployee, currency)}</span>
            <span class="num breakdown__plus">+${money(r.medicalEmployer, currency)}</span>
          </div>
          <div class="breakdown__row breakdown__row--total">
            <span>Cəmi</span>
            <span class="num">${money(r.net, currency)}</span>
            <span class="num">${money(r.employerCost, currency)}</span>
          </div>
        </div>

        <div class="tax-bars">
          <div class="tax-bar">
            <span class="tax-bar__label">Net əmək haqqı</span>
            <span class="tax-bar__track"><span class="tax-bar__fill tax-bar__fill--net" style="width:${r.gross > 0 ? (r.net / r.gross) * 100 : 0}%"></span></span>
            <span class="tax-bar__val">${r.gross > 0 ? Math.round((r.net / r.gross) * 100) : 0}%</span>
          </div>
          <div class="tax-bar">
            <span class="tax-bar__label">Vergi və sığorta</span>
            <span class="tax-bar__track"><span class="tax-bar__fill tax-bar__fill--tax" style="width:${r.gross > 0 ? (r.employeeDeductions / r.gross) * 100 : 0}%"></span></span>
            <span class="tax-bar__val">${r.gross > 0 ? Math.round((r.employeeDeductions / r.gross) * 100) : 0}%</span>
          </div>
        </div>

        <p class="tiny muted" style="padding:0 13px 13px;line-height:1.6">
          Ümumi dövlətə ödəniş (işçi + işəgötürən): <strong>${money(r.totalTax, currency)}</strong>
        </p>
      </div>
    </section>
  `;
}

function bind(root, ctx, currency) {
  const amountInput = root.querySelector('#tax-amount');

  const update = () => {
    const result = ui.mode === 'fromNet'
      ? buildFromNet(ui.amount, ui.year, ui.sector)
      : calculatePayroll(ui.amount, ui.year, ui.sector);

    const lowRate = Math.round(lowBracketRate(ui.year, ui.sector) * 1000) / 10;
    const box = root.querySelector('#tax-result');
    if (box) box.innerHTML = renderResult(result, ui, currency, lowRate);
  };

  root.querySelectorAll('[data-tax-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.mode = btn.dataset.taxMode;
      renderTax(root, ctx);
    });
  });

  let debounce = null;
  amountInput?.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const n = Number(amountInput.value);
      ui.amount = Number.isFinite(n) && n >= 0 ? n : 0;
      update();
    }, 130);
  });

  root.querySelectorAll('[data-tax-quick]').forEach((b) => {
    b.addEventListener('click', () => {
      const v = Number(b.dataset.taxQuick);
      ui.amount = v;
      if (amountInput) amountInput.value = String(v);
      update();
    });
  });

  root.querySelector('#tax-year')?.addEventListener('change', (e) => {
    ui.year = Number(e.target.value) || 2026;
    renderTax(root, ctx);
  });

  root.querySelector('#tax-sector')?.addEventListener('change', (e) => {
    ui.sector = e.target.value === 'public' ? 'public' : 'private';
    renderTax(root, ctx);
  });

  root.querySelector('#tax-apply')?.addEventListener('change', (e) => {
    ctx.setTaxMode?.(e.target.checked);
    if (e.target.checked) {
      toast('Əməkhaqqı cədvəlində vergi sütunları göstərilir.', 'info', 3600);
    } else {
      toast('Vergi sütunları gizlədildi.', 'info', 2800);
    }
  });

  root.querySelector('#tax-emp-name')?.addEventListener('input', (e) => {
    ui.employeeName = e.target.value;
  });

  root.querySelector('#tax-copy')?.addEventListener('click', async () => {
    const r = ui.mode === 'fromNet'
      ? buildFromNet(ui.amount, ui.year, ui.sector)
      : calculatePayroll(ui.amount, ui.year, ui.sector);

    const lines = [
      `Vergi hesablaşması — ${ui.year}, ${ui.sector === 'public' ? 'dövlət' : 'özəl'} sektor`,
      ui.employeeName ? `İşçi: ${ui.employeeName}` : '',
      `Brutto: ${r.gross.toFixed(2)}`,
      `Gəlir vergisi: ${r.incomeTax.toFixed(2)}`,
      `DSMF (işçi): ${r.socialEmployee.toFixed(2)}`,
      `İşsizlik (işçi): ${r.unemploymentEmployee.toFixed(2)}`,
      `İTS (işçi): ${r.medicalEmployee.toFixed(2)}`,
      `Cəmi tutulma: ${r.employeeDeductions.toFixed(2)}`,
      `Net: ${r.net.toFixed(2)}`,
      `İşəgötürən xərci: ${r.employerCost.toFixed(2)}`
    ].filter(Boolean);

    const ok = await copyText(lines.join('\n'));
    toast(ok ? 'Nəticə kopyalandı.' : 'Kopyalamaq mümkün olmadı.', ok ? 'ok' : 'error');
  });

  root.querySelector('#tax-print')?.addEventListener('click', () => window.print());
}

export function getTaxUi() {
  return { ...ui };
}

export function setTaxApply(value) {
  ui.applyToPayroll = !!value;
}
