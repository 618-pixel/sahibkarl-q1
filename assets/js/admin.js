/**
 * RahatHesab — Admin panel (ayrıca səhifə).
 *
 * Təhlükəsizlik modeli:
 *  • Bütün məlumat əməliyyatları Supabase RPC-ləri ilə gedir (SECURITY DEFINER).
 *  • Frontend yalnız admin tokenini saxlayır (sessionStorage), şifrə saxlanmır.
 *  • Admin cədvəlləri RLS ilə bağlıdır — birbaşa oxuna bilməz.
 */

const env = window.__RAHATHESAB_ENV__ || {};
const SUPABASE_URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = String(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '').trim();

const TOKEN_KEY = 'rahathesab.admin.token';
const USER_KEY = 'rahathesab.admin.user';

const STATUS_LABELS = {
  active: 'Aktiv',
  suspended: 'Dayandırılıb',
  closed: 'Bağlanıb'
};

let sb = null;
let token = null;
let adminName = '';
let businesses = [];
let users = [];
let stats = null;
let statusFilter = '';
let searchTerm = '';
let busy = false;

/* ------------------------------------------------------------------ utils */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];

function num(value, digits = 0) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  try {
    return new Intl.NumberFormat('az-AZ', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(n);
  } catch {
    return n.toFixed(digits);
  }
}

function money(value, currency = 'AZN') {
  const sym = { AZN: '₼', USD: '$', EUR: '€', TRY: '₺', RUB: '₽' }[currency] || currency || '';
  return `${num(value, 2)} ${sym}`;
}

function dateShort(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function dateTimeShort(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())} ${AZ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function setMsg(el, text, kind = 'error') {
  if (!el) return;
  if (!text) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.className = `a-msg${kind === 'ok' ? ' a-msg--ok' : kind === 'info' ? ' a-msg--info' : ''}`;
  el.textContent = text;
  el.hidden = false;
}

function loginErrorText(code) {
  const key = String(code || '');
  if (key === 'ADMIN_BAD_CREDENTIALS') return 'İstifadəçi adı və ya şifrə yanlışdır.';
  if (key === 'ADMIN_TOO_MANY_ATTEMPTS') return 'Çox sayda uğursuz cəhd. 10 dəqiqə sonra yenidən yoxlayın.';
  return 'Giriş alınmadı. Yenidən cəhd edin.';
}

function rpcErrorText(err) {
  const raw = String(err?.message || err?.details || err || '');
  if (/ADMIN_BAD_CREDENTIALS/.test(raw)) return 'İstifadəçi adı və ya şifrə yanlışdır.';
  if (/ADMIN_TOO_MANY_ATTEMPTS/.test(raw)) return 'Çox sayda uğursuz cəhd. 10 dəqiqə sonra yenidən yoxlayın.';
  if (/ADMIN_SESSION_EXPIRED|ADMIN_NOT_AUTHENTICATED/.test(raw)) return 'Sessiyanın vaxtı bitdi. Yenidən daxil olun.';
  if (/BUSINESS_NOT_FOUND/.test(raw)) return 'Biznes tapılmadı. Səhifəni yeniləyin.';
  if (/Could not find the function|42883|PGRST202/.test(raw)) {
    return 'Admin funksiyaları bazada quraşdırılmayıb. supabase/admin.sql faylını SQL Editor-də işə salın.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw)) return 'Şəbəkə xətası. İnternet bağlantısını yoxlayın.';
  return raw || 'Xəta baş verdi.';
}

/* --------------------------------------------------------------- supabase */

function getClient() {
  if (sb) return sb;
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase konfiqurasiyası tapılmadı (config.js).');
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    throw new Error('supabase-js kitabxanası yüklənmədi.');
  }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  return sb;
}

async function rpc(name, args = {}) {
  const client = getClient();
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}

async function adminRpc(name, args = {}) {
  try {
    return await rpc(name, { p_token: token, ...args });
  } catch (err) {
    if (/ADMIN_SESSION_EXPIRED|ADMIN_NOT_AUTHENTICATED/.test(String(err?.message || ''))) {
      clearSession();
      showLogin('Sessiyanın vaxtı bitdi. Yenidən daxil olun.');
      throw new Error('ADMIN_SESSION_EXPIRED');
    }
    throw err;
  }
}

/* ---------------------------------------------------------------- session */

function readSession() {
  try {
    const t = sessionStorage.getItem(TOKEN_KEY);
    const u = sessionStorage.getItem(USER_KEY);
    if (t && /^[0-9a-fA-F-]{36}$/.test(t)) {
      token = t;
      adminName = u || 'admin';
      return true;
    }
  } catch {
    /* sessionStorage bağlıdır */
  }
  return false;
}

function saveSession(newToken, username) {
  token = newToken;
  adminName = username || 'admin';
  try {
    sessionStorage.setItem(TOKEN_KEY, newToken);
    sessionStorage.setItem(USER_KEY, adminName);
  } catch {
    /* sessionStorage bağlıdır — sessiya yalnız bu səhifədə qalır */
  }
}

function clearSession() {
  token = null;
  adminName = '';
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  } catch {
    /* yaddaş bağlıdır */
  }
}

