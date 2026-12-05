/**
 * Azərbaycan əmək haqqı vergi hesablamaları.
 *
 * Mənbə: Vergi Məcəlləsi + 2026-cı ildən qüvvəyə minən dəyişikliklər
 * (qeyri-neft/qaz özəl sektor üçün mərhələli gəlir vergisi, DSMF və İTS yenilikləri).
 *
 *  GƏLİR VERGİSİ (FŞGV)
 *    2026:  200 ₼-dək azad; 2500 ₼-dək 3%; 2500–8000 ₼ 10%; 8000 ₼-dən yuxarı 14%
 *    2027:  eyni, amma 2500 ₼-dək 5%
 *    2028:  eyni, amma 2500 ₼-dək 7%
 *    Dövlət sektoru: 2500 ₼-dək 14%, 2500 ₼-dən yuxarı 25% (200 ₼ güzəşt qüvvədə)
 *
 *  DSMF (sosial sığorta) — qeyri-neft/qaz özəl sektor
 *    İşçi:    200 ₼-dək 3%, 200 ₼-dən yuxarı 10%
 *    İşəgötürən: 200 ₼-dək 22%, 200–8000 ₼ 15%, 8000 ₼-dən yuxarı 11%
 *    Dövlət sektoru: işçi 3%, işəgötürən 22% (tam məbləğdən)
 *
 *  İşsizlikdən sığorta: işçi 0.5%, işəgötürən 0.5%
 *
 *  İcbari tibbi sığorta (İTS)
 *    Özəl: 2500 ₼-dək 2%, 2500 ₼-dən yuxarı hissə 0.5%
 *    Dövlət: 8000 ₼-dək 2%, 8000 ₼-dən yuxarı hissə 0.5%
 */

export const TAX_SECTORS = {
  private: { id: 'private', label: 'Qeyri-neft/qaz özəl sektor' },
  public: { id: 'public', label: 'Dövlət sektoru' }
};

export const TAX_YEARS = [2026, 2027, 2028];

export const MIN_WAGE_2026 = 250; // minimum aylıq əmək haqqı (məlumat üçün)

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

/** Gəlir vergisi dərəcəsi — 2500 ₼-dək olan dilim üçün (il üzrə mərhələli). */
export function lowBracketRate(year, sector) {
  if (sector === 'public') return 0.14;
  const y = Number(year) || 2026;
  if (y >= 2028) return 0.07;
  if (y === 2027) return 0.05;
  return 0.03;
}

/**
 * Fiziki şəxslərin gəlir vergisi.
 * @param {number} gross Aylıq hesablanmış əmək haqqı
 * @param {number} year  2026 | 2027 | 2028
 * @param {string} sector 'private' | 'public'
 */
export function incomeTax(gross, year = 2026, sector = 'private') {
  const g = Math.max(0, Number(gross) || 0);
  if (g <= 200) return 0;

  // Dövlət sektoru: 200 ₼ güzəşt, sonra 2500 ₼-dək 14%, yuxarısı 25%
  if (sector === 'public') {
    if (g <= 2500) return round2((g - 200) * 0.14);
    return round2(2500 * 0.14 + (g - 2500) * 0.25);
  }

  // Özəl sektor (qeyri-neft/qaz): dilimlər brutto məbləğə görə hesablanır.
  //   200 ₼-dək            → 0
  //   200 – 2500 ₼         → (brutto − 200) × dərəcə   (2026: 3%)
  //   2500 – 8000 ₼        → 2500×dərəcə + (brutto − 2500) × 10%
  //   8000 ₼-dən yuxarı    → 2500×dərəcə + 5500×10% + (brutto − 8000) × 14%
  const rate = lowBracketRate(year, sector);

  if (g <= 2500) return round2((g - 200) * rate);

  const firstBand = 2500 * rate;
  if (g <= 8000) return round2(firstBand + (g - 2500) * 0.10);

  return round2(firstBand + 5500 * 0.10 + (g - 8000) * 0.14);
}

/** İşçinin DSMF (sosial sığorta) tutulması. */
export function employeeSocial(gross, sector = 'private') {
  const g = Math.max(0, Number(gross) || 0);
  if (g === 0) return 0;
  if (sector === 'public') return round2(g * 0.03);

  if (g <= 200) return round2(g * 0.03);
  return round2(200 * 0.03 + (g - 200) * 0.10);
}

/** İşəgötürənin DSMF ödənişi. */
export function employerSocial(gross, sector = 'private') {
  const g = Math.max(0, Number(gross) || 0);
  if (g === 0) return 0;
  if (sector === 'public') return round2(g * 0.22);

  if (g <= 200) return round2(g * 0.22);
  if (g <= 8000) return round2(200 * 0.22 + (g - 200) * 0.15);

  const upTo8000 = 200 * 0.22 + 7800 * 0.15;
  return round2(upTo8000 + (g - 8000) * 0.11);
}

/** İşsizlikdən sığorta — işçi və işəgötürən hər ikisi 0.5%. */
export function unemployment(gross) {
  return round2(Math.max(0, Number(gross) || 0) * 0.005);
}

/** İcbari tibbi sığorta (işçi və işəgötürən bərabər). */
export function medicalInsurance(gross, sector = 'private') {
  const g = Math.max(0, Number(gross) || 0);
  const limit = sector === 'public' ? 8000 : 2500;
  if (g <= limit) return round2(g * 0.02);
  return round2(limit * 0.02 + (g - limit) * 0.005);
}

/**
 * Tam hesablaşma.
 */
export function calculatePayroll(gross, year = 2026, sector = 'private') {
  const g = Math.max(0, Number(gross) || 0);

  const pit = incomeTax(g, year, sector);
  const socialEmployee = employeeSocial(g, sector);
  const socialEmployer = employerSocial(g, sector);
  const unemp = unemployment(g);
  const medical = medicalInsurance(g, sector);

  const employeeDeductions = round2(pit + socialEmployee + unemp + medical);
  const net = round2(g - employeeDeductions);

  const employerCost = round2(g + socialEmployer + unemp + medical);
  const totalTax = round2(pit + socialEmployee + socialEmployer + unemp * 2 + medical * 2);

  return {
    gross: round2(g),
    year: Number(year),
    sector,
    incomeTax: pit,
    socialEmployee,
    socialEmployer,
    unemploymentEmployee: unemp,
    unemploymentEmployer: unemp,
    medicalEmployee: medical,
    medicalEmployer: medical,
    employeeDeductions,
    net,
    employerCost,
    totalTax,
    effectiveRate: g > 0 ? round2((employeeDeductions / g) * 100) : 0,
    totalCostRate: g > 0 ? round2(((employerCost - g) / g) * 100) : 0
  };
}

/**
 * Əks hesablama: xalis (ələ keçən) məbləğdən brutto tapmaq.
 * Sadə ikili axtarış — dəqiq nəticə (0.01 ₼ dəqiqliklə).
 */
export function grossFromNet(targetNet, year = 2026, sector = 'private') {
  const target = Math.max(0, Number(targetNet) || 0);
  if (target === 0) return 0;

  let lo = target;
  let hi = target * 3 + 1000;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const net = calculatePayroll(mid, year, sector).net;
    if (net < target) lo = mid;
    else hi = mid;
  }
  return round2((lo + hi) / 2);
}

/** Vergi dərəcələrinin cədvəli (UI üçün izah). */
export function rateTable(year = 2026, sector = 'private') {
  const rate = lowBracketRate(year, sector);
  const pct = (v) => `${round2(v * 100)}%`;

  if (sector === 'public') {
    return [
      { from: 0, to: 200, rate: '0%', note: '200 ₼ güzəşt' },
      { from: 200, to: 2500, rate: pct(0.14), note: 'Gəlir vergisi' },
      { from: 2500, to: null, rate: pct(0.25), note: 'Gəlir vergisi' }
    ];
  }

  return [
    { from: 0, to: 200, rate: '0%', note: '200 ₼ güzəşt' },
    { from: 200, to: 2500, rate: pct(rate), note: `${year} ili üçün dərəcə` },
    { from: 2500, to: 8000, rate: '10%', note: 'Gəlir vergisi' },
    { from: 8000, to: null, rate: '14%', note: 'Gəlir vergisi' }
  ];
}

export function money(value, currency = 'AZN') {
  const sym = { AZN: '₼', USD: '$', EUR: '€', TRY: '₺', RUB: '₽' }[currency] || currency || '';
  const n = Number(value) || 0;
  let formatted;
  try {
    formatted = new Intl.NumberFormat('az-AZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    formatted = n.toFixed(2);
  }
  return `${formatted} ${sym}`;
}