/* ------------------------------------------------------------ views state */

function showLogin(message = '') {
  $('#admin-app').hidden = true;
  $('#admin-login').hidden = false;
  $('#admin-modal-root').hidden = true;
  $('#admin-modal-root').innerHTML = '';
  document.title = 'Admin panel — RahatHesab';
  setMsg($('#admin-login-msg'), message, 'error');
  setTimeout(() => $('#admin-username')?.focus({ preventScroll: true }), 60);
}

function showApp() {
  $('#admin-login').hidden = true;
  $('#admin-app').hidden = false;
  $('#admin-username-label').textContent = adminName;
  $('#admin-avatar').textContent = initials(adminName);
  document.title = 'Admin panel — RahatHesab';
}

/* ------------------------------------------------------------------ login */

async function handleLogin(event) {
  event.preventDefault();

  const btn = $('#admin-login-submit');
  const msg = $('#admin-login-msg');
  const username = String($('#admin-username').value || '').trim();
  const password = String($('#admin-password').value || '');

  setMsg(msg, '');

  if (username.length < 3) return setMsg(msg, 'İstifadəçi adını daxil edin.');
  if (!password) return setMsg(msg, 'Şifrəni daxil edin.');

  btn.disabled = true;
  btn.textContent = 'Yoxlanılır…';

  try {
    const res = await rpc('admin_login', { p_username: username, p_password: password });

    // admin_login xətanı exception ilə deyil, { ok, error } JSON-u ilə qaytarır.
    if (res && res.ok === false) {
      setMsg(msg, loginErrorText(res.error));
      return;
    }
    if (!res || !res.token) {
      setMsg(msg, 'Giriş alınmadı. Yenidən cəhd edin.');
      return;
    }

    saveSession(res.token, res.username);
    $('#admin-password').value = '';
    showApp();
    await loadAll();
  } catch (err) {
    setMsg(msg, rpcErrorText(err));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Daxil ol';
  }
}

async function handleLogout() {
  const current = token;
  clearSession();
  showLogin('Hesabdan çıxdınız.');
  if (current) {
    try {
      await rpc('admin_logout', { p_token: current });
    } catch {
      /* token artıq silinmiş ola bilər */
    }
  }
}

/* ------------------------------------------------------------------- data */

async function loadAll(options = {}) {
  if (busy) return;
  busy = true;
  const refreshBtn = $('#admin-refresh');
  if (refreshBtn) refreshBtn.disabled = true;

  try {
    const [statsData, bizData, userData, auditData] = await Promise.all([
      adminRpc('admin_stats'),
      adminRpc('admin_list_businesses'),
      adminRpc('admin_list_users'),
      adminRpc('admin_audit_log', { p_limit: 40 })
    ]);

    stats = statsData || null;
    businesses = Array.isArray(bizData) ? bizData : [];
    users = Array.isArray(userData) ? userData : [];

    renderStats();
    renderBusinesses();
    renderUsers();
    renderAudit(Array.isArray(auditData) ? auditData : []);

    if (options.toast) window.__adminToast?.('Məlumatlar yeniləndi.');
  } catch (err) {
    if (String(err?.message || '') !== 'ADMIN_SESSION_EXPIRED') {
      window.__adminToast?.(rpcErrorText(err), 'error');
    }
  } finally {
    busy = false;
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

function renderStats() {
  const s = stats || {};
  const cards = [
    { label: 'Biznes', value: num(s.businesses), hint: `${num(s.active)} aktiv`, cls: 'a-kpi--brand' },
    { label: 'Dayandırılıb', value: num(s.suspended), hint: 'Ödəniş gözləyən', cls: 'a-kpi--warn' },
    { label: 'Bağlanıb', value: num(s.closed), hint: 'Bloklanmış hesab', cls: 'a-kpi--danger' },
    { label: 'İstifadəçi', value: num(s.users), hint: `${num(s.employees)} işçi kartı` },
    { label: 'Ödənişlər', value: num(s.payments), hint: money(s.paymentsTotal || 0) },
    { label: 'Davamiyyət', value: num(s.worklogs), hint: `${num(s.notes)} qeyd` }
  ];

  $('#admin-kpis').innerHTML = cards
    .map(
      (c) => `
      <div class="a-kpi ${c.cls || ''}">
        <div class="a-kpi__label">${esc(c.label)}</div>
        <div class="a-kpi__value">${esc(c.value)}</div>
        <div class="a-kpi__hint">${esc(c.hint)}</div>
      </div>`
    )
    .join('');

  $('#admin-stats-at').textContent = s.generated_at ? `Son yenilənmə: ${dateTimeShort(s.generated_at)}` : '—';
}

function statusBadge(status) {
  const key = STATUS_LABELS[status] ? status : 'active';
  return `<span class="a-badge a-badge--${key}">${esc(STATUS_LABELS[key])}</span>`;
}

function filteredBusinesses() {
  const term = searchTerm.trim().toLowerCase();
  return businesses.filter((b) => {
    if (statusFilter && (b.status || 'active') !== statusFilter) return false;
    if (!term) return true;
    const hay = [b.name, b.legal_name, b.owner_name, b.owner_email, b.email, b.phone]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(term);
  });
}

function renderBusinesses() {
  const body = $('#admin-biz-body');
  const empty = $('#admin-biz-empty');
  const list = filteredBusinesses();

  $('#admin-biz-count').textContent = `${businesses.length} biznes`;
  $('#admin-search-count').textContent = searchTerm || statusFilter ? `${list.length} nəticə` : '';

  if (!list.length) {
    body.innerHTML = '';
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  body.innerHTML = list
    .map((b) => {
      const status = b.status || 'active';
      return `
        <tr data-biz="${esc(b.id)}">
          <td>
            <div class="a-cell-name">
              <span class="a-cell-name__avatar" aria-hidden="true">${esc(initials(b.name))}</span>
              <span class="a-cell-name__text">
                <strong>${esc(b.name || '—')}</strong>
                <small>${esc(b.legal_name || (b.currency || 'AZN'))}</small>
              </span>
            </div>
          </td>
          <td>
            <div class="a-cell-name__text">
              <strong>${esc(b.owner_name || '—')}</strong>
              <small>${esc(b.owner_email || '—')}</small>
            </div>
          </td>
          <td class="num">${num(b.employee_count)}</td>
          <td class="num">${money(b.payment_total || 0, b.currency)}</td>
          <td>${statusBadge(status)}</td>
          <td>
            <div class="a-row-actions">
              <button class="a-mini" type="button" title="Detallar" aria-label="Detallar" data-act="view" data-id="${esc(b.id)}">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M2.8 12S6.2 6.3 12 6.3 21.2 12 21.2 12 17.8 17.7 12 17.7 2.8 12 2.8 12Z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
              </button>
              ${
                status === 'active'
                  ? `<button class="a-mini" type="button" title="Dayandır" aria-label="Dayandır" data-act="suspend" data-id="${esc(b.id)}">
                       <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="6.5" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/><rect x="13.5" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/></svg>
                     </button>`
                  : `<button class="a-mini" type="button" title="Aktiv et" aria-label="Aktiv et" data-act="activate" data-id="${esc(b.id)}">
                       <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M8 5.2 19 12 8 18.8V5.2Z" fill="currentColor"/></svg>
                     </button>`
              }
              ${
                status !== 'closed'
                  ? `<button class="a-mini" type="button" title="Bağla" aria-label="Bağla" data-act="close" data-id="${esc(b.id)}">
                       <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.6 6.6l10.8 10.8" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
                     </button>`
                  : ''
              }
              <button class="a-mini a-mini--danger" type="button" title="Sil" aria-label="Sil" data-act="delete" data-id="${esc(b.id)}">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 7h14M9.4 7V5.5c0-.8.6-1.4 1.4-1.4h2.4c.8 0 1.4.6 1.4 1.4V7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.6 7l.85 11.6c.06.78.7 1.4 1.5 1.4h6.1c.8 0 1.44-.62 1.5-1.4L17.4 7" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
    })
    .join('');

  body.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => handleBusinessAction(btn.dataset.act, btn.dataset.id));
  });
}

function renderUsers() {
  const body = $('#admin-users-body');
  $('#admin-users-count').textContent = `${users.length} istifadəçi`;

  if (!users.length) {
    body.innerHTML = '<tr><td colspan="5"><div class="a-empty"><strong>İstifadəçi yoxdur</strong>Hələ heç kim qeydiyyatdan keçməyib.</div></td></tr>';
    return;
  }

  body.innerHTML = users
    .map(
      (u) => `
      <tr>
        <td>
          <div class="a-cell-name">
            <span class="a-cell-name__avatar" aria-hidden="true">${esc(initials(u.full_name || u.email))}</span>
            <span class="a-cell-name__text"><strong>${esc(u.full_name || 'Ad göstərilməyib')}</strong></span>
          </div>
        </td>
        <td>${esc(u.email || '—')}</td>
        <td class="num">${num(u.owned_count)}</td>
        <td class="num">${num(u.membership_count)}</td>
        <td>${esc(dateShort(u.created_at))}</td>
      </tr>`
    )
    .join('');
}

function renderAudit(rows) {
  const box = $('#admin-audit');
  if (!rows.length) {
    box.innerHTML = '<div class="a-empty" style="padding:22px 6px"><strong>Jurnal boşdur</strong>Admin əməliyyatları burada görünəcək.</div>';
    return;
  }

  const ACTION_LABELS = {
    login: 'Giriş',
    business_status: 'Status dəyişdi',
    business_delete: 'Biznes silindi'
  };

  box.innerHTML = rows
    .map(
      (r) => `
      <div class="a-list__row">
        <div class="a-list__main">
          <strong>${esc(ACTION_LABELS[r.action] || r.action)}</strong>
          <small>${esc(r.detail || '—')}</small>
        </div>
        <div style="text-align:right;flex:none">
          <div class="a-badge a-badge--neutral">${esc(r.username || 'admin')}</div>
          <small style="display:block;font-size:10.5px;color:var(--a-ink-4);margin-top:3px">${esc(dateTimeShort(r.created_at))}</small>
        </div>
      </div>`
    )
    .join('');
}

/* ---------------------------------------------------------------- actions */

async function handleBusinessAction(action, id) {
  const biz = businesses.find((b) => b.id === id);
  if (!biz) return;

  if (action === 'view') return openBusinessDetail(biz);

  if (action === 'suspend') {
    const ok = await confirmBox({
      title: 'Biznesi dayandır',
      message: `«${biz.name}» dayandırılacaq. Sahibkar və işçilər məlumatları görəcək, amma yeni yazılış edə bilməyəcək. Ödəniş problemli müştərilər üçün nəzərdə tutulub.`,
      confirmText: 'Dayandır',
      tone: 'warn'
    });
    if (!ok) return;
    return changeStatus(id, 'suspended', 'Biznes dayandırıldı.');
  }

  if (action === 'activate') {
    const ok = await confirmBox({
      title: 'Aktiv et',
      message: `«${biz.name}» yenidən aktiv olacaq və bütün funksiyalar açılacaq.`,
      confirmText: 'Aktiv et',
      tone: 'ok'
    });
    if (!ok) return;
    return changeStatus(id, 'active', 'Biznes aktiv edildi.');
  }

  if (action === 'close') {
    const ok = await confirmBox({
      title: 'Biznesi bağla',
      message: `«${biz.name}» bağlanacaq. İstifadəçilər məlumatları yalnız oxuya biləcək, heç bir dəyişiklik edə bilməyəcək. Bu, ödəniş etməyən hesablar üçün ən sərt bloklamadır.`,
      confirmText: 'Bağla',
      tone: 'danger'
    });
    if (!ok) return;
    return changeStatus(id, 'closed', 'Biznes bağlandı.');
  }

  if (action === 'delete') {
    const ok = await confirmBox({
      title: 'Biznesi həmişəlik sil',
      message: `«${biz.name}» və ona aid bütün işçilər, ödənişlər, davamiyyət, məzuniyyət və qeydlər silinəcək. Bu əməliyyat GERİ QAYTARILA BİLMƏZ. Davam edin?`,
      confirmText: 'Bəli, həmişəlik sil',
      tone: 'danger'
    });
    if (!ok) return;

    try {
      await adminRpc('admin_delete_business', { p_business_id: id });
      businesses = businesses.filter((b) => b.id !== id);
      renderBusinesses();
      renderStats();
      window.__adminToast?.(`«${biz.name}» silindi.`, 'ok');
      await loadAll();
    } catch (err) {
      window.__adminToast?.(rpcErrorText(err), 'error');
    }
  }
}

async function changeStatus(id, status, successText) {
  try {
    await adminRpc('admin_set_business_status', { p_business_id: id, p_status: status });
    const biz = businesses.find((b) => b.id === id);
    if (biz) biz.status = status;
    renderBusinesses();
    renderStats();
    renderAudit(await adminRpc('admin_audit_log', { p_limit: 40 }));
    window.__adminToast?.(successText, 'ok');
  } catch (err) {
    window.__adminToast?.(rpcErrorText(err), 'error');
  }
}

/* ----------------------------------------------------------- biz detail */

async function openBusinessDetail(biz) {
  const bodyBox = `
    <div class="a-skel" style="padding:6px 0"><span></span><span></span><span></span></div>`;

  const modal = openModal({
    title: biz.name || 'Biznes',
    subtitle: `${biz.owner_name || '—'} · ${biz.owner_email || '—'}`,
    wide: true,
    body: bodyBox,
    footer: `<button class="a-btn a-btn--ghost" type="button" data-close>Bağla</button>`
  });

  if (!modal) return;

  try {
    const data = await adminRpc('admin_business_detail', { p_business_id: biz.id });
    const detail = data?.business || {};
    const employees = Array.isArray(data?.employees) ? data.employees : [];
    const payments = Array.isArray(data?.payments) ? data.payments : [];
    const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];
    const leaves = Array.isArray(data?.leaves) ? data.leaves : [];
    const notes = Array.isArray(data?.notes) ? data.notes : [];

    const KIND = { advance: 'Avans', salary: 'Maaş', bonus: 'Mükafat', deduction: 'Tutulma' };
    const METHOD = { cash: 'Nağd', card: 'Kart', bank: 'Bank', other: 'Digər' };
    const LEAVE = { vacation: 'Məzuniyyət', sick: 'Xəstəlik', unpaid: 'Ödənişsiz', other: 'Digər' };
    const LEAVE_ST = { pending: 'Gözləyir', approved: 'Təsdiqlənib', rejected: 'Rədd edilib' };

    const totalPayments = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalHours = worklogs.reduce((s, w) => s + Number(w.hours || 0), 0);
    const overtimeHours = worklogs.reduce((s, w) => s + Number(w.overtime || 0), 0);

    const tabs = [
      { id: 'info', label: 'Məlumat' },
      { id: 'employees', label: `İşçilər (${employees.length})` },
      { id: 'payments', label: `Ödənişlər (${payments.length})` },
      { id: 'worklogs', label: `Davamiyyət (${worklogs.length})` },
      { id: 'leaves', label: `Məzuniyyət (${leaves.length})` },
      { id: 'notes', label: `Qeydlər (${notes.length})` }
    ];

    const panels = {
      info: `
        <dl class="a-kv">
          <div class="a-kv__row"><dt>Biznes</dt><dd>${esc(detail.name || '—')}</dd></div>
          <div class="a-kv__row"><dt>Hüquqi ad</dt><dd>${esc(detail.legal_name || '—')}</dd></div>
          <div class="a-kv__row"><dt>Sahibkar</dt><dd>${esc(detail.owner_name || '—')}</dd></div>
          <div class="a-kv__row"><dt>Sahibkar e-poçtu</dt><dd>${esc(detail.owner_email || '—')}</dd></div>
          <div class="a-kv__row"><dt>Status</dt><dd>${statusBadge(detail.status)}</dd></div>
          <div class="a-kv__row"><dt>Valyuta</dt><dd>${esc(detail.currency || 'AZN')}</dd></div>
          <div class="a-kv__row"><dt>Telefon</dt><dd>${esc(detail.phone || '—')}</dd></div>
          <div class="a-kv__row"><dt>E-poçt</dt><dd>${esc(detail.email || '—')}</dd></div>
          <div class="a-kv__row"><dt>Ünvan</dt><dd>${esc(detail.address || '—')}</dd></div>
          <div class="a-kv__row"><dt>Maaş günü</dt><dd>Ayın ${num(detail.pay_day || 5)}-i</dd></div>
          <div class="a-kv__row"><dt>Yaradıldı</dt><dd>${esc(dateShort(detail.created_at))}</dd></div>
          <div class="a-kv__row"><dt>Əməliyyat ID</dt><dd style="font-size:11px">${esc(detail.id || '')}</dd></div>
        </dl>
        <div class="a-kpis" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:14px">
          <div class="a-kpi"><div class="a-kpi__label">İşçi</div><div class="a-kpi__value">${num(employees.length)}</div><div class="a-kpi__hint">${num(employees.filter((e) => e.is_active).length)} aktiv</div></div>
          <div class="a-kpi"><div class="a-kpi__label">Ödəniş</div><div class="a-kpi__value" style="font-size:16px">${esc(money(totalPayments, detail.currency))}</div><div class="a-kpi__hint">${num(payments.length)} qeyd</div></div>
          <div class="a-kpi"><div class="a-kpi__label">İş saatı</div><div class="a-kpi__value">${num(totalHours, 1)}</div><div class="a-kpi__hint">${num(overtimeHours, 1)} əlavə</div></div>
        </div>`,
      employees: employees.length
        ? `<div class="a-list">${employees
            .map(
              (e) => `
            <div class="a-list__row">
              <div class="a-list__main">
                <strong>${esc(e.full_name)} ${e.is_active ? '' : '<span class="a-badge a-badge--neutral" style="margin-left:5px">passiv</span>'}</strong>
                <small>${esc(e.position || 'Vəzifə yoxdur')} · ${esc(money(e.monthly_salary, detail.currency))} · kod: ${esc(e.access_code || '—')}</small>
                <small>${esc(e.email || '')} ${e.phone ? '· ' + esc(e.phone) : ''}</small>
              </div>
              <div style="flex:none;text-align:right">
                <small style="display:block;font-size:10.5px;color:var(--a-ink-4)">${e.user_id ? 'Hesaba qoşulub' : 'Qoşulmayıb'}</small>
                <small style="display:block;font-size:10.5px;color:var(--a-ink-4)">${esc(dateShort(e.hire_date))}</small>
              </div>
            </div>`
            )
            .join('')}</div>`
        : '<div class="a-empty"><strong>İşçi yoxdur</strong>Bu biznesdə hələ işçi əlavə edilməyib.</div>',
      payments: payments.length
        ? `<div class="a-list">${payments
            .map(
              (p) => `
            <div class="a-list__row">
              <div class="a-list__main">
                <strong>${esc(p.employee_name || '—')} — ${esc(KIND[p.kind] || p.kind)}</strong>
                <small>${esc(dateShort(p.paid_at))} · ${esc(METHOD[p.method] || '—')}${p.note ? ' · ' + esc(p.note) : ''}</small>
              </div>
              <div style="flex:none;font-weight:700;font-size:12.5px;color:${p.kind === 'deduction' ? 'var(--a-danger)' : 'var(--a-brand)'}">
                ${p.kind === 'deduction' ? '−' : ''}${esc(money(p.amount, detail.currency))}
              </div>
            </div>`
            )
            .join('')}</div>`
        : '<div class="a-empty"><strong>Ödəniş yoxdur</strong>Bu biznesdə ödəniş qeydə alınmayıb.</div>',
      worklogs: worklogs.length
        ? `<div class="a-list">${worklogs
            .map(
              (w) => `
            <div class="a-list__row">
              <div class="a-list__main">
                <strong>${esc(w.employee_name || '—')}</strong>
                <small>${esc(dateShort(w.work_date))} · ${num(w.hours, 1)} saat${Number(w.overtime) > 0 ? ` · +${num(w.overtime, 1)} əlavə` : ''}${w.note ? ' · ' + esc(w.note) : ''}</small>
              </div>
            </div>`
            )
            .join('')}</div>`
        : '<div class="a-empty"><strong>Davamiyyət yoxdur</strong>Bu biznesdə saat qeydi yoxdur.</div>',
      leaves: leaves.length
        ? `<div class="a-list">${leaves
            .map(
              (l) => `
            <div class="a-list__row">
              <div class="a-list__main">
                <strong>${esc(l.employee_name || '—')} — ${esc(LEAVE[l.kind] || l.kind)}</strong>
                <small>${esc(dateShort(l.start_date))} → ${esc(dateShort(l.end_date))}${l.reason ? ' · ' + esc(l.reason) : ''}</small>
              </div>
              <span class="a-badge ${l.status === 'approved' ? 'a-badge--active' : l.status === 'rejected' ? 'a-badge--closed' : 'a-badge--suspended'}">${esc(LEAVE_ST[l.status] || l.status)}</span>
            </div>`
            )
            .join('')}</div>`
        : '<div class="a-empty"><strong>Məzuniyyət yoxdur</strong>İstək qeydə alınmayıb.</div>',
      notes: notes.length
        ? `<div class="a-list">${notes
            .map(
              (n) => `
            <div class="a-list__row">
              <div class="a-list__main">
                <strong>${n.is_done ? '✓ ' : ''}${esc(n.title)}</strong>
                <small>${esc(n.body || '—')}${n.due_date ? ' · son tarix: ' + esc(dateShort(n.due_date)) : ''}</small>
              </div>
            </div>`
            )
            .join('')}</div>`
        : '<div class="a-empty"><strong>Qeyd yoxdur</strong>Bu biznesdə qeyd yoxdur.</div>'
    };

    const bodyEl = modal.querySelector('.a-modal__body');
    const currentStatus = detail.status || 'active';

    bodyEl.innerHTML = `
      <div class="a-tabs" id="ad-tabs">
        ${tabs.map((t, i) => `<button type="button" class="${i === 0 ? 'is-active' : ''}" data-tab="${t.id}">${esc(t.label)}</button>`).join('')}
      </div>
      <div id="ad-panel">${panels.info}</div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--a-line)">
        ${currentStatus !== 'active' ? `<button class="a-btn a-btn--ok-ghost a-btn--sm" type="button" data-status="active">Aktiv et</button>` : ''}
        ${currentStatus !== 'suspended' ? `<button class="a-btn a-btn--warn-ghost a-btn--sm" type="button" data-status="suspended">Dayandır</button>` : ''}
        ${currentStatus !== 'closed' ? `<button class="a-btn a-btn--danger-ghost a-btn--sm" type="button" data-status="closed">Bağla</button>` : ''}
        <button class="a-btn a-btn--danger-ghost a-btn--sm" type="button" data-status="delete" style="margin-left:auto">Sil</button>
      </div>
    `;

    bodyEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bodyEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
        bodyEl.querySelector('#ad-panel').innerHTML = panels[btn.dataset.tab] || '';
      });
    });

    bodyEl.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = btn.dataset.status;
        if (target === 'delete') {
          closeModal();
          return handleBusinessAction('delete', biz.id);
        }
        closeModal();
        if (target === 'active') return changeStatus(biz.id, 'active', 'Biznes aktiv edildi.');
        if (target === 'suspended') return handleBusinessAction('suspend', biz.id);
        return handleBusinessAction('close', biz.id);
      });
    });
  } catch (err) {
    modal.querySelector('.a-modal__body').innerHTML = `<div class="a-empty"><strong>Yüklənmədi</strong>${esc(rpcErrorText(err))}</div>`;
  }
}

/* ------------------------------------------------------------------ modal */

let modalBound = false;
let lastFocused = null;

function openModal({ title, subtitle = '', body = '', footer = '', wide = false }) {
  const root = $('#admin-modal-root');
  if (!root) return null;

  lastFocused = document.activeElement;

  const wrap = document.createElement('div');
  wrap.className = 'a-modal' + (wide ? ' a-modal--wide' : '');
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', String(title || ''));

  wrap.innerHTML = `
    <div class="a-modal__head">
      <div>
        <h2>${esc(title)}</h2>
        ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
      </div>
      <button class="a-mini" type="button" data-close aria-label="Bağla">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
    <div class="a-modal__body">${body}</div>
    ${footer ? `<div class="a-modal__foot">${footer}</div>` : ''}
  `;

  root.innerHTML = '';
  root.appendChild(wrap);
  root.hidden = false;
  document.body.style.overflow = 'hidden';

  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal()));
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
  });

  if (!modalBound) {
    modalBound = true;
    root.addEventListener('mousedown', (e) => {
      if (e.target === root) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !root.hidden) closeModal();
    });
  }

  // Mobil klaviatura açılanda modal görünən sahədə qalsın
  const vv = window.visualViewport;
  if (vv) {
    wrap._vvHandler = () => {
      const h = Math.round(vv.height);
      root.style.setProperty('--a-vh', `${h}px`);
    };
    vv.addEventListener('resize', wrap._vvHandler);
    wrap._vvHandler();
  }

  return wrap;
}

function closeModal() {
  const root = $('#admin-modal-root');
  if (!root) return;

  const wrap = root.querySelector('.a-modal');
  if (wrap && wrap._vvHandler && window.visualViewport) {
    window.visualViewport.removeEventListener('resize', wrap._vvHandler);
    root.style.removeProperty('--a-vh');
  }

  root.hidden = true;
  root.innerHTML = '';
  document.body.style.overflow = '';

  if (lastFocused && lastFocused.isConnected) {
    try {
      lastFocused.focus({ preventScroll: true });
    } catch {
      /* fokus alınmadı */
    }
    lastFocused = null;
  }
}

function confirmBox({ title, message, confirmText = 'Təsdiqlə', tone = 'primary' }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };

    const btnClass =
      tone === 'danger' ? 'a-btn--danger' : tone === 'warn' ? 'a-btn--warn-ghost' : tone === 'ok' ? 'a-btn--primary' : 'a-btn--primary';

    const modal = openModal({
      title,
      body: `<p class="a-note" style="font-size:12.5px;color:var(--a-ink-2);line-height:1.65">${esc(message)}</p>`,
      footer: `
        <button class="a-btn a-btn--ghost" type="button" data-cancel>Ləğv et</button>
        <button class="a-btn ${btnClass}" type="button" data-confirm>${esc(confirmText)}</button>
      `
    });

    if (!modal) return finish(false);

    modal.querySelector('[data-cancel]').addEventListener('click', () => {
      finish(false);
      closeModal();
    });
    modal.querySelector('[data-confirm]').addEventListener('click', () => {
      finish(true);
      closeModal();
    });
  });
}

/* ------------------------------------------------------------------ toast */

function toast(message, type = 'ok', timeout = 4200) {
  let stack = $('#admin-toast');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'admin-toast';
    stack.setAttribute('aria-live', 'polite');
    stack.style.cssText =
      'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));z-index:400;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;padding:0 14px;max-width:min(520px,100vw)';
    document.body.appendChild(stack);
  }

  const node = document.createElement('div');
  const colors =
    type === 'error'
      ? 'background:#3a1d1c;color:#ffb4b1;border-color:rgba(239,83,80,.4)'
      : 'background:#122a22;color:#7fe3bf;border-color:rgba(47,191,148,.4)';
  node.style.cssText = `pointer-events:auto;width:100%;padding:10px 14px;border-radius:10px;border:1px solid;font-size:12.5px;line-height:1.5;box-shadow:0 12px 28px -10px rgba(0,0,0,.7);${colors}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  node.textContent = message;
  stack.appendChild(node);

  while (stack.children.length > 3) stack.firstElementChild.remove();
  if (timeout > 0) {
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transition = 'opacity .2s ease';
      setTimeout(() => node.remove(), 220);
    }, timeout);
  }
}

window.__adminToast = toast;

/* ------------------------------------------------------------------- boot */

function bindUi() {
  $('#admin-login-form')?.addEventListener('submit', handleLogin);
  $('#admin-logout')?.addEventListener('click', handleLogout);
  $('#admin-refresh')?.addEventListener('click', () => loadAll({ toast: true }));

  $('#admin-status-filter')?.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    renderBusinesses();
  });

  let t = null;
  $('#admin-search')?.addEventListener('input', (e) => {
    clearTimeout(t);
    const v = e.target.value;
    t = setTimeout(() => {
      searchTerm = v;
      renderBusinesses();
    }, 140);
  });

  // Mobil klaviatura: görünən hündürlüyü CSS dəyişəninə yaz
  const vv = window.visualViewport;
  if (vv) {
    const sync = () => document.documentElement.style.setProperty('--a-vh', `${Math.round(vv.height)}px`);
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    sync();
  }
}

async function boot() {
  try {
    getClient();
  } catch (err) {
    showLogin(rpcErrorText(err));
    return;
  }

  bindUi();

  if (readSession()) {
    showApp();
    await loadAll();
  } else {
    showLogin();
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
