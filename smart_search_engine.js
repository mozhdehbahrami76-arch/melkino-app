/* MELKINO launch bridge
   UI from 2.zip is preserved. This file restores the missing runtime behavior
   and adds Firebase-backed data sync with a localStorage fallback for demos. */

(function () {
  'use strict';

  // Duplicate property registrations are intentionally allowed.
  // Each registration receives a new unique id, even if address/owner/phone/details match.
  const ALLOW_DUPLICATE_PROPERTIES = true;
  window.MELKINO_ALLOW_DUPLICATE_PROPERTIES = true;

  const MELKINO_SCRIPT_URL = (document.currentScript && document.currentScript.src) || new URL('js/melkino_app.js', document.baseURI).href;

  const LS = {
    user: 'melkino_user',
    admin: 'melkino_admin_session',
    users: 'melkino_users',
    props: 'melkino_properties',
    services: 'melkino_service_requests',
    tickets: 'melkino_support_tickets',
    chats: 'melkino_online_chats',
    codes: 'melkino_codes',
    marketers: 'melkino_marketers',
    pages: 'melkino_agency_pages',
    settings: 'melkino_settings',
    photos: 'melkino_selected_photos',
    selectedPin: 'melkino_selected_pin',
    session: 'melkino_auth_session',
    loginFail: 'melkino_login_failures',
    securityEvents: 'melkino_security_events'
  };

  const FIRESTORE_COLLECTIONS = {
    users: { localKey: LS.users, remote: 'users', idField: 'uid' },
    properties: { localKey: LS.props, remote: 'properties', idField: 'id' },
    serviceRequests: { localKey: LS.services, remote: 'service_requests', idField: 'id' },
    supportTickets: { localKey: LS.tickets, remote: 'support_tickets', idField: 'id' },
    codes: { localKey: LS.codes, remote: 'codes', idField: 'id' },
    marketers: { localKey: LS.marketers, remote: 'marketers', idField: 'id' },
    agencyPages: { localKey: LS.pages, remote: 'agency_pages', idField: 'id' },
    settings: { localKey: LS.settings, remote: 'settings', idField: 'id' }
  };

  const unsubscribeRemote = {};

  const page = (() => {
    const path = location.pathname.replace(/\/+$/, '');
    const p = path.split('/').pop() || 'index.html';
    if (p.includes('admin') || path.endsWith('/admin')) return 'admin';
    if (p.includes('panel') || path.endsWith('/panel')) return 'panel';
    if (p.includes('marketer') || path.endsWith('/marketer')) return 'marketer';
    if (p.includes('staff') || path.endsWith('/staff')) return 'staff';
    return 'index';
  })();

  let FB = null;
  let firebaseReady = false;
  let firebaseEnabled = false;
  let unsubscribeProperties = null;
  let propertyCache = [];
  let selectedPinPropertyId = null;
  let selectedPinPlan = null;
  let assistFiles = [];
  let selectedPhotos = [];
  let selectedAdminChatCode = null;
  let selectedAdminTicketId = null;

  const PROPERTY_TTL_DAYS = 30;
  const PROPERTY_WARNING_DAYS = 5;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
  const MAX_FAILED_LOGINS = 5;
  const LOGIN_LOCK_MS = 15 * 60 * 1000;


  const PERSONAL_CODE_USERS = [
    { uid: 'admin-demo', username: 'admin', uniqueCode: 'ADMIN', code: 'ADMIN', adminCode: 'ADMIN', role: 'admin', name: 'ادمین ملکینو', agency: 'مدیریت ملکینو', phone: '09000000000', city: 'تهران', plan: 'مدیریت', status: 'active', access: ['admin_all'] },
    { uid: 'demo-agent-4821', username: 'ali', uniqueCode: 'M-4821', code: 'M-4821', agencyCode: 'M-4821', role: 'consultant', name: 'علی رضایی', agency: 'بنگاه پارس', phone: '09120000000', city: 'تهران', address: 'تهران، پونک', plan: 'حرفه‌ای', planKey: 'pro', propertyLimit: 50, remainingDays: 22, status: 'active', access: ['dashboard','my_properties','add_property','explore','advanced_search','collabs','profile','support'] },
    { uid: 'demo-agent-8347', username: 'sara', uniqueCode: 'M-8347', code: 'M-8347', agencyCode: 'M-8347', role: 'consultant', name: 'سارا محمدی', agency: 'مسکن نو', phone: '09124445566', city: 'کرج', address: 'کرج، مهرشهر', plan: 'پایه', planKey: 'basic', propertyLimit: 20, remainingDays: 9, status: 'active', access: ['dashboard','my_properties','add_property','explore','advanced_search','profile','support'] },
    { uid: 'demo-agent-2190', username: 'reza', uniqueCode: 'M-2190', code: 'M-2190', agencyCode: 'M-2190', role: 'consultant', name: 'رضا احمدی', agency: 'سپید ملک', phone: '09351234567', city: 'تهران', address: 'تهران، ولیعصر', plan: 'ویژه VIP', planKey: 'vip', propertyLimit: 999, remainingDays: 41, status: 'active', access: ['dashboard','my_properties','add_property','explore','advanced_search','collabs','profile','support','vip'] },
    { uid: 'demo-marketer-1101', username: 'nima', uniqueCode: 'MK-1101', code: 'MK-1101', agencyCode: 'MK-1101', role: 'marketer', name: 'نیما اکبری', agency: 'تیم فروش ملکینو', phone: '09125550001', city: 'تهران', plan: 'بازاریاب', planKey: 'marketer', propertyLimit: 0, remainingDays: 0, status: 'active', access: ['dashboard','notifs','support','marketing'] }
  ];

  const normalizeCode = (code) => {
    let v = String(code || '').trim().toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, '');
    if (/^MK[A-Z0-9]/.test(v) && !v.startsWith('MK-')) v = `MK-${v.slice(2)}`;
    if (/^ST[A-Z0-9]/.test(v) && !v.startsWith('ST-')) v = `ST-${v.slice(2)}`;
    if (/^M\d/.test(v)) v = `M-${v.slice(1)}`;
    if (/^\d{4}$/.test(v) && v !== '1234') v = `M-${v}`;
    return v;
  };

  function codeFields(user) {
    return [user.code, user.uniqueCode, user.agencyCode, user.adminCode, user.username].filter(Boolean).map(normalizeCode);
  }

  function fallbackAgencyUser(code) {
    const clean = normalizeCode(code || 'M-4821');
    return { uid: `u_${clean.replace(/[^A-Z0-9]/g,'_')}`, uniqueCode: clean, code: clean, agencyCode: clean, role: clean.startsWith('MK-') ? 'marketer' : 'consultant', name: clean.startsWith('MK-') ? 'بازاریاب ملکینو' : 'کاربر ملکینو', agency: clean.startsWith('MK-') ? 'تیم فروش ملکینو' : 'بنگاه ملکینو', phone: '', city: '', plan: clean.startsWith('MK-') ? 'بازاریاب' : 'حرفه‌ای', planKey: clean.startsWith('MK-') ? 'marketer' : 'pro', propertyLimit: clean.startsWith('MK-') ? 0 : 50, remainingDays: 30, status: 'active', access: clean.startsWith('MK-') ? ['dashboard','support','marketing'] : ['dashboard','my_properties','add_property','explore','advanced_search','profile','support'] };
  }

  function findLocalUserByCode(code) {
    const clean = normalizeCode(code);
    const users = readJSON(LS.users, []);
    return [...users, ...PERSONAL_CODE_USERS].find((u) => codeFields(u).includes(clean));
  }


  function findLocalMarketerByCode(code) {
    const clean = normalizeCode(code);
    const marketers = readJSON(LS.marketers, []);
    return marketers.find((m) => {
      const prefix = String(m.prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const mcode = normalizeCode(m.code || (prefix ? `MK-${prefix}` : ''));
      return mcode === clean || (prefix && `MK-${prefix}` === clean);
    });
  }

  function marketerUserFromRecord(code, marketer) {
    const clean = normalizeCode(code);
    const prefix = String(marketer?.prefix || clean.replace('MK-', '')).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return { ...fallbackAgencyUser(clean), uid: marketer?.id || `mk_${prefix || clean.replace(/[^A-Z0-9]/g,'_')}`, name: marketer?.name || 'بازاریاب ملکینو', agency: 'تیم فروش ملکینو', phone: marketer?.phone || '', city: marketer?.city || '', code: clean, uniqueCode: clean, agencyCode: clean, role: 'marketer', marketerId: marketer?.id || '', prefix, percent: Number(marketer?.percent || 0), plan: 'بازاریاب', planKey: 'marketer', access: ['dashboard','nightly_report','history','support','marketing'] };
  }

  const $ = (id) => document.getElementById(id);
  const q = (sel, root = document) => root.querySelector(sel);
  const qa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const escapeHTML = (v) => String(v ?? '').replace(/[&<>'"]/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[ch]));

  const toFa = (v) => {
    if (v === null || v === undefined || v === '') return '۰';
    return String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  };

  const faNumber = (n) => {
    const num = Number(String(n ?? 0).replace(/[^0-9.-]/g, '')) || 0;
    try { return new Intl.NumberFormat('fa-IR').format(num); } catch { return toFa(num); }
  };

  const nowFaDate = () => {
    try { return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch { return new Date().toLocaleDateString(); }
  };

  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const writeJSON = (key, value) => localStorage.setItem(key, JSON.stringify(value));

  function randomToken() {
    const bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function safeSecurityDetails(details = {}) {
    const clean = { ...details };
    ['password', 'secret', 'token'].forEach((k) => { if (k in clean) clean[k] = '[hidden]'; });
    return clean;
  }

  function logSecurityEvent(type, details = {}) {
    const events = readJSON(LS.securityEvents, []);
    events.unshift({
      id: `sec_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      type,
      details: safeSecurityDetails(details),
      page,
      at: new Date().toISOString()
    });
    writeJSON(LS.securityEvents, events.slice(0, 250));
  }

  function clearAuthSession(reason = '') {
    localStorage.removeItem(LS.user);
    localStorage.removeItem(LS.admin);
    localStorage.removeItem(LS.session);
    if (reason) logSecurityEvent('auth_session_cleared', { reason });
  }

  function createAuthSession(user = {}, enteredCode = '') {
    const code = normalizeCode(user.code || user.uniqueCode || user.agencyCode || enteredCode || '');
    const session = {
      token: randomToken(),
      uid: user.uid || code,
      code,
      role: String(user.role || 'consultant').toLowerCase(),
      issuedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
      ua: navigator.userAgent.slice(0, 180)
    };
    writeJSON(LS.session, session);
    logSecurityEvent('auth_login_success', { code, role: session.role });
    return session;
  }

  function authSessionValid(user = readJSON(LS.user, null)) {
    const session = readJSON(LS.session, null);
    if (!user || !session || !session.token) return false;
    const code = normalizeCode(user.code || user.uniqueCode || user.agencyCode || '');
    const role = String(user.role || '').toLowerCase();
    if (!code || session.code !== code || session.role !== role) return false;
    if (String(user.status || 'active').toLowerCase() === 'inactive') return false;
    if (Number(session.expiresAt || 0) < Date.now()) return false;
    return true;
  }

  function refreshAuthSession() {
    const session = readJSON(LS.session, null);
    if (!session) return;
    session.expiresAt = Date.now() + SESSION_TTL_MS;
    writeJSON(LS.session, session);
  }

  function failedLoginState() {
    const state = readJSON(LS.loginFail, { count: 0, lockedUntil: 0, lastCode: '' });
    if (Number(state.lockedUntil || 0) <= Date.now()) return { count: Number(state.count || 0), lockedUntil: 0, lastCode: state.lastCode || '' };
    return state;
  }

  function isLoginLocked() {
    const state = failedLoginState();
    return Number(state.lockedUntil || 0) > Date.now();
  }

  function recordFailedLogin(code, reason = 'invalid_code') {
    const state = failedLoginState();
    const nextCount = Number(state.count || 0) + 1;
    const next = {
      count: nextCount,
      lastCode: normalizeCode(code || ''),
      lockedUntil: nextCount >= MAX_FAILED_LOGINS ? Date.now() + LOGIN_LOCK_MS : 0
    };
    writeJSON(LS.loginFail, next);
    logSecurityEvent('auth_login_failed', { code: normalizeCode(code || ''), reason, count: nextCount, locked: !!next.lockedUntil });
    return next;
  }

  function resetFailedLogin() {
    localStorage.removeItem(LS.loginFail);
  }

  function trustedUserRecord(user) {
    if (!user || !user.role) return null;
    if (String(user.status || 'active').toLowerCase() === 'inactive') return null;
    return user;
  }


  function timestampValue(value, fallback = Date.now()) {
    if (value === null || value === undefined || value === '') return fallback;
    if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 1000000000) return numeric;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function formatFaDateFromTs(ts) {
    try { return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts)); }
    catch { return new Date(ts).toISOString().slice(0, 10); }
  }

  function propertyExpiryTs(p = {}) {
    return timestampValue(p.expiresAt, timestampValue(p.createdAt, Date.now()) + PROPERTY_TTL_DAYS * DAY_MS);
  }

  function propertyLifecycleInfo(p = {}) {
    const created = timestampValue(p.createdAt, Date.now());
    const expires = propertyExpiryTs({ ...p, createdAt: created });
    const ageDays = Math.max(0, Math.floor((Date.now() - created) / DAY_MS));
    const daysLeft = Math.ceil((expires - Date.now()) / DAY_MS);
    const status = String(p.status || 'active').toLowerCase();
    return { created, expires, ageDays, daysLeft, expired: status === 'expired' || daysLeft <= 0, warning: daysLeft > 0 && daysLeft <= PROPERTY_WARNING_DAYS };
  }

  function ensurePropertyExpiryStyle() {
    if (document.getElementById('mk-property-expiry-style')) return;
    const style = document.createElement('style');
    style.id = 'mk-property-expiry-style';
    style.textContent = `
      .mk-expiry-alerts{background:linear-gradient(135deg,#fff8e6,#fff);border:1px solid rgba(182,120,24,.22);border-radius:24px;padding:18px;margin-bottom:18px;box-shadow:0 12px 34px rgba(182,120,24,.08);direction:rtl}
      .mk-expiry-alerts h3{margin:0 0 8px;color:#7a5000;font-size:17px;font-weight:900}.mk-expiry-alerts p{margin:0 0 12px;color:#7a5b07;font-size:13px;line-height:1.9}
      .mk-expiry-list{display:grid;gap:10px}.mk-expiry-item{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#fff;border:1px solid rgba(182,120,24,.16);border-radius:18px;padding:12px 14px}
      .mk-expiry-item b{color:#0f172a}.mk-expiry-item small{display:block;color:#7a5b07;margin-top:4px}.mk-expiry-actions{display:flex;gap:8px;flex-wrap:wrap}.mk-expiry-actions button{border:0;border-radius:12px;padding:8px 12px;font-family:inherit;font-weight:900;cursor:pointer}.mk-expiry-actions .pin{background:#fff1d6;color:#9b6500}.mk-expiry-actions .renew{background:#e8f4ec;color:#1a5c3a}.mk-expiry-actions .remove{background:#fdecea;color:#c0392b}
      .prop-tag.mk-life-warning{background:#fff1d6!important;color:#9b6500!important}.prop-tag.mk-life-expired{background:#fdecea!important;color:#c0392b!important}.prop-tag.mk-life-new{background:#e8f4ec!important;color:#1a5c3a!important}
    `;
    document.head.appendChild(style);
  }

  function userIdentityKey(user = {}) {
    return user.uid || normalizeCode(user.code || user.uniqueCode || user.agencyCode || user.username || user.agency || user.name || '');
  }

  function upsertLocalUser(user = {}) {
    if (!user || !user.role) return null;
    const list = readJSON(LS.users, []);
    const key = userIdentityKey(user);
    const idx = list.findIndex((u) => {
      const uKey = userIdentityKey(u);
      return (key && uKey && key === uKey)
        || (u.uid && user.uid && u.uid === user.uid)
        || (u.code && user.code && normalizeCode(u.code) === normalizeCode(user.code))
        || (u.uniqueCode && user.uniqueCode && normalizeCode(u.uniqueCode) === normalizeCode(user.uniqueCode))
        || (u.agencyCode && user.agencyCode && normalizeCode(u.agencyCode) === normalizeCode(user.agencyCode));
    });
    const normalized = { ...user, status: user.status || 'active' };
    if (idx >= 0) list[idx] = { ...list[idx], ...normalized };
    else list.push(normalized);
    writeJSON(LS.users, list);
    return normalized;
  }

  function activeAgencyCount() {
    const unique = new Map();
    const current = readJSON(LS.user, null);
    [...readJSON(LS.users, []), ...PERSONAL_CODE_USERS, current].filter(Boolean).forEach((u) => {
      const role = String(u.role || '').toLowerCase();
      const status = String(u.status || 'active').toLowerCase();
      if (role === 'consultant' && status !== 'inactive' && status !== 'deleted' && status !== 'disabled') {
        const key = userIdentityKey(u) || normalizeCode(u.code || u.uniqueCode || u.agencyCode || u.agency || u.name);
        if (key) unique.set(key, u);
      }
    });
    return unique.size;
  }

  function totalRegisteredPropertiesCount() {
    return allProperties().filter((p) => !['deleted','expired'].includes(String(p.status || 'active').toLowerCase())).length;
  }

  function updateStatByLabel(labelPart, value) {
    const stat = qa('.hero-stat').find((box) => (box.textContent || '').includes(labelPart));
    const num = stat && q('.hero-stat-num', stat);
    if (num) num.textContent = value;
  }

  function renderIndexStats() {
    if (page !== 'index') return;
    const agencies = faNumber(activeAgencyCount());
    const props = faNumber(totalRegisteredPropertiesCount());
    setText('landing-active-agencies-count', agencies);
    setText('landing-properties-count', props);
    updateStatByLabel('بنگاه فعال', agencies);
    updateStatByLabel('فایل ملکی', props);
  }

  const currentUser = () => {
    const saved = readJSON(LS.user, null);
    if (saved && authSessionValid(saved)) return saved;
    if (saved && !authSessionValid(saved) && page !== 'index') clearAuthSession('invalid_or_expired_session');
    return { ...PERSONAL_CODE_USERS.find((u) => u.code === 'M-4821') };
  };

  function normalizeProperty(input = {}, id) {
    const title = input.title || input.name || input.propertyTitle || [input.type, input.area ? `${input.area}م` : '', input.neighborhood || input.city].filter(Boolean).join(' — ') || 'ملک جدید';
    const area = Number(String(input.area ?? '').replace(/[^0-9.]/g, '')) || '';
    const price = input.price || input.totalPrice || input.rentText || 'قیمت توافقی';
    const city = input.city || input.province || input.addressCity || 'تهران';
    const neighborhood = input.neighborhood || input.region || input.city || 'نامشخص';
    const type = input.type || input.propertyType || input.category || 'آپارتمان';
    const rooms = input.rooms || input.bedrooms || input.beds || '۲ خواب';
    const ownerName = input.ownerName || input.owner || '—';
    const ownerPhone = input.ownerPhone || input.phone || '—';
    return {
      id: id || input.id || `p_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      title,
      type,
      dealType: input.dealType || 'buy',
      price,
      deposit: input.deposit || '',
      rent: input.rent || '',
      area,
      rooms,
      year: input.year || '',
      floor: input.floor || '',
      city,
      province: input.province || city,
      neighborhood,
      address: input.address || `${city}، ${neighborhood}`,
      ownerName,
      ownerPhone,
      description: input.description || '',
      agency: input.agency || input.agencyName || currentUser().agency || 'بنگاه پارس',
      ownerId: input.ownerId || currentUser().uid || 'demo-agent-4821',
      ownerCode: input.ownerCode || currentUser().code || 'M-4821',
      status: input.status || 'active',
      collab: input.collab ?? input.isCollab ?? true,
      isPinned: !!(input.isPinned || input.pinned),
      pinnedUntil: input.pinnedUntil || '',
      package: input.package || '',
      image: input.image || '',
      features: input.features || {},
      createdAt: timestampValue(input.createdAt, Date.now()),
      expiresAt: timestampValue(input.expiresAt, timestampValue(input.createdAt, Date.now()) + PROPERTY_TTL_DAYS * DAY_MS),
      expiredAt: input.expiredAt || '',
      autoExpired: !!input.autoExpired,
      renewedAt: input.renewedAt || '',
      views: Number(input.views || 0)
    };
  }

  function seedIfEmpty() {
    if (!readJSON(LS.users, null)) {
      writeJSON(LS.users, PERSONAL_CODE_USERS.map((u) => ({ ...u })));
    }

    const existingUsers0 = readJSON(LS.users, []);
    PERSONAL_CODE_USERS.forEach((demo) => {
      const idx = existingUsers0.findIndex((u) => codeFields(u).some((c) => codeFields(demo).includes(c)) || u.uid === demo.uid);
      if (idx >= 0) existingUsers0[idx] = { ...demo, ...existingUsers0[idx] };
      else existingUsers0.push({ ...demo });
    });
    writeJSON(LS.users, existingUsers0);
    const existingUsers = readJSON(LS.users, []);
    const adminIndex = existingUsers.findIndex((u) => u.role === 'admin');
    const adminUser = { uid: 'admin-demo', username: 'admin', uniqueCode: '1234', code: 'ADMIN', adminCode: 'ADMIN', role: 'admin', name: 'ادمین ملکینو', agency: 'MELKINO', phone: '09000000000', plan: 'مدیریت', status: 'active' };
    if (adminIndex < 0) {
      existingUsers.unshift(adminUser);
      writeJSON(LS.users, existingUsers);
    } else {
      existingUsers[adminIndex] = { ...adminUser, ...existingUsers[adminIndex], role: 'admin', uniqueCode: existingUsers[adminIndex].uniqueCode || '1234', code: existingUsers[adminIndex].code || 'ADMIN', adminCode: existingUsers[adminIndex].adminCode || 'ADMIN' };
      writeJSON(LS.users, existingUsers);
    }

    if (!readJSON(LS.props, null)) {
      const demo = [
        { id: 'p_demo_1', title: 'آپارتمان ۱۲۰م — پونک', type: 'آپارتمان', price: '۸.۵ میلیارد', area: 120, rooms: '۳ خواب', city: 'تهران', neighborhood: 'پونک', address: 'تهران، پونک، بلوار عدل', ownerName: 'محمد رضایی', ownerPhone: '0912xxx4411', agency: 'بنگاه پارس', ownerId: 'demo-agent-4821', ownerCode: 'M-4821', status: 'active', collab: true, isPinned: true, package: '۳۰ روز', views: 178, createdAt: Date.now() - 86400000 },
        { id: 'p_demo_2', title: 'ویلای باغ ۲۵۰م — مهرشهر', type: 'ویلایی', price: '۲۲ میلیارد', area: 250, rooms: '۴ خواب', city: 'کرج', neighborhood: 'مهرشهر', address: 'کرج، مهرشهر', ownerName: 'علی حسینی', ownerPhone: '0935xxx2201', agency: 'مسکن نو', ownerId: 'demo-agent-8347', ownerCode: 'M-8347', status: 'active', collab: true, isPinned: false, views: 92, createdAt: Date.now() - 2 * 86400000 },
        { id: 'p_demo_3', title: 'دفتر ۸۰م — ولیعصر', type: 'اداری-تجاری', price: '۱۲ میلیارد', area: 80, rooms: '۲ اتاق', city: 'تهران', neighborhood: 'ولیعصر', address: 'تهران، ولیعصر', ownerName: 'فاطمه کریمی', ownerPhone: '0901xxx8812', agency: 'سپید ملک', ownerId: 'demo-agent-2190', ownerCode: 'M-2190', status: 'sold', collab: false, isPinned: false, views: 44, createdAt: Date.now() - 4 * 86400000 },
        { id: 'p_demo_4', title: 'آپارتمان ۹۵م — سعادت‌آباد', type: 'آپارتمان', price: '۱۱.۲ میلیارد', area: 95, rooms: '۲ خواب', city: 'تهران', neighborhood: 'سعادت‌آباد', address: 'تهران، سعادت‌آباد', ownerName: 'مریم نادری', ownerPhone: '0910xxx2040', agency: 'بنگاه پارس', ownerId: 'demo-agent-4821', ownerCode: 'M-4821', status: 'active', collab: true, isPinned: false, views: 63, createdAt: Date.now() - 6 * 86400000 }
      ].map((p) => normalizeProperty(p, p.id));
      writeJSON(LS.props, demo);
    }

    if (!readJSON(LS.services, null)) {
      writeJSON(LS.services, [
        { id: 'svc_1', type: 'pin', title: 'پین فایل پونک', property: 'آپارتمان ۱۲۰م — پونک', user: 'علی رضایی', code: 'M-4821', price: 400000, status: 'pending', createdAt: Date.now() - 3600000 },
        { id: 'svc_2', type: 'photo', title: 'عکاسی ویلای مهرشهر', property: 'ویلای باغ ۲۵۰م', user: 'سارا محمدی', code: 'M-8347', price: 1500000, status: 'approved', createdAt: Date.now() - 2 * 3600000 }
      ]);
    }

    if (!readJSON(LS.marketers, null)) {
      writeJSON(LS.marketers, [
        { id: 'mk_1', name: 'نیما اکبری', prefix: 'NMA', percent: 10, regs: 7 },
        { id: 'mk_2', name: 'الهام صادقی', prefix: 'ELH', percent: 12, regs: 4 }
      ]);
    }

    if (!readJSON(LS.pages, null)) {
      writeJSON(LS.pages, [
        { id: 'pg_1', agency: 'بنگاه پارس', user: 'علی رضایی', code: 'M-4821', status: 'active', income: 2500000 },
        { id: 'pg_2', agency: 'مسکن نو', user: 'سارا محمدی', code: 'M-8347', status: 'pending', income: 2500000 }
      ]);
    }
  }

  function getLocalProperties() {
    return readJSON(LS.props, []).map((p) => normalizeProperty(p, p.id));
  }

  function setLocalProperties(list) {
    writeJSON(LS.props, list.map((p) => normalizeProperty(p, p.id)));
    propertyCache = getLocalProperties();
  }

  function upsertLocalProperty(prop) {
    const list = getLocalProperties();
    const idx = list.findIndex((p) => p.id === prop.id);
    if (idx >= 0) list[idx] = normalizeProperty({ ...list[idx], ...prop }, prop.id);
    else list.unshift(normalizeProperty(prop, prop.id));
    setLocalProperties(list);
    renderEverything();
  }

  function enforcePropertyLifecycle() {
    const list = getLocalProperties();
    let changed = false;
    const remoteUpdates = [];
    const today = formatFaDateFromTs(Date.now());
    const next = list.map((p) => {
      const info = propertyLifecycleInfo(p);
      const status = String(p.status || 'active').toLowerCase();
      if (status !== 'deleted' && status !== 'expired' && info.daysLeft <= 0) {
        changed = true;
        const updated = { ...p, status: 'expired', collab: false, autoExpired: true, expiredAt: p.expiredAt || today };
        remoteUpdates.push([p.id, { status: 'expired', collab: false, autoExpired: true, expiredAt: updated.expiredAt }]);
        return updated;
      }
      return p;
    });
    if (changed) {
      setLocalProperties(next);
      remoteUpdates.forEach(([id, data]) => updateRemote('properties', id, data).catch(() => {}));
    }
    return changed;
  }

  async function initFirebase() {
    try {
      FB = await import(new URL('../melkino-firebase.js', MELKINO_SCRIPT_URL).href);
      firebaseReady = true;
      markFirebaseStatus('در حال اتصال به Firebase...', 'warn');
      try {
        await FB.signInAnonymously(FB.auth);
      } catch (e) {
        console.warn('Firebase anonymous auth unavailable; local fallback remains active.', e);
      }
      subscribeRemoteCollections();
      markFirebaseStatus('Firebase وصل است؛ داده‌ها sync می‌شوند.', 'ok');
    } catch (e) {
      firebaseReady = false;
      firebaseEnabled = false;
      markFirebaseStatus('Firebase وصل نشد؛ حالت آفلاین/local فعال است.', 'warn');
      console.warn('Firebase module unavailable; running in local demo mode.', e);
      propertyCache = getLocalProperties();
      renderEverything();
    }
  }

  function markFirebaseStatus(text, type = 'ok') {
    window.MELKINO_FIREBASE_STATUS = { text, type, at: Date.now() };
    let badge = $('melkino-firebase-status');
    if (!badge && (page === 'admin' || page === 'panel')) {
      badge = document.createElement('div');
      badge.id = 'melkino-firebase-status';
      badge.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99998;padding:8px 12px;border-radius:999px;font-family:Vazirmatn,Arial,sans-serif;font-size:11px;font-weight:900;box-shadow:0 10px 28px rgba(0,0,0,.12);background:#e8f4ec;color:#1a5c3a;direction:rtl;max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      document.body.appendChild(badge);
    }
    if (badge) {
      badge.textContent = text;
      badge.style.background = type === 'error' ? '#fdecea' : type === 'warn' ? '#fff7e8' : '#e8f4ec';
      badge.style.color = type === 'error' ? '#c0392b' : type === 'warn' ? '#a86400' : '#1a5c3a';
    }
  }

  function subscribeRemoteCollections() {
    subscribeProperties();
    subscribeCollection(FIRESTORE_COLLECTIONS.users, (rows) => rows.map((u) => ({ ...u, uid: u.uid || u.id })));
    subscribeCollection(FIRESTORE_COLLECTIONS.serviceRequests);
    subscribeCollection(FIRESTORE_COLLECTIONS.supportTickets);
    subscribeCollection(FIRESTORE_COLLECTIONS.codes);
    subscribeCollection(FIRESTORE_COLLECTIONS.marketers);
    subscribeCollection(FIRESTORE_COLLECTIONS.agencyPages);
    subscribeCollection(FIRESTORE_COLLECTIONS.settings);
  }

  function subscribeCollection(config, transform = (x) => x) {
    if (!firebaseReady || !FB || !FB.db || !config?.remote || !config?.localKey) return;
    try {
      if (unsubscribeRemote[config.remote]) unsubscribeRemote[config.remote]();
      unsubscribeRemote[config.remote] = FB.onSnapshot(FB.collection(FB.db, config.remote), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (rows.length) {
          firebaseEnabled = true;
          writeJSON(config.localKey, transform(rows));
          if (config.localKey === LS.props) propertyCache = getLocalProperties();
          renderEverything();
        }
      }, (err) => {
        console.warn(`Firestore subscription failed for ${config.remote}; local fallback active.`, err);
      });
    } catch (e) {
      console.warn(`Firestore subscription error for ${config.remote}.`, e);
    }
  }

  function subscribeProperties() {
    if (!firebaseReady || !FB || !FB.db) return;
    try {
      if (unsubscribeProperties) unsubscribeProperties();
      unsubscribeProperties = FB.onSnapshot(FB.collection(FB.db, 'properties'), (snap) => {
        const remote = snap.docs.map((d) => normalizeProperty({ id: d.id, ...d.data() }, d.id));
        if (remote.length) {
          firebaseEnabled = true;
          propertyCache = remote;
          writeJSON(LS.props, remote);
          renderEverything();
        } else {
          propertyCache = getLocalProperties();
          renderEverything();
        }
      }, (err) => {
        console.warn('Firestore property subscription failed; local fallback active.', err);
        firebaseEnabled = false;
        propertyCache = getLocalProperties();
        renderEverything();
      });
    } catch (e) {
      console.warn('Firestore subscription error.', e);
      propertyCache = getLocalProperties();
      renderEverything();
    }
  }

  function remoteIdFor(data = {}, explicitId = '') {
    const raw = explicitId || data.id || data.uid || data.localId || '';
    return String(raw || '').trim().replace(/[\/#[\]?]/g, '_');
  }

  function sanitizeRemotePayload(collectionName, data = {}) {
    const payload = { ...data };
    if (collectionName === 'properties') {
      if (String(payload.image || '').startsWith('data:')) payload.image = '';
      if (Array.isArray(payload.images)) payload.images = payload.images.filter((x) => !String(x || '').startsWith('data:'));
    }
    return payload;
  }

  async function addRemote(collectionName, data, explicitId = '') {
    if (!firebaseReady || !FB || !FB.db) return null;
    try {
      const id = remoteIdFor(data, explicitId);
      const payload = { ...sanitizeRemotePayload(collectionName, data), updatedAt: Date.now() };
      if (id) {
        await FB.setDoc(FB.doc(FB.db, collectionName, id), payload, { merge: true });
        return id;
      }
      const ref = await FB.addDoc(FB.collection(FB.db, collectionName), payload);
      return ref.id;
    } catch (e) {
      console.warn(`Firestore add/set failed for ${collectionName}; local fallback used.`, e);
      return null;
    }
  }

  async function deleteRemote(collectionName, id) {
    if (!firebaseReady || !FB || !FB.db || !id) return false;
    try {
      await FB.deleteDoc(FB.doc(FB.db, collectionName, String(id)));
      return true;
    } catch (e) {
      console.warn(`Firestore delete failed for ${collectionName}; local fallback used.`, e);
      return false;
    }
  }

  async function updateRemote(collectionName, id, data) {
    if (!firebaseReady || !FB || !FB.db || !id) return false;
    try {
      await FB.setDoc(FB.doc(FB.db, collectionName, String(id)), { ...sanitizeRemotePayload(collectionName, data), updatedAt: Date.now() }, { merge: true });
      return true;
    } catch (e) {
      console.warn(`Firestore update failed for ${collectionName}; local fallback used.`, e);
      return false;
    }
  }

  async function dataUrlToBlob(dataUrl) {
    const res = await fetch(dataUrl);
    return await res.blob();
  }

  async function uploadPropertyImages(propId) {
    if (!selectedPhotos.length) return [];
    if (!firebaseReady || !FB?.storage || !FB?.storageRef || !FB?.uploadBytes || !FB?.getDownloadURL) {
      return selectedPhotos.map((p) => p.dataUrl).filter(Boolean);
    }
    const urls = [];
    for (let i = 0; i < selectedPhotos.length; i++) {
      const photo = selectedPhotos[i];
      try {
        const blob = await dataUrlToBlob(photo.dataUrl);
        const safeName = (photo.name || `photo-${i}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
        const ref = FB.storageRef(FB.storage, `properties/${propId}/${Date.now()}-${i}-${safeName}`);
        await FB.uploadBytes(ref, blob, { contentType: blob.type || 'image/jpeg' });
        urls.push(await FB.getDownloadURL(ref));
      } catch (e) {
        console.warn('Image upload failed; local preview URL used.', e);
        if (photo.dataUrl) urls.push(photo.dataUrl);
      }
    }
    return urls;
  }

  function toast(message, type = 'ok') {
    let box = $('melkino-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'melkino-toast';
      box.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:99999;max-width:360px;padding:12px 16px;border-radius:14px;font-family:Vazirmatn,Arial,sans-serif;font-size:13px;font-weight:800;box-shadow:0 16px 42px rgba(0,0,0,.18);transition:.2s;display:none';
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.style.background = type === 'error' ? '#fdecea' : type === 'warn' ? '#fef3e2' : '#e8f4ec';
    box.style.color = type === 'error' ? '#c0392b' : type === 'warn' ? '#e8820a' : '#1a5c3a';
    box.style.display = 'block';
    clearTimeout(box._timer);
    box._timer = setTimeout(() => { box.style.display = 'none'; }, 3200);
  }

  function propertyIcon(p) {
    const t = String(p.type || '');
    if (t.includes('ویلا')) return '🏡';
    if (t.includes('اداری') || t.includes('تجاری') || t.includes('دفتر')) return '🏢';
    if (t.includes('زمین')) return '🏗️';
    return '🏠';
  }

  function propertyLifeTag(p) {
    const info = propertyLifecycleInfo(p);
    if (String(p.status || '').toLowerCase() === 'expired' || info.daysLeft <= 0) return '<span class="prop-tag mk-life-expired">منقضی / حذف از اکسپلور</span>';
    if (info.warning) return `<span class="prop-tag mk-life-warning">⏳ ${toFa(info.daysLeft)} روز تا حذف</span>`;
    const age = info.ageDays <= 0 ? 'امروز' : `${toFa(info.ageDays)} روز پیش`;
    return `<span class="prop-tag mk-life-new">ثبت: ${age}</span>`;
  }

  function statusBadge(status) {
    const map = {
      active: ['فعال', 'badge-green'],
      sold: ['فروخته‌شده', 'badge-red'],
      pending: ['در انتظار', 'badge-orange'],
      expired: ['منقضی', 'badge-red']
    };
    const [txt, cls] = map[status] || ['فعال', 'badge-green'];
    return `<span class="badge ${cls}">${txt}</span>`;
  }

  function renderPropertyCard(p, context = 'my') {
    const image = p.image ? `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.title)}" style="width:100%;height:100%;object-fit:cover;">` : `<span>${propertyIcon(p)}</span>`;
    const collab = p.collab ? '<span class="prop-collab-tag badge-green">همکاری</span>' : '<span class="prop-collab-tag badge-orange">خصوصی</span>';
    const pin = p.isPinned ? '<span class="prop-collab-tag badge-orange" style="left:8px;right:auto;">📌 پین</span>' : '';
    const mine = isOwnProperty(p);
    let action = '';
    if (context === 'my' && mine) {
      const life = propertyLifecycleInfo(p);
      if (String(p.status || '').toLowerCase() === 'expired' || life.daysLeft <= 0) {
        action = `<button class="tbl-btn tbl-btn-green" onclick="republishProperty('${escapeHTML(p.id)}')">ثبت دوباره</button><button class="tbl-btn tbl-btn-red" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button>`;
      } else if (life.warning) {
        action = `<button class="tbl-btn tbl-btn-green" onclick="openPinModal('${escapeHTML(p.id)}')">پین</button><button class="tbl-btn tbl-btn-green" onclick="republishProperty('${escapeHTML(p.id)}')">ثبت دوباره</button><button class="tbl-btn tbl-btn-red" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button>`;
      } else {
        action = `<button class="tbl-btn tbl-btn-green" onclick="openPinModal('${escapeHTML(p.id)}')">پین</button><button class="tbl-btn tbl-btn-red" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button>`;
      }
    } else if (context === 'explore' || context === 'advanced') {
      action = mine
        ? `<span class="prop-tag" style="background:var(--greenlight);color:var(--green);">ملک شما — مدیریت فقط از بخش ملک‌های من</span>`
        : `<button class="collab-btn" onclick="openCollabModal('${escapeHTML(p.id)}')">درخواست همکاری</button>`;
    } else if (canManageProperty(p)) {
      action = `<button class="tbl-btn tbl-btn-green" onclick="openPinModal('${escapeHTML(p.id)}')">پین</button><button class="tbl-btn tbl-btn-red" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button>`;
    } else {
      action = `<button class="collab-btn" onclick="openCollabModal('${escapeHTML(p.id)}')">درخواست همکاری</button>`;
    }
    return `
      <div class="prop-card" data-prop-id="${escapeHTML(p.id)}">
        <div class="prop-img" style="background:linear-gradient(135deg,#e8f4ec,#f9fcfa);">${image}${collab}${pin}</div>
        <div class="prop-info">
          <div class="prop-name">${escapeHTML(p.title)}</div>
          <div class="prop-addr">📍 ${escapeHTML(p.address || `${p.city}، ${p.neighborhood}`)}</div>
          <div class="prop-price">${escapeHTML(p.price)}</div>
          <div class="prop-meta">
            <span class="prop-tag">${escapeHTML(p.type)}</span>
            <span class="prop-tag">${p.area ? toFa(p.area) + ' متر' : 'متراژ نامشخص'}</span>
            <span class="prop-tag">${escapeHTML(p.rooms)}</span>
            ${propertyLifeTag(p)}
          </div>
          <div class="prop-actions">${action}</div>
        </div>
      </div>`;
  }

  function allProperties() {
    return (propertyCache.length ? propertyCache : getLocalProperties()).map((p) => normalizeProperty(p, p.id));
  }

  function isOwnProperty(p, user = currentUser()) {
    if (!p || !user) return false;
    if (user.role === 'admin') return true;
    const userCodes = [user.code, user.uniqueCode, user.agencyCode].filter(Boolean).map(normalizeCode);
    const ownerCodes = [p.ownerCode, p.agencyCode, p.code].filter(Boolean).map(normalizeCode);
    if (p.ownerId && user.uid && p.ownerId === user.uid) return true;
    if (ownerCodes.length && userCodes.some((c) => ownerCodes.includes(c))) return true;
    // fallback for old demo/local records that did not store ownerCode correctly
    if (!p.ownerId && !ownerCodes.length && p.agency && user.agency && p.agency === user.agency) return true;
    return false;
  }

  function canManageProperty(p) {
    return page === 'admin' || isOwnProperty(p);
  }

  function myProperties() {
    return allProperties().filter((p) => isOwnProperty(p));
  }

  function toLatinDigits(value) {
    const map = { '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9','٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };
    return String(value ?? '').replace(/[۰-۹٠-٩]/g, (d) => map[d] || d);
  }

  function normalizeSearchText(value) {
    return toLatinDigits(value).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
  }

  function numericValue(value) {
    const s = toLatinDigits(value).replace(/[,،\s]/g, '');
    const n = Number(s.replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function priceValue(value) {
    const raw = toLatinDigits(value);
    let n = Number(raw.replace(/[,،]/g, '').match(/[0-9]+(?:\.[0-9]+)?/)?.[0] || 0);
    if (!n) return 0;
    if (/میلیارد|milyard|billion/i.test(raw)) n *= 1000000000;
    else if (/میلیون|million/i.test(raw)) n *= 1000000;
    else if (/هزار|thousand/i.test(raw)) n *= 1000;
    return n;
  }

  function roomValue(value) {
    const txt = normalizeSearchText(value);
    if (/بدون/.test(txt)) return 0;
    return numericValue(txt);
  }

  function visibleNetworkProperties() {
    const u = currentUser();
    const code = u.code || u.uniqueCode;
    return allProperties().filter((p) => {
      const status = String(p.status || 'active').toLowerCase();
      if (status === 'deleted' || status === 'expired') return false;
      const mine = isOwnProperty(p, u);
      return mine || p.collab;
    });
  }

  function advancedSearchValues() {
    return {
      city: normalizeSearchText($('adv-search-city')?.value || ''),
      region: normalizeSearchText($('adv-search-region')?.value || ''),
      type: normalizeSearchText($('adv-search-type')?.value || ''),
      deal: $('adv-search-deal')?.value || '',
      minArea: numericValue($('adv-search-min-area')?.value || ''),
      rooms: $('adv-search-rooms')?.value || '',
      minPrice: priceValue($('adv-search-min-price')?.value || ''),
      maxPrice: priceValue($('adv-search-max-price')?.value || ''),
      collab: $('adv-search-collab')?.value || '',
      sort: $('adv-search-sort')?.value || 'newest'
    };
  }

  function matchPropertyAdvanced(p, f) {
    const u = currentUser();
    const code = u.code || u.uniqueCode;
    const mine = isOwnProperty(p, u);
    if (f.city && !normalizeSearchText(`${p.city} ${p.province}`).includes(f.city)) return false;
    if (f.region && !normalizeSearchText(`${p.neighborhood} ${p.address}`).includes(f.region)) return false;
    if (f.type && !normalizeSearchText(p.type).includes(f.type)) return false;
    if (f.deal && String(p.dealType || 'buy') !== f.deal) return false;
    const area = numericValue(p.area);
    if (f.minArea && area < f.minArea) return false;
    if (f.rooms !== '') {
      const rooms = roomValue(p.rooms);
      const wanted = Number(f.rooms);
      if (wanted >= 5) { if (rooms < 5) return false; }
      else if (rooms !== wanted) return false;
    }
    const price = priceValue(p.price);
    if (f.minPrice && price && price < f.minPrice) return false;
    if (f.maxPrice && price && price > f.maxPrice) return false;
    if (f.collab === 'collab' && !p.collab) return false;
    if (f.collab === 'pinned' && !p.isPinned) return false;
    if (f.collab === 'mine' && !mine) return false;
    return true;
  }

  function sortProperties(list, sortMode) {
    const sorter = {
      newest: (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0),
      'price-asc': (a, b) => priceValue(a.price) - priceValue(b.price),
      'price-desc': (a, b) => priceValue(b.price) - priceValue(a.price),
      'area-asc': (a, b) => numericValue(a.area) - numericValue(b.area),
      'area-desc': (a, b) => numericValue(b.area) - numericValue(a.area),
      smart: (a, b) => Number(b.isPinned) - Number(a.isPinned) || Number(b.views || 0) - Number(a.views || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0)
    }[sortMode || 'smart'];
    return [...list].sort(sorter || sorter.smart);
  }

  function advancedFilteredProperties() {
    const f = advancedSearchValues();
    return sortProperties(visibleNetworkProperties().filter((p) => matchPropertyAdvanced(p, f)), f.sort);
  }

  function quickExploreProperties() {
    let list = visibleNetworkProperties();
    const qText = normalizeSearchText($('explore-quick-search')?.value || '');
    const qType = normalizeSearchText($('explore-quick-type')?.value || '');
    const qPrice = $('explore-quick-price')?.value || '';
    if (qText) list = list.filter((p) => normalizeSearchText([p.title, p.type, p.city, p.neighborhood, p.address, p.price, p.rooms, p.agency].join(' ')).includes(qText));
    if (qType) list = list.filter((p) => normalizeSearchText(p.type).includes(qType));
    if (qPrice) {
      if (qPrice.startsWith('more-')) {
        const min = Number(qPrice.replace('more-', '')) || 0;
        list = list.filter((p) => priceValue(p.price) >= min);
      } else {
        const max = Number(qPrice) || 0;
        list = list.filter((p) => !priceValue(p.price) || priceValue(p.price) <= max);
      }
    }
    return sortProperties(list, 'newest');
  }

  function renderPropertyExpiryAlerts(my) {
    if (page !== 'panel') return;
    ensurePropertyExpiryStyle();
    const dashboard = $('panel-dashboard');
    if (!dashboard) return;
    let box = $('mk-property-expiry-alerts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'mk-property-expiry-alerts';
      box.className = 'mk-expiry-alerts';
      dashboard.insertBefore(box, dashboard.firstChild);
    }
    const items = (my || myProperties()).filter((p) => { const info = propertyLifecycleInfo(p); return String(p.status || '').toLowerCase() === 'expired' || info.daysLeft <= PROPERTY_WARNING_DAYS; });
    if (!items.length) { box.style.display = 'none'; return; }
    box.style.display = 'block';
    box.innerHTML = `<h3>یادآوری اعتبار فایل‌های ملکی</h3><p>هر فایل بعد از ${toFa(PROPERTY_TTL_DAYS)} روز از اکسپلور حذف می‌شود. برای دیده‌شدن بیشتر می‌توانید فایل را پین کنید یا دوباره ثبت کنید.</p><div class="mk-expiry-list">${items.map((p) => {
      const info = propertyLifecycleInfo(p);
      const expired = String(p.status || '').toLowerCase() === 'expired' || info.daysLeft <= 0;
      const text = expired ? 'این فایل از اکسپلور حذف شده و نیاز به ثبت دوباره دارد.' : `${toFa(info.daysLeft)} روز تا حذف خودکار از اکسپلور باقی مانده است.`;
      return `<div class="mk-expiry-item"><div><b>${escapeHTML(p.title)}</b><small>${escapeHTML(text)}</small></div><div class="mk-expiry-actions">${expired ? '' : `<button class="pin" onclick="openPinModal('${escapeHTML(p.id)}')">پیشنهاد پین</button>`}<button class="renew" onclick="republishProperty('${escapeHTML(p.id)}')">ثبت دوباره</button><button class="remove" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button></div></div>`;
    }).join('')}</div>`;
  }

  function renderPanelProperties() {
    if (page !== 'panel') return;
    const u = currentUser();
    const my = sortProperties(myProperties(), 'newest');
    const explore = quickExploreProperties();
    const adv = advancedFilteredProperties();

    const myGrid = $('my-props-grid');
    if (myGrid) myGrid.innerHTML = my.length ? my.map((p) => renderPropertyCard(p, 'my')).join('') : emptyBox('هنوز ملکی ثبت نکرده‌اید.');

    const exploreGrid = $('explore-grid');
    if (exploreGrid) {
      exploreGrid.innerHTML = explore.length ? explore.map((p) => renderPropertyCard(p, 'explore')).join('') : emptyBox('با این فیلتر، ملکی برای اکسپلور وجود ندارد.');
      setText('explore-result-count', `${toFa(explore.length)} ملک قابل مشاهده در شبکه`);
    }

    const advGrid = $('adv-search-grid');
    if (advGrid) {
      advGrid.innerHTML = adv.length ? adv.map((p) => renderPropertyCard(p, 'advanced')).join('') : emptyBox('نتیجه‌ای برای فیلترهای انتخاب‌شده پیدا نشد.');
      setText('adv-search-count', `${toFa(adv.length)} نتیجه`);
    }

    const recent = $('dashboard-recent-props');
    if (recent) {
      recent.innerHTML = my.slice(0, 4).map((p) => `
        <tr><td>${escapeHTML(p.title)}</td><td style="font-weight:700;color:var(--green)">${escapeHTML(p.price)}</td><td>${p.collab ? 'فعال' : 'خصوصی'}</td><td>${statusBadge(p.status)}</td></tr>
      `).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--muted2)">ملکی ثبت نشده است.</td></tr>`;
    }

    setText('my-props-count', toFa(my.length));
    setText('sold-count', toFa(my.filter((p) => p.status === 'sold').length));
    setText('rent-count', toFa(my.filter((p) => p.dealType === 'rent').length));
    setText('collab-count', toFa(allProperties().filter((p) => p.collab).length));
    setText('partners-count', toFa(readJSON(LS.users, []).filter((u) => u.role !== 'admin').length + 39));
    renderPropertyExpiryAlerts(my);
  }

  function emptyBox(text) {
    return `<div style="grid-column:1/-1;background:var(--white);border:1px dashed var(--border2);border-radius:14px;padding:24px;text-align:center;color:var(--muted);font-size:13px;">${escapeHTML(text)}</div>`;
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function findControlByLabel(root, labelPart) {
    const label = qa('label', root).find((l) => (l.textContent || '').replace(/\s+/g, ' ').includes(labelPart));
    if (!label) return null;
    const box = label.parentElement || root;
    return box.querySelector('input,select,textarea');
  }

  function valueByLabel(root, labelPart) {
    const el = findControlByLabel(root, labelPart);
    return el ? el.value.trim() : '';
  }

  function checkedValues(selector, root = document) {
    return qa(selector, root).filter((x) => x.checked).map((x) => x.value || x.nextElementSibling?.textContent?.trim() || 'on');
  }

  function collectPropertyForm(root) {
    const u = currentUser();
    const dealType = q('input[name="deal-type"]:checked', root)?.value || 'buy';
    const type = $('prop-type')?.value || valueByLabel(root, 'نوع ملک') || 'آپارتمان';
    const area = valueByLabel(root, 'متراژ');
    const bedrooms = valueByLabel(root, 'تعداد خواب') || 'بدون خواب';
    const province = valueByLabel(root, 'استان') || 'تهران';
    const neighborhood = valueByLabel(root, 'محله') || 'نامشخص';
    const buyPrice = valueByLabel(root, 'قیمت کل');
    const deposit = valueByLabel(root, 'مبلغ رهن');
    const rent = valueByLabel(root, 'اجاره ماهانه');
    const price = dealType === 'rent'
      ? `${deposit || 'رهن توافقی'} / ${rent || 'اجاره توافقی'}`
      : (buyPrice || 'قیمت توافقی');
    const title = `${type || 'ملک'} ${area ? toFa(area) + 'م' : ''} — ${neighborhood}`.replace(/\s+/g, ' ').trim();
    return normalizeProperty({
      id: `p_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      title,
      type,
      dealType,
      price,
      deposit,
      rent,
      area,
      rooms: bedrooms,
      year: valueByLabel(root, 'سال ساخت'),
      floor: valueByLabel(root, 'طبقه'),
      province,
      city: province,
      neighborhood,
      address: valueByLabel(root, 'آدرس دقیق') || `${province}، ${neighborhood}`,
      ownerName: valueByLabel(root, 'نام مالک'),
      ownerPhone: valueByLabel(root, 'شماره تماس مالک'),
      description: valueByLabel(root, 'توضیحات'),
      ownerId: u.uid,
      duplicateAllowed: ALLOW_DUPLICATE_PROPERTIES,
      ownerCode: u.code || u.uniqueCode,
      agency: u.agency,
      status: 'active',
      collab: $('collab-toggle')?.checked ?? true,
      isPinned: false,
      image: selectedPhotos[0]?.dataUrl || '',
      features: {
        deed: q('input[name="deed-type"]:checked', root)?.value || '',
        light: checkedValues('input[name="light"]:checked', root),
        amenities: checkedValues('input[type="checkbox"]:checked', root).filter((v) => !['on', 'shomali', 'jonobi', 'shargi', 'gharbi', 'dokaleh', 'other-light'].includes(v))
      }
    });
  }

  function clearPropertyForm() {
    const root = $('panel-add-prop');
    if (!root) return;
    qa('input, textarea', root).forEach((el) => {
      if (el.type === 'radio' || el.type === 'checkbox') return;
      el.value = '';
    });
    qa('select', root).forEach((el) => { el.selectedIndex = 0; });
    const buy = q('input[name="deal-type"][value="buy"]', root);
    if (buy) buy.checked = true;
    const collab = $('collab-toggle');
    if (collab) collab.checked = true;
    selectedPhotos = [];
    updatePhotoPreview();
    window.onDealTypeChange();
  }

  window.applyAdvancedSearch = function applyAdvancedSearch() {
    renderEverything();
    toast('سرچ پیشرفته اعمال شد.');
  };

  window.resetAdvancedSearch = function resetAdvancedSearch() {
    qa('.adv-search-control').forEach((el) => {
      if (el.tagName === 'SELECT') el.selectedIndex = 0;
      else el.value = '';
    });
    renderEverything();
    toast('فیلترهای سرچ پاک شد.');
  };

  window.submitProperty = async function submitProperty() {
    const root = $('panel-add-prop');
    if (!root) return;
    const prop = collectPropertyForm(root);
    if (!prop.type || !prop.area || !prop.neighborhood) {
      toast('نوع ملک، متراژ و محله را کامل کنید.', 'warn');
      return;
    }
    toast('در حال ذخیره ملک...');
    const images = await uploadPropertyImages(prop.id);
    if (images.length) {
      prop.images = images;
      prop.image = images[0];
    }
    // No duplicate check is performed here by design; repeated/identical files are saved as separate records.
    upsertLocalProperty(prop);
    await addRemote('properties', prop, prop.id);
    clearPropertyForm();
    showPanel('my-props', document.querySelectorAll('.sidebar-item')[1]);
    toast(firebaseReady ? 'ملک ذخیره و با Firebase همگام شد.' : 'ملک در حالت آفلاین ذخیره شد.');
  };

  window.removeProperty = async function removeProperty(id) {
    const propId = id || selectedPinPropertyId || q('[data-prop-id]')?.dataset?.propId;
    if (!propId) { toast('ملک انتخاب‌شده پیدا نشد.', 'warn'); return; }
    const target = allProperties().find((p) => p.id === propId);
    if (page === 'panel' && !isOwnProperty(target)) {
      toast('شما فقط می‌توانید ملک‌هایی را حذف کنید که خودتان ثبت کرده‌اید. ملک‌های اکسپلور قابل حذف نیستند.', 'error');
      return;
    }
    const list = getLocalProperties().filter((p) => p.id !== propId);
    setLocalProperties(list);
    renderEverything();
    await deleteRemote('properties', propId);
    toast('ملک حذف شد.');
  };

  window.republishProperty = async function republishProperty(id) {
    const propId = id || q('[data-prop-id]')?.dataset?.propId;
    const p = allProperties().find((x) => x.id === propId);
    if (!p) { toast('ملک انتخاب‌شده پیدا نشد.', 'warn'); return; }
    if (page === 'panel' && !isOwnProperty(p)) {
      toast('فقط ثبت‌کننده ملک می‌تواند آن را دوباره فعال کند.', 'error');
      return;
    }
    const now = Date.now();
    const updated = { ...p, status: 'active', collab: true, createdAt: now, expiresAt: now + PROPERTY_TTL_DAYS * DAY_MS, expiredAt: '', autoExpired: false, renewedAt: now };
    upsertLocalProperty(updated);
    await updateRemote('properties', updated.id, { status: 'active', collab: true, createdAt: updated.createdAt, expiresAt: updated.expiresAt, expiredAt: '', autoExpired: false, renewedAt: updated.renewedAt });
    toast('ملک دوباره ثبت و برای ۳۰ روز فعال شد.');
  };

  window.openCollabModal = function openCollabModal(id) {
    const p = allProperties().find((x) => x.id === id);
    selectedPinPropertyId = id;
    setText('collab-prop-name', p?.title || 'ملک انتخابی');
    openModal('collab-modal');
  };

  window.sendCollabRequest = async function sendCollabRequest() {
    const p = allProperties().find((x) => x.id === selectedPinPropertyId);
    const u = currentUser();
    const req = { id: `col_${Date.now()}`, propertyId: p?.id || '', property: p?.title || 'ملک انتخابی', from: u.agency, user: u.name, status: 'pending', createdAt: Date.now() };
    const services = readJSON(LS.services, []);
    services.unshift({ ...req, type: 'collab', title: 'درخواست همکاری', price: 0 });
    writeJSON(LS.services, services);
    await addRemote('collaboration_requests', req, req.id);
    closeModal('collab-modal');
    toast('درخواست همکاری ارسال شد.');
    renderEverything();
  };

  window.acceptCollab = () => toast('درخواست همکاری تایید شد.');
  window.rejectCollab = () => toast('درخواست همکاری رد شد.', 'warn');

  window.onDealTypeChange = function onDealTypeChange() {
    const val = q('input[name="deal-type"]:checked')?.value || 'buy';
    const rent = $('rent-fields');
    const buy = $('buy-fields');
    if (rent) rent.style.display = val === 'rent' ? 'block' : 'none';
    if (buy) buy.style.display = val === 'buy' ? 'block' : 'none';
  };

  window.toggleCollab = function toggleCollab() {
    const input = $('collab-toggle');
    if (!input) return;
    setTimeout(() => {
      const on = input.checked;
      const track = $('toggle-track');
      const thumb = $('toggle-thumb');
      if (track) track.style.background = on ? 'var(--green)' : '#ccd9cf';
      if (thumb) thumb.style.transform = on ? 'translateX(20px)' : 'translateX(0)';
    }, 0);
  };

  function updatePhotoPreview() {
    const wrap = $('preview-imgs');
    if (wrap) {
      wrap.innerHTML = selectedPhotos.map((p, i) => `
        <div class="preview-img"><img src="${p.dataUrl}" alt="عکس ${i + 1}"><span class="remove-img" onclick="removePreviewImage(${i})">×</span></div>
      `).join('');
    }
    const totalMb = selectedPhotos.reduce((s, p) => s + (p.size || 0), 0) / (1024 * 1024);
    const summary = $('photo-quality-summary');
    if (summary) summary.innerHTML = `<span class="photo-quality-pill">${toFa(selectedPhotos.length)} از ۵ عکس</span><span class="photo-quality-pill">${toFa(totalMb.toFixed(1))} مگابایت از ۱۰ مگابایت</span>`;
  }

  window.removePreviewImage = function removePreviewImage(i) {
    selectedPhotos.splice(i, 1);
    updatePhotoPreview();
  };

  window.previewFiles = function previewFiles(input) {
    const files = Array.from(input.files || []);
    processImageFiles(files);
    input.value = '';
  };

  window.handleDrop = function handleDrop(event) {
    event.preventDefault();
    const area = $('upload-area');
    if (area) area.style.borderColor = '';
    processImageFiles(Array.from(event.dataTransfer?.files || []));
  };

  function processImageFiles(files) {
    const err = $('upload-error');
    const allowed = files.filter((f) => f.type.startsWith('image/'));
    if (selectedPhotos.length + allowed.length > 5) {
      if (err) { err.style.display = 'block'; err.textContent = 'حداکثر ۵ عکس قابل انتخاب است.'; }
      toast('حداکثر ۵ عکس قابل انتخاب است.', 'warn');
      return;
    }
    allowed.forEach((file) => {
      if (file.size > 2 * 1024 * 1024) {
        toast(`حجم ${file.name} بیشتر از ۲ مگابایت است.`, 'warn');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        selectedPhotos.push({ name: file.name, size: file.size, dataUrl: reader.result });
        if (err) err.style.display = 'none';
        updatePhotoPreview();
      };
      reader.readAsDataURL(file);
    });
  }

  window.switchAuth = function switchAuth(mode) {
    const login = $('auth-login');
    const reg = $('auth-register');
    const tabs = qa('.auth-tab');
    if (login) login.classList.toggle('active', mode === 'login');
    if (reg) reg.classList.toggle('active', mode === 'register');
    tabs.forEach((t, i) => t.classList.toggle('active', (mode === 'login' && i === 0) || (mode === 'register' && i === 1)));
  };

  window.formatCode = function formatCode(input) {
    let v = (input.value || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (/^M\d/.test(v)) v = 'M-' + v.slice(1);
    input.value = v;
  };

  const normalizeLoginCode = (code) => normalizeCode(code);
  const isAdminCode = (code) => ['ADMIN', '1234'].includes(normalizeLoginCode(code));
  const isAgencyCode = (code) => /^M-\d{4}$/.test(normalizeLoginCode(code)) || /^MK-[A-Z0-9]{2,8}$/.test(normalizeLoginCode(code)) || /^ST-[A-Z0-9]{2,8}$/.test(normalizeLoginCode(code));
  const fallbackAdminUser = () => ({ uid: 'admin-demo', username: 'admin', uniqueCode: 'ADMIN', code: 'ADMIN', adminCode: 'ADMIN', role: 'admin', name: 'ادمین ملکینو', agency: 'مدیریت ملکینو', phone: '09000000000', plan: 'مدیریت', status: 'active' });

  async function findUserByCode(code) {
    const clean = String(code || '').trim().toUpperCase();
    const local = readJSON(LS.users, []).find((u) => {
      const fields = [u.uniqueCode, u.code, u.agencyCode, u.username, u.adminCode].filter(Boolean);
      return fields.some((v) => String(v).trim().toUpperCase() === clean);
    });
    if (local) return local;
    if (firebaseReady && FB?.db) {
      for (const field of ['uniqueCode', 'code', 'agencyCode', 'username', 'adminCode']) {
        try {
          const snap = await FB.getDocs(FB.query(FB.collection(FB.db, 'users'), FB.where(field, '==', clean)));
          if (!snap.empty) return { uid: snap.docs[0].id, ...snap.docs[0].data() };
        } catch (e) { console.warn('User lookup failed.', e); }
      }
    }
    return null;
  }

  function rememberLoggedInUser(user, enteredCode) {
    const normalized = {
      ...user,
      code: user.code || user.uniqueCode || enteredCode,
      uniqueCode: user.uniqueCode || user.code || enteredCode,
      role: user.role || 'consultant'
    };
    if (!trustedUserRecord(normalized)) throw new Error('کاربر غیرفعال یا نامعتبر است');
    writeJSON(LS.user, normalized);
    createAuthSession(normalized, enteredCode);
    upsertLocalUser(normalized);
    window.MELKINO_USER = normalized;
    if (normalized.role === 'admin') writeJSON(LS.admin, normalized);
    else localStorage.removeItem(LS.admin);
    resetFailedLogin();
    renderIndexStats();
    return normalized;
  }

  function routeAfterCodeLogin(user) {
    if (user?.role === 'marketer') {
      toast('ورود بازاریاب انجام شد.');
      if (page !== 'marketer') location.href = 'marketer.html';
      return;
    }
    if (user?.role === 'staff') {
      toast('ورود کارمند انجام شد.');
      if (page !== 'staff') location.href = 'staff.html?code=' + encodeURIComponent(user.code || user.uniqueCode || '');
      return;
    }
    if (user?.role === 'admin') {
      toast('ورود ادمین انجام شد.');
      if (page !== 'admin') location.href = 'admin.html';
      else document.body.classList.remove('admin-locked');
      return;
    }
    if (page === 'admin') {
      toast('این کد مربوط به بنگاه‌دار است؛ در حال انتقال به پنل.', 'warn');
      location.href = 'panel.html';
      return;
    }
    const screen = $('login-screen');
    if (screen) screen.style.display = 'none';
    bindUserProfile(user);
    renderEverything();
    activatePanelFromHash();
    toast('ورود انجام شد.');
  }

  window.doLogin = async function doLogin() {
    const code = normalizeLoginCode($('login-code')?.value || '');
    if (isLoginLocked()) {
      const state = failedLoginState();
      const min = Math.ceil((Number(state.lockedUntil || 0) - Date.now()) / 60000);
      toast(`به دلیل تلاش‌های ناموفق، ورود تا حدود ${toFa(min)} دقیقه قفل است.`, 'error');
      return;
    }
    let user = null;

    // مسیر ادمین کاملاً جداست؛ فقط دو کد زیر ادمین هستند.
    if (isAdminCode(code)) {
      user = readJSON(LS.users, []).find((u) => u.role === 'admin') || fallbackAdminUser();
      user = { ...fallbackAdminUser(), ...user, role: 'admin', code: 'ADMIN', uniqueCode: user.uniqueCode || '1234', adminCode: user.adminCode || 'ADMIN' };
      const normalized = rememberLoggedInUser(user, code);
      routeAfterCodeLogin(normalized);
      return;
    }

    // هر کد M-XXXX باید بنگاه‌دار باشد و هرگز نباید به ادمین برود.
    if (isAgencyCode(code)) {
      if (code.startsWith('MK-')) {
        const mk = findLocalMarketerByCode(code);
        user = marketerUserFromRecord(code, mk);
      } else if (code.startsWith('ST-')) {
        const staffList = readJSON('melkino_staff_employees', []);
        const st = staffList.find((e) => normalizeCode(e.code) === code && String(e.status || 'active') !== 'inactive') || (code === 'ST-1001' ? { id:'emp_demo_phone', name:'پشتیبان تلفنی تست', code:'ST-1001', role:'phone_support', department:'پشتیبانی تلفنی', status:'active' } : null);
        if (!st) { toast('کد کارمند معتبر نیست یا غیرفعال شده است.', 'error'); return; }
        user = { uid: st.id || `st_${code}`, name: st.name || 'کارمند ملکینو', agency: 'تیم ملکینو', phone: st.phone || '', code, uniqueCode: code, agencyCode: code, role: 'staff', staffRole: st.role || 'phone_support', department: st.department || '', phoneScope: st.phoneScope || 'agencies', status: 'active' };
      } else {
        user = findLocalUserByCode(code) || (await findUserByCode(code));
        if (!user || user.role === 'admin' || String(user.status || 'active').toLowerCase() === 'inactive') {
          recordFailedLogin(code, 'agency_code_not_found_or_inactive');
          toast('کد بنگاه‌دار معتبر نیست یا غیرفعال شده است.', 'error');
          return;
        }
        user = { ...fallbackAgencyUser(code), ...user, role: 'consultant', code: code, uniqueCode: code };
      }
      const normalized = rememberLoggedInUser(user, code);
      routeAfterCodeLogin(normalized);
      return;
    }

    recordFailedLogin(code, 'bad_format');
    toast('کد ورود معتبر نیست یا دسترسی آن غیرفعال شده است.', 'error');
  };

  window.submitRegister = async function submitRegister() {
    const name = $('reg-name')?.value?.trim();
    const agency = $('reg-agency')?.value?.trim();
    const phone = $('reg-phone')?.value?.trim();
    const city = $('reg-city')?.value?.trim();
    const plan = $('reg-plan')?.selectedOptions?.[0]?.textContent?.trim() || 'حرفه‌ای';
    if (!name || !agency || !phone || !city) {
      toast('اطلاعات ضروری ثبت‌نام را کامل کنید.', 'warn');
      return;
    }
    const code = `M-${Math.floor(1000 + Math.random() * 9000)}`;
    const user = { uid: `u_${Date.now()}`, name, agency, phone, city, plan, code, uniqueCode: code, role: 'consultant', status: 'active' };
    const users = readJSON(LS.users, []);
    users.push(user);
    writeJSON(LS.users, users);
    renderEverything();
    await addRemote('users', user, user.uid);
    setText('pending-phone', phone);
    setText('new-user-code', code);
    q('#reg-step1') && (q('#reg-step1').style.display = 'none');
    q('#reg-step2') && (q('#reg-step2').style.display = 'none');
    q('#reg-step3') && (q('#reg-step3').style.display = 'block');
    qa('.reg-step').forEach((el) => el.classList.add('active'));
    toast('ثبت‌نام دمو تایید شد و کد ساخته شد.');
  };

  window.loginWithNewCode = function loginWithNewCode() {
    const code = $('new-user-code')?.textContent?.trim();
    if ($('login-code')) $('login-code').value = code || 'M-4821';
    window.doLogin();
  };

  window.approveRegistration = function approveRegistration() {
    const code = `M-${Math.floor(1000 + Math.random() * 9000)}`;
    setText('new-user-code', code);
    const notif = $('admin-notif-panel');
    if (notif) notif.style.display = 'none';
    toast(`ثبت‌نام تایید شد. کد: ${code}`);
  };
  window.rejectRegistration = function rejectRegistration() { const n = $('admin-notif-panel'); if (n) n.style.display = 'none'; toast('درخواست ثبت‌نام رد شد.', 'warn'); };

  function bindUserProfile(user = currentUser()) {
    user = { ...fallbackAgencyUser(user.code || user.uniqueCode || 'M-4821'), ...user };
    const code = user.code || user.uniqueCode || 'M-4821';
    const days = Number(user.remainingDays ?? 22);
    setText('welcome-text', `سلام، ${user.name || 'همکار عزیز'}!`);
    setText('topbar-sub', `خوش آمدید، ${user.name || 'همکار عزیز'} — ${user.agency || ''}`);
    setText('sub-days-text', `${toFa(days)} روز باقی‌مانده`);
    setText('user-page-code-badge', code);
    setText('profile-plan-name', user.plan || 'حرفه‌ای');
    setText('profile-plan-price', user.planPrice || (user.planKey === 'basic' ? '۲ میلیون تومان / ماه' : user.planKey === 'vip' ? '۱۰ میلیون تومان / ماه' : user.planKey === 'marketer' ? 'دسترسی بازاریاب' : '۵ میلیون تومان / ماه'));
    qa('.user-name').forEach((n) => { n.textContent = user.name || 'کاربر ملکینو'; });
    qa('.user-code').forEach((n) => { n.textContent = code; });
    qa('.user-avatar,.profile-avatar-big').forEach((n) => { n.textContent = (user.name || 'م').trim().charAt(0); });
    qa('.profile-name').forEach((n) => { n.textContent = user.name || 'کاربر ملکینو'; });
    qa('.profile-code').forEach((n) => { n.textContent = `کد: ${code}`; });
    qa('.profile-plan').forEach((n) => { n.textContent = `${user.plan || 'حرفه‌ای'} — ${toFa(days)} روز باقی‌مانده`; });
    qa('.sub-status-val').forEach((n) => { n.textContent = user.plan || 'حرفه‌ای'; });
    const nameInput = $('profile-name-input'); if (nameInput) nameInput.value = user.name || '';
    const agencyInput = $('profile-agency-input'); if (agencyInput) agencyInput.value = user.agency || '';
    const phoneInput = $('profile-phone-input'); if (phoneInput) phoneInput.value = user.phone || '';
    const proTitle = $('pro-page-preview-title'); if (proTitle) proTitle.textContent = user.agency || 'بنگاه ملکینو';
    const link = $('user-page-link'); if (link) link.value = `melkino.ir/a/${code}`;
    if (user.role === 'marketer') {
      qa('.sidebar-item').forEach((item) => {
        const txt = item.textContent || '';
        if (/ملک‌های من|ثبت ملک|اکسپلور|سرچ پیشرفته|همکاری‌ها/.test(txt)) item.style.display = 'none';
      });
    }
  }

  window.saveProfile = function saveProfile() {
    const user = currentUser();
    user.name = $('profile-name-input')?.value?.trim() || user.name;
    user.agency = $('profile-agency-input')?.value?.trim() || user.agency;
    user.phone = $('profile-phone-input')?.value?.trim() || user.phone;
    writeJSON(LS.user, user);
    upsertLocalUser(user);
    bindUserProfile(user);
    renderEverything();
    toast('پروفایل ذخیره شد.');
  };

  window.copyUserPageLink = async function copyUserPageLink() {
    const text = $('user-page-link')?.value || 'melkino.ir/a/M-4821';
    try { await navigator.clipboard.writeText(text); toast('لینک کپی شد.'); }
    catch { prompt('لینک صفحه:', text); }
  };

  window.openUserPageLink = function openUserPageLink() {
    const text = $('user-page-link')?.value || 'melkino.ir/a/M-4821';
    window.open(text.startsWith('http') ? text : `https://${text}`, '_blank');
  };

  window.requestProAgencyPageUpgrade = async function requestProAgencyPageUpgrade() {
    const u = currentUser();
    const pages = readJSON(LS.pages, []);
    pages.unshift({ id: `pg_${Date.now()}`, agency: u.agency, user: u.name, code: u.code, status: 'pending', income: 2500000 });
    writeJSON(LS.pages, pages);
    await addRemote('agency_pages', pages[0], pages[0].id);
    setText('pro-agency-status-badge', 'در انتظار تایید');
    toast('درخواست صفحه حرفه‌ای ثبت شد.');
  };

  window.saveProAgencyPageSettings = function saveProAgencyPageSettings() { toast('تنظیمات صفحه حرفه‌ای ذخیره شد.'); };

  window.updateSalesServicePrice = function updateSalesServicePrice() {
    const select = $('sales-service-type');
    const price = $('sales-service-price');
    const prices = { photo: '۱,۵۰۰,۰۰۰ تومان', entry: '۷۰۰,۰۰۰ تومان', 'sales-plan': '۳,۰۰۰,۰۰۰ تومان', pin: '۴۰۰,۰۰۰ تومان', propage: '۲,۵۰۰,۰۰۰ تومان' };
    if (price) price.value = prices[select?.value] || 'قابل محاسبه';
  };

  window.submitSalesServiceRequest = async function submitSalesServiceRequest() {
    const u = currentUser();
    const type = $('sales-service-type')?.value || 'service';
    const title = $('sales-service-property')?.value?.trim();
    if (!title) { toast('عنوان ملک یا درخواست را وارد کنید.', 'warn'); return; }
    const item = { id: `svc_${Date.now()}`, type, title, property: title, phone: $('sales-service-phone')?.value || u.phone, address: $('sales-service-address')?.value || '', user: u.name, code: u.code, priceText: $('sales-service-price')?.value || '', status: 'pending', createdAt: Date.now() };
    const list = readJSON(LS.services, []);
    list.unshift(item);
    writeJSON(LS.services, list);
    await addRemote('service_requests', item, item.id);
    renderServiceListPanel();
    toast('درخواست خدمات ثبت شد.');
  };

  function renderServiceListPanel() {
    const list = readJSON(LS.services, []).slice(0, 5);
    const box = $('sales-service-list-dashboard');
    if (box) box.innerHTML = list.map((s) => `<div style="padding:10px 0;border-bottom:1px solid var(--border);"><strong>${escapeHTML(s.title || s.property)}</strong><div style="font-size:11px;color:var(--muted2);margin-top:3px;">${escapeHTML(s.priceText || faNumber(s.price || 0) + ' تومان')} — ${s.status === 'approved' ? 'تایید شده' : 'در انتظار'}</div></div>`).join('') || '<div style="color:var(--muted2);font-size:12px;">درخواستی ثبت نشده است.</div>';
  }

  function chatUserKey(user) {
    return String(user?.code || user?.uniqueCode || user?.agencyCode || user?.uid || 'guest').toUpperCase();
  }

  function readChats() { return readJSON(LS.chats, []); }
  function writeChats(list) { writeJSON(LS.chats, list); }

  function chatTime(ts) {
    try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts || Date.now())); }
    catch { return new Date(ts || Date.now()).toLocaleString(); }
  }

  function messageBubble(m, adminView = false) {
    const isAdmin = m.from === 'admin';
    const align = isAdmin ? 'flex-start' : 'flex-end';
    const bg = isAdmin ? '#eef7f1' : '#fff';
    const color = isAdmin ? 'var(--green)' : 'var(--dark)';
    const label = isAdmin ? 'ادمین' : escapeHTML(m.userName || 'کاربر');
    return `<div style="display:flex;justify-content:${align};margin:8px 0;"><div style="max-width:82%;background:${bg};border:1px solid var(--border);border-radius:16px;padding:10px 12px;color:${color};box-shadow:0 3px 12px rgba(0,0,0,.03);"><div style="font-size:11px;font-weight:900;margin-bottom:4px;opacity:.75;">${label} — ${chatTime(m.createdAt)}</div><div style="font-size:13px;line-height:1.85;">${escapeHTML(m.text)}</div></div></div>`;
  }

  function renderUserSupportChat(scope = 'panel') {
    const box = $(`support-chat-list-${scope}`);
    if (!box) return;
    const u = currentUser();
    const code = chatUserKey(u);
    const messages = readChats().filter((m) => String(m.userCode || '').toUpperCase() === code).sort((a,b) => Number(a.createdAt||0) - Number(b.createdAt||0));
    box.innerHTML = messages.map((m) => messageBubble(m)).join('') || '<div style="color:var(--muted2);font-size:12px;padding:10px;">هنوز پیامی ثبت نشده است.</div>';
    box.scrollTop = box.scrollHeight;
  }

  window.sendSupportChat = function sendSupportChat(scope = 'panel') {
    const input = $(`support-chat-input-${scope}`);
    const text = input?.value?.trim();
    if (!text) return;
    const u = currentUser();
    const item = {
      id: `chat_${Date.now()}`,
      userCode: chatUserKey(u),
      userId: u.uid || '',
      userName: u.name || 'کاربر ملکینو',
      agency: u.agency || '',
      phone: u.phone || '',
      from: 'user',
      text,
      status: 'unread',
      createdAt: Date.now()
    };
    const list = readChats();
    list.push(item);
    writeChats(list);
    input.value = '';
    renderUserSupportChat(scope);
    renderAdminSupportCenter();
    toast('پیام ارسال شد.');
  };

  window.submitSupportTicket = async function submitSupportTicket(scope = 'panel') {
    const title = $(`ticket-title-${scope}`)?.value?.trim();
    const desc = $(`ticket-desc-${scope}`)?.value?.trim();
    if (!title) { toast('عنوان تیکت را وارد کنید.', 'warn'); return; }
    const u = currentUser();
    const ticket = {
      id: `tic_${Date.now()}`,
      title,
      desc,
      category: $(`ticket-category-${scope}`)?.value || '',
      priority: $(`ticket-priority-${scope}`)?.value || 'عادی',
      user: u.name,
      agency: u.agency || '',
      userCode: chatUserKey(u),
      phone: u.phone || '',
      status: 'open',
      replies: [],
      createdAt: Date.now()
    };
    const list = readJSON(LS.tickets, []);
    list.unshift(ticket);
    writeJSON(LS.tickets, list);
    await addRemote('support_tickets', ticket, ticket.id);
    renderTickets();
    renderAdminSupportCenter();
    toast('تیکت ثبت شد.');
  };

  function ticketStatusLabel(status) {
    const s = String(status || 'open');
    if (s === 'answered') return '<span class="badge badge-green">پاسخ داده‌شده</span>';
    if (s === 'closed') return '<span class="badge badge-red">بسته‌شده</span>';
    return '<span class="badge badge-orange">باز</span>';
  }

  function renderTickets() {
    const u = currentUser();
    const code = chatUserKey(u);
    const list = readJSON(LS.tickets, []).filter((t) => !t.userCode || String(t.userCode).toUpperCase() === code || page === 'admin');
    setText('support-ticket-count', `${toFa(list.length)} تیکت`);
    const box = $('support-ticket-list');
    if (box) box.innerHTML = list.map((t) => {
      const lastReply = Array.isArray(t.replies) && t.replies.length ? `<div style="margin-top:8px;background:var(--greenlight);border-radius:12px;padding:9px;color:var(--green);font-size:12px;line-height:1.8;"><strong>پاسخ ادمین:</strong> ${escapeHTML(t.replies[t.replies.length-1].text || '')}</div>` : '';
      return `<div style="padding:12px;border-bottom:1px solid var(--border);"><strong>${escapeHTML(t.title)}</strong><div style="font-size:11px;color:var(--muted2);margin-top:3px;">${escapeHTML(t.priority || 'عادی')} — ${t.status === 'closed' ? 'بسته‌شده' : t.status === 'answered' ? 'پاسخ داده‌شده' : 'باز'}</div>${lastReply}</div>`;
    }).join('') || '<div style="color:var(--muted2);font-size:12px;">هنوز تیکتی ثبت نشده است.</div>';
    renderUserSupportChat('panel');
    renderUserSupportChat('dashboard');
  }

  function adminChatGroups() {
    const messages = readChats().slice().sort((a,b) => Number(b.createdAt||0) - Number(a.createdAt||0));
    const map = new Map();
    messages.forEach((m) => {
      const key = String(m.userCode || 'guest').toUpperCase();
      if (!map.has(key)) map.set(key, { code: key, userName: m.userName || 'کاربر', agency: m.agency || '', phone: m.phone || '', last: m, count: 0, unread: 0 });
      const g = map.get(key);
      g.count += 1;
      if (m.from === 'user' && m.status !== 'read') g.unread += 1;
      if (Number(m.createdAt||0) > Number(g.last?.createdAt||0)) g.last = m;
    });
    return Array.from(map.values()).sort((a,b) => Number(b.last?.createdAt||0) - Number(a.last?.createdAt||0));
  }

  window.selectAdminChat = function selectAdminChat(code) {
    selectedAdminChatCode = String(code || '').toUpperCase();
    const list = readChats();
    list.forEach((m) => { if (String(m.userCode || '').toUpperCase() === selectedAdminChatCode && m.from === 'user') m.status = 'read'; });
    writeChats(list);
    renderAdminSupportCenter();
  };

  window.sendAdminChatReply = function sendAdminChatReply() {
    const input = $('admin-chat-reply-input');
    const text = input?.value?.trim();
    if (!selectedAdminChatCode) { toast('اول یک گفتگو را انتخاب کن.', 'warn'); return; }
    if (!text) return;
    const group = adminChatGroups().find((g) => g.code === selectedAdminChatCode) || {};
    const item = { id: `chat_${Date.now()}`, userCode: selectedAdminChatCode, userName: group.userName || 'کاربر', agency: group.agency || '', phone: group.phone || '', from: 'admin', text, status: 'sent', createdAt: Date.now() };
    const list = readChats();
    list.push(item);
    writeChats(list);
    input.value = '';
    renderAdminSupportCenter();
    toast('پاسخ چت ارسال شد.');
  };

  window.openAdminTicketReply = function openAdminTicketReply(id) {
    const list = readJSON(LS.tickets, []);
    const t = list.find((x) => x.id === id);
    if (!t) return;
    selectedAdminTicketId = id;
    const box = $('admin-ticket-reply-box'); if (box) box.style.display = 'block';
    setText('admin-ticket-reply-title', `${t.title} — ${t.user || 'کاربر'} ${t.userCode ? '(' + t.userCode + ')' : ''}`);
    setText('admin-ticket-reply-desc', t.desc || 'بدون توضیحات');
    const txt = $('admin-ticket-reply-text'); if (txt) txt.value = '';
  };

  window.closeAdminTicketReplyBox = function closeAdminTicketReplyBox() {
    selectedAdminTicketId = null;
    const box = $('admin-ticket-reply-box'); if (box) box.style.display = 'none';
  };

  window.saveAdminTicketReply = async function saveAdminTicketReply(status = 'answered') {
    if (!selectedAdminTicketId) { toast('تیکتی انتخاب نشده است.', 'warn'); return; }
    const reply = $('admin-ticket-reply-text')?.value?.trim();
    if (!reply) { toast('متن پاسخ را وارد کن.', 'warn'); return; }
    const list = readJSON(LS.tickets, []);
    const idx = list.findIndex((x) => x.id === selectedAdminTicketId);
    if (idx === -1) return;
    list[idx].replies = Array.isArray(list[idx].replies) ? list[idx].replies : [];
    list[idx].replies.push({ from: 'admin', text: reply, createdAt: Date.now() });
    list[idx].status = status;
    list[idx].answeredAt = Date.now();
    writeJSON(LS.tickets, list);
    await updateRemote('support_tickets', list[idx].id, list[idx]);
    closeAdminTicketReplyBox();
    renderTickets();
    renderAdminSupportCenter();
    toast(status === 'closed' ? 'پاسخ ثبت شد و تیکت بسته شد.' : 'پاسخ تیکت ثبت شد.');
  };

  window.renderAdminSupportCenter = function renderAdminSupportCenter() {
    if (page !== 'admin' && !$('panel-support-center')) return;
    const chats = readChats();
    const tickets = readJSON(LS.tickets, []);
    const openTickets = tickets.filter((t) => !['answered','closed'].includes(String(t.status || 'open')));
    setText('admin-chat-count', toFa(adminChatGroups().length));
    setText('admin-ticket-count', toFa(tickets.length));
    setText('admin-ticket-open-count', toFa(openTickets.length));
    setText('admin-ticket-answered-count', toFa(tickets.filter((t) => String(t.status) === 'answered').length));
    setText('admin-support-sidebar-badge', toFa(openTickets.length + chats.filter((m) => m.from === 'user' && m.status !== 'read').length));
    const usersBox = $('admin-chat-users');
    const groups = adminChatGroups();
    if (!selectedAdminChatCode && groups[0]) selectedAdminChatCode = groups[0].code;
    if (usersBox) usersBox.innerHTML = groups.map((g) => `<button type="button" onclick="selectAdminChat('${escapeHTML(g.code)}')" style="width:100%;border:0;border-bottom:1px solid var(--border);background:${g.code === selectedAdminChatCode ? '#e8f4ec' : 'transparent'};padding:12px;text-align:right;cursor:pointer;font-family:inherit;"><div style="display:flex;justify-content:space-between;gap:8px;"><strong>${escapeHTML(g.userName || g.code)}</strong>${g.unread ? `<span class="badge badge-orange">${toFa(g.unread)} جدید</span>` : ''}</div><div style="font-size:11px;color:var(--muted2);margin-top:4px;">${escapeHTML(g.agency || g.phone || g.code)}</div><div style="font-size:11px;color:var(--muted);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(g.last?.text || '')}</div></button>`).join('') || '<div style="padding:14px;color:var(--muted2);font-size:12px;">هنوز گفتگویی ثبت نشده است.</div>';
    const selected = groups.find((g) => g.code === selectedAdminChatCode);
    setText('admin-chat-title', selected ? `${selected.userName || selected.code}` : 'یک گفتگو را انتخاب کن');
    setText('admin-chat-subtitle', selected ? `${selected.agency || 'بدون نام بنگاه'} — ${selected.phone || selected.code}` : 'برای پاسخ‌گویی، از لیست سمت راست یک کاربر را انتخاب کن.');
    const msgBox = $('admin-chat-messages');
    if (msgBox) {
      const msgs = selectedAdminChatCode ? chats.filter((m) => String(m.userCode || '').toUpperCase() === selectedAdminChatCode).sort((a,b) => Number(a.createdAt||0) - Number(b.createdAt||0)) : [];
      msgBox.innerHTML = msgs.map((m) => messageBubble(m, true)).join('') || '<div style="color:var(--muted2);font-size:12px;text-align:center;padding:32px;">گفتگویی انتخاب نشده است.</div>';
      msgBox.scrollTop = msgBox.scrollHeight;
    }
    const qText = ($('admin-ticket-search')?.value || '').trim().toLowerCase();
    const f = $('admin-ticket-filter')?.value || 'all';
    const rows = tickets.filter((t) => {
      const status = String(t.status || 'open');
      const hay = [t.title,t.user,t.userCode,t.agency,t.phone,t.desc].join(' ').toLowerCase();
      return (f === 'all' || status === f) && (!qText || hay.includes(qText));
    });
    const tbody = $('admin-ticket-tbody');
    if (tbody) tbody.innerHTML = rows.map((t) => `<tr><td><strong>${escapeHTML(t.title)}</strong><div style="font-size:11px;color:var(--muted2);margin-top:4px;">${escapeHTML((t.desc || '').slice(0,80))}</div></td><td>${escapeHTML(t.user || '—')}<div style="font-size:11px;color:var(--muted2)" dir="ltr">${escapeHTML(t.userCode || '')}</div></td><td>${escapeHTML(t.priority || 'عادی')}</td><td>${ticketStatusLabel(t.status)}</td><td><button class="tbl-btn tbl-btn-green" onclick="openAdminTicketReply('${escapeHTML(t.id)}')">پاسخ</button></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted2);">تیکتی یافت نشد.</td></tr>';
  };

  window.seedAdminSupportDemo = function seedAdminSupportDemo() {
    const chats = readChats();
    chats.push({ id: `chat_${Date.now()}`, userCode: 'M-4821', userName: 'علی رضایی', agency: 'بنگاه پارس', phone: '09120000000', from: 'user', text: 'سلام، برای ثبت عکس ملک خطا می‌دهد. لطفاً بررسی کنید.', status: 'unread', createdAt: Date.now() });
    writeChats(chats);
    const tickets = readJSON(LS.tickets, []);
    tickets.unshift({ id: `tic_${Date.now()}`, title: 'مشکل در ثبت عکس ملک', desc: 'هنگام آپلود عکس، پیام خطای حجم نمایش داده می‌شود.', priority: 'فوری', user: 'علی رضایی', agency: 'بنگاه پارس', userCode: 'M-4821', phone: '09120000000', status: 'open', replies: [], createdAt: Date.now() });
    writeJSON(LS.tickets, tickets);
    renderAdminSupportCenter();
    toast('نمونه چت و تیکت اضافه شد.');
  };

  window.openModal = function openModal(id) { const el = $(id); if (el) el.classList.add('open'); };
  window.closeModal = function closeModal(id) { const el = $(id); if (el) el.classList.remove('open'); };
  window.closeRenewModal = () => closeModal('renew-modal');
  window.closePinModal = () => closeModal('pin-modal');
  window.closeInvoiceModal = () => { const el = $('invoice-modal-wrap'); if (el) el.classList.remove('open'); };

  window.openRenewModal = function openRenewModal() { openModal('renew-modal'); };
  window.selectRenewPlan = function selectRenewPlan(el, label, amount) {
    qa('.renew-plan').forEach((p) => p.style.outline = 'none');
    if (el) el.style.outline = '2px solid var(--green)';
    setText('renew-plan-label', label);
    setText('renew-amount', amount);
    const row = $('renew-pay-row'); if (row) row.style.display = 'block';
  };
  window.goToPayment = function goToPayment() {
    closeRenewModal();
    const invoice = $('invoice-modal-wrap');
    if (invoice) invoice.classList.add('open');
    setText('invoice-number', `MK-${Date.now().toString().slice(-6)}`);
    setText('invoice-date', nowFaDate());
    setText('invoice-name', currentUser().name);
    setText('invoice-agency', currentUser().agency);
    setText('invoice-code', currentUser().code || currentUser().uniqueCode);
    setText('invoice-plan', $('renew-plan-label')?.textContent || 'حرفه‌ای');
    setText('invoice-tracking', Math.floor(100000 + Math.random() * 900000));
    setText('invoice-amount', $('renew-amount')?.textContent || '۵,۰۰۰,۰۰۰ تومان');
    toast('پرداخت دمو ثبت شد و فاکتور ساخته شد.');
  };
  window.printInvoice = () => window.print();

  window.openPinModal = function openPinModal(id) {
    const target = allProperties().find((p) => p.id === id);
    if (page === 'panel' && !isOwnProperty(target)) {
      toast('پین کردن فقط برای ملک‌هایی مجاز است که خودتان ثبت کرده‌اید. ملک‌های اکسپلور قابل پین نیستند.', 'error');
      return;
    }
    selectedPinPropertyId = id;
    selectedPinPlan = null;
    const row = $('pin-confirm-row'); if (row) row.style.display = 'none';
    openModal('pin-modal');
  };
  window.selectPinPlan = function selectPinPlan(el, days, cost) {
    selectedPinPlan = { days: Number(days), cost };
    qa('.pin-plan').forEach((p) => p.style.outline = 'none');
    if (el) el.style.outline = '2px solid var(--green)';
    const row = $('pin-confirm-row'); if (row) row.style.display = 'block';
  };
  window.doPinConfirm = async function doPinConfirm() {
    if (!selectedPinPropertyId || !selectedPinPlan) { toast('پلن پین را انتخاب کنید.', 'warn'); return; }
    const list = getLocalProperties();
    const idx = list.findIndex((p) => p.id === selectedPinPropertyId);
    if (idx >= 0) {
      if (page === 'panel' && !isOwnProperty(list[idx])) {
        toast('پین کردن فقط برای ملک‌هایی مجاز است که خودتان ثبت کرده‌اید.', 'error');
        closePinModal();
        return;
      }
      list[idx].isPinned = true;
      list[idx].package = `${toFa(selectedPinPlan.days)} روز`;
      list[idx].pinnedUntil = Date.now() + selectedPinPlan.days * 86400000;
      setLocalProperties(list);
      await updateRemote('properties', selectedPinPropertyId, { isPinned: true, package: list[idx].package, pinnedUntil: list[idx].pinnedUntil });
    }
    closePinModal();
    renderEverything();
    toast('ملک پین شد.');
  };


  function routeUrl(name) {
    const map = {
      home: 'index.html', index: 'index.html', landing: 'index.html',
      panel: 'panel.html', login: 'panel.html', register: 'panel.html#register',
      add: 'panel.html#add-prop', addProp: 'panel.html#add-prop', myProps: 'panel.html#my-props',
      explore: 'panel.html#explore', collabs: 'panel.html#collabs', profile: 'panel.html#profile',
      support: 'panel.html#support', notifs: 'panel.html#notifs',
      admin: 'admin.html', members: 'admin.html#members', codes: 'admin.html#codes',
      properties: 'admin.html#properties', services: 'admin.html#services', pinned: 'admin.html#pinned',
      subscriptions: 'admin.html#subscriptions'
    };
    return map[name] || name || 'index.html';
  }

  window.goPage = function goPage(name) {
    location.href = routeUrl(name);
  };

  window.safeNav = function safeNav(url) {
    if (!url || url === '#') return false;
    location.href = url;
    return false;
  };

  function activatePanelFromHash() {
    const id = decodeURIComponent((location.hash || '').replace(/^#/, '')).trim();
    if (!id || id === 'register') return;
    const target = document.getElementById(`panel-${id}`) || document.getElementById(id);
    if (!target) return;
    const item = Array.from(document.querySelectorAll('.sidebar-item')).find((el) => (el.getAttribute('onclick') || '').includes(`'${id}'`) || (el.getAttribute('onclick') || '').includes(`\"${id}\"`));
    window.showPanel(id, item || null);
  }

  window.showPanel = function showPanel(id, el) {
    qa('.panel').forEach((p) => p.classList.remove('active'));
    const panel = $(`panel-${id}`) || $(id);
    if (panel) panel.classList.add('active');
    qa('.sidebar-item').forEach((s) => s.classList.remove('active'));
    if (el && el.classList) el.classList.add('active');
    const titles = {
      dashboard: ['داشبورد', 'خلاصه وضعیت و فعالیت‌ها'],
      'my-props': ['ملک‌های من', 'مدیریت فایل‌های ثبت‌شده'],
      'add-prop': ['ثبت ملک جدید', 'اطلاعات ملک را کامل کنید'],
      explore: ['اکسپلور', 'ملک‌های قابل همکاری'],
      'advanced-search': ['سرچ پیشرفته', 'فیلتر دقیق ملک‌ها و فایل‌های همکاری'],
      collabs: ['همکاری‌ها', 'درخواست‌ها و همکاری‌های فعال'],
      profile: ['پروفایل', 'اطلاعات بنگاه و اشتراک'],
      support: ['پشتیبانی', 'چت و تیکت‌ها'],
      'support-center': ['چت آنلاین و تیکت‌ها', 'پاسخ‌گویی به کاربران و مدیریت تیکت‌ها'],
      notifs: ['اعلان‌ها', 'رویدادهای اخیر'],
      members: ['لیست اعضا', 'مدیریت بنگاه‌داران'],
      codes: ['مدیریت کدها', 'صدور کد اختصاصی'],
      'user-assist': ['پشتیبانی بنگاه', 'ثبت فایل به نام کاربر'],
      marketers: ['بازاریاب‌ها', 'مدیریت معرف‌ها'],
      expiring: ['اشتراک‌های در حال انقضا', 'یادآوری تمدید'],
      properties: ['لیست ملک‌ها', 'مدیریت فایل‌ها'],
      pinned: ['فایل‌های پین‌شده', 'مدیریت پین‌ها'],
      services: ['خدمات', 'درخواست‌های فروش و پشتیبانی'],
      'agency-pages': ['صفحه حرفه‌ای بنگاه', 'درخواست‌ها و درآمد'],
      subscriptions: ['مالی و اشتراک‌ها', 'گزارش درآمد'],
      settings: ['تنظیمات', 'مدیریت پلن‌ها، کاربران و کدها بدون کدنویسی'],
      'daily-report': ['گزارش روزانه', 'گزارش انتخابی از همه بخش‌ها']
    };
    const [title, sub] = titles[id] || ['ملکینو', ''];
    setText('topbar-title', title);
    setText('topbar-sub', sub);
    renderEverything();
  };

  function setupClock() {
    if (window.__MELKINO_CLOCK_TIMER) clearInterval(window.__MELKINO_CLOCK_TIMER);
    const setMany = (selectors, text) => {
      selectors.forEach((sel) => qa(sel).forEach((el) => { el.textContent = text; }));
    };
    const update = () => {
      const d = new Date();
      try {
        const time = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
        const date = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
        const weekday = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(d);
        setMany(['#live-time', '#live-time-topbar', '#admin-live-time', '.melkino-live-time'], time);
        setMany(['#live-date', '#live-date-topbar', '#admin-live-date', '.melkino-live-date'], date);
        setMany(['#live-weekday', '#live-weekday-topbar', '#admin-live-weekday', '.melkino-live-weekday'], weekday);
        setMany(['.melkino-clock-sync'], 'سینک‌شده با زمان دستگاه');
      } catch {
        const time = d.toLocaleTimeString();
        const date = d.toLocaleDateString();
        setMany(['#live-time', '#live-time-topbar', '#admin-live-time', '.melkino-live-time'], time);
        setMany(['#live-date', '#live-date-topbar', '#admin-live-date', '.melkino-live-date'], date);
        setMany(['#live-weekday', '#live-weekday-topbar', '#admin-live-weekday', '.melkino-live-weekday'], '');
        setMany(['.melkino-clock-sync'], 'سینک‌شده');
      }
    };
    update();
    window.__MELKINO_CLOCK_TIMER = setInterval(update, 1000);
  }

  function renderMembers(filter = '') {
    if (page !== 'admin') return;
    const users = readJSON(LS.users, []).filter((u) => u.role !== 'admin');
    const term = String(filter || '').trim();
    const visible = term ? users.filter((u) => `${u.name} ${u.agency} ${u.phone} ${u.code}`.includes(term)) : users;
    setText('members-count', `— ${toFa(visible.length)} عضو`);
    const tbody = $('members-tbody');
    if (tbody) tbody.innerHTML = visible.map((u, i) => `
      <tr><td>${toFa(i + 1)}</td><td>${escapeHTML(u.name)}</td><td>${escapeHTML(u.agency)}</td><td>${escapeHTML(u.phone)}</td><td>${escapeHTML(u.plan || 'حرفه‌ای')}</td><td>${nowFaDate()}</td><td>۱۴۰۴/۰۴/۳۰</td><td>${statusBadge(u.status === 'expiring' ? 'pending' : 'active')}</td><td><button class="tbl-btn tbl-btn-green" onclick="renewMember('${escapeHTML(u.name)}')">تمدید</button></td></tr>
    `).join('');

    const select = $('assist-member-select');
    if (select) select.innerHTML = users.map((u) => `<option value="${escapeHTML(u.uid)}">${escapeHTML(u.name)} — ${escapeHTML(u.agency)} — ${escapeHTML(u.code || u.uniqueCode)}</option>`).join('');
    renderAssistSelectedMember();
    renderAssistProps();
  }

  window.filterMembers = function filterMembers(value) { renderMembers(value); };
  window.filterByStatus = function filterByStatus(status) {
    const users = readJSON(LS.users, []).filter((u) => !status || u.status === status);
    const tbody = $('members-tbody');
    if (tbody) tbody.innerHTML = users.map((u, i) => `<tr><td>${toFa(i + 1)}</td><td>${escapeHTML(u.name)}</td><td>${escapeHTML(u.agency)}</td><td>${escapeHTML(u.phone)}</td><td>${escapeHTML(u.plan || 'حرفه‌ای')}</td><td>${nowFaDate()}</td><td>۱۴۰۴/۰۴/۳۰</td><td>${statusBadge(u.status === 'expiring' ? 'pending' : 'active')}</td><td><button class="tbl-btn tbl-btn-green" onclick="renewMember('${escapeHTML(u.name)}')">تمدید</button></td></tr>`).join('');
  };

  function renderAdminProperties() {
    if (page !== 'admin') return;
    const tbody = q('#panel-properties tbody');
    if (tbody) tbody.innerHTML = allProperties().map((p) => `
      <tr>
        <td><div style="display:flex;align-items:center;gap:10px;"><div class="prop-thumb">${propertyIcon(p)}</div><div><div style="font-weight:600">${escapeHTML(p.title)}</div><div style="font-size:11px;color:var(--muted2)">${escapeHTML(p.rooms)}</div></div></div></td>
        <td>${escapeHTML(p.address)}</td><td>${escapeHTML(p.ownerName)}</td><td>${escapeHTML(p.ownerPhone)}</td>
        <td style="font-weight:700;color:var(--green)">${escapeHTML(p.price)}</td><td>${escapeHTML(p.agency)}</td><td>${statusBadge(p.status)}</td>
        <td><button class="tbl-btn tbl-btn-red" onclick="removeProperty('${escapeHTML(p.id)}')">حذف</button></td>
      </tr>`).join('');

    setText('s-active', toFa(allProperties().filter((p) => p.status === 'active').length));
    setText('s-expiring', toFa(readJSON(LS.users, []).filter((u) => u.status === 'expiring').length));
    setText('s-expired', '۰');
  }

  function defaultAdminPlans() {
    return [
      { id: 'basic', name: 'پایه', price: 2000000, limit: 20, status: 'active', items: ['ثبت فایل', 'اکسپلور', 'پشتیبانی'] },
      { id: 'pro', name: 'حرفه‌ای', price: 5000000, limit: 50, status: 'active', items: ['ثبت فایل بیشتر', 'سرچ پیشرفته', 'همکاری', 'پشتیبانی'] },
      { id: 'vip', name: 'ویژه', price: 10000000, limit: 999, status: 'active', items: ['فایل نامحدود', 'دسترسی کامل', 'اولویت پشتیبانی'] }
    ];
  }

  function readSettings() {
    const settings = readJSON(LS.settings, {}) || {};
    if (!Array.isArray(settings.plans) || !settings.plans.length) settings.plans = defaultAdminPlans();
    return settings;
  }

  function writeSettings(settings) {
    writeJSON(LS.settings, settings || {});
  }

  function adminPlans(includeInactive = false) {
    const plans = readSettings().plans || defaultAdminPlans();
    return includeInactive ? plans : plans.filter((p) => String(p.status || 'active') !== 'inactive');
  }

  function findAdminPlan(plan) {
    const raw = String(plan || '').trim();
    const plans = adminPlans(true);
    return plans.find((p) => String(p.id) === raw || String(p.name) === raw || raw.includes(p.name)) || plans.find((p) => p.name === 'حرفه‌ای') || defaultAdminPlans()[1];
  }

  function cleanPlanName(plan) {
    return findAdminPlan(plan).name || String(plan || 'حرفه‌ای');
  }

  function planPriceValue(plan) {
    return Number(findAdminPlan(plan).price || 0);
  }

  function planLimitValue(plan) {
    return Number(findAdminPlan(plan).limit || 0);
  }

  function accessFromPlan(plan) {
    const p = findAdminPlan(plan);
    const txt = `${p.name || ''} ${(p.items || []).join(' ')}`;
    if (txt.includes('کامل') || txt.includes('نامحدود') || txt.includes('ویژه') || txt.toLowerCase().includes('vip')) {
      return ['dashboard','my_properties','add_property','explore','advanced_search','collabs','profile','support','vip'];
    }
    const access = ['dashboard','my_properties','profile','support'];
    if (txt.includes('ثبت') || txt.includes('فایل')) access.push('add_property');
    if (txt.includes('اکسپلور') || txt.includes('جستجو')) access.push('explore');
    if (txt.includes('سرچ پیشرفته') || txt.includes('پیشرفته')) access.push('advanced_search');
    if (txt.includes('همکاری')) access.push('collabs');
    return Array.from(new Set(access));
  }

  function findMarketerById(id) {
    const list = readJSON(LS.marketers, []);
    if (!id) return null;
    return list.find((m) => String(m.id) === String(id) || String(m.name) === String(id) || String(m.prefix) === String(id)) || null;
  }

  function safeMarketerPrefix(marketer) {
    return String(marketer?.prefix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  function codeAlreadyExists(code) {
    const clean = normalizeCode(code);
    const users = readJSON(LS.users, []);
    const codes = readJSON(LS.codes, []);
    return [...users, ...codes, ...PERSONAL_CODE_USERS].some((u) => codeFields(u).includes(clean));
  }

  function makeCustomerCode(marketer) {
    const prefix = safeMarketerPrefix(marketer);
    for (let tries = 0; tries < 80; tries += 1) {
      let code;
      if (prefix) {
        const digitCount = Math.max(2, 4 - prefix.length);
        const max = 10 ** digitCount;
        const num = String(Math.floor(Math.random() * max)).padStart(digitCount, '0');
        code = `M-${prefix}${num}`;
      } else {
        code = `M-${Math.floor(1000 + Math.random() * 9000)}`;
      }
      if (!codeAlreadyExists(code)) return normalizeCode(code);
    }
    return normalizeCode(`M-${prefix || ''}${Date.now().toString().slice(-5)}`);
  }

  function makeCodePayload({ name, phone, plan, marketerId }) {
    const marketer = findMarketerById(marketerId);
    const cleanPlan = cleanPlanName(plan);
    const code = makeCustomerCode(marketer);
    const price = planPriceValue(cleanPlan);
    const percent = Number(marketer?.percent || 0);
    const commission = marketer ? Math.round(price * percent / 100) : 0;
    const id = `code_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    return {
      id,
      uid: `u_${code.replace(/[^A-Z0-9]/g, '_')}`,
      name: name || 'کاربر جدید',
      agency: (name || '').includes('بنگاه') ? name : `بنگاه ${name || 'جدید'}`,
      phone: phone || '—',
      plan: cleanPlan,
      planKey: cleanPlan === 'پایه' ? 'basic' : cleanPlan === 'ویژه' ? 'vip' : 'pro',
      planPrice: price,
      propertyLimit: planLimitValue(cleanPlan),
      remainingDays: 30,
      code,
      uniqueCode: code,
      agencyCode: code,
      role: 'consultant',
      status: 'active',
      marketerId: marketer?.id || '',
      marketerName: marketer?.name || 'بدون معرف',
      marketerPrefix: safeMarketerPrefix(marketer),
      marketerPercent: percent,
      commission,
      createdAt: Date.now(),
      issuedAt: nowFaDate(),
      access: accessFromPlan(cleanPlan)
    };
  }

  async function saveGeneratedCode(item) {
    const users = readJSON(LS.users, []);
    const usersWithoutDuplicate = users.filter((u) => normalizeCode(u.code || u.uniqueCode) !== normalizeCode(item.code));
    usersWithoutDuplicate.push(item);
    writeJSON(LS.users, usersWithoutDuplicate);

    const codes = readJSON(LS.codes, []);
    codes.unshift(item);
    writeJSON(LS.codes, codes);

    if (item.marketerId) {
      const marketers = readJSON(LS.marketers, []);
      const updated = marketers.map((m) => {
        if (String(m.id) !== String(item.marketerId)) return m;
        return {
          ...m,
          regs: Number(m.regs || 0) + 1,
          sales: Number(m.sales || 0) + Number(item.planPrice || 0),
          commissionTotal: Number(m.commissionTotal || 0) + Number(item.commission || 0)
        };
      });
      writeJSON(LS.marketers, updated);
      const mk = updated.find((m) => String(m.id) === String(item.marketerId));
      if (mk) await addRemote('marketers', mk, mk.id);
    }

    await addRemote('users', item, item.uid);
    await addRemote('codes', item, item.id);
    renderMembers();
    renderCodes();
    renderMarketers();
    renderIndexStats();
    return item;
  }

  function showGeneratedCode(item, target = 'panel') {
    setText('generated-code', item.code);
    const wrap = $('generated-code-wrap');
    if (wrap) {
      wrap.style.display = 'block';
      wrap.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
    setText('m-code-display', item.code);
    const modalResult = $('m-code-result');
    if (modalResult) modalResult.style.display = 'block';
    const msg = item.marketerId
      ? `کد ${item.code} ساخته شد؛ چون معرف بازاریاب ${item.marketerName} است، کد با پیش‌شماره ${item.marketerPrefix} شروع شد.`
      : `کد ${item.code} ساخته شد.`;
    toast(msg);
  }

  function renderCodes() {
    if (page !== 'admin') return;
    const tbody = $('codes-history-tbody');
    const codes = readJSON(LS.codes, []);
    if (tbody) tbody.innerHTML = codes.map((c) => `
      <tr>
        <td><strong dir="ltr">${escapeHTML(c.code)}</strong></td>
        <td>${escapeHTML(c.name)}</td>
        <td dir="ltr">${escapeHTML(c.phone)}</td>
        <td>${escapeHTML(cleanPlanName(c.plan))}</td>
        <td>${escapeHTML(c.marketerName || 'بدون معرف')}${c.marketerPrefix ? `<div style="font-size:11px;color:var(--muted2)" dir="ltr">prefix: ${escapeHTML(c.marketerPrefix)}</div>` : ''}</td>
        <td>${faNumber(Number(c.planPrice || planPriceValue(c.plan)))} تومان</td>
        <td>${faNumber(Number(c.commission || 0))} تومان</td>
        <td>${escapeHTML(c.issuedAt || nowFaDate())}</td>
        <td>${statusBadge(c.status || 'active')}</td>
      </tr>`).join('') || `<tr><td colspan="9" style="text-align:center;color:var(--muted2)">هنوز کدی صادر نشده است.</td></tr>`;
  }

  window.openMarketerPanel = function openMarketerPanel() {
    showPanel('marketers', document.querySelector('.sidebar-item[onclick*=marketers]'));
    setTimeout(() => $('marketer-name')?.focus(), 80);
  };

  window.selectMarketerForCode = function selectMarketerForCode(marketerId) {
    qa('.marketer-select').forEach((sel) => { sel.value = marketerId || ''; });
    showPanel('codes', document.querySelector('.sidebar-item[onclick*=codes]'));
    setTimeout(() => $('code-name')?.focus(), 80);
    const list = readJSON(LS.marketers, []);
    const mk = list.find((m) => String(m.id) === String(marketerId));
    if (mk) toast(`بازاریاب ${mk.name} به عنوان معرف انتخاب شد؛ کد مشتری با پیش‌شماره ${safeMarketerPrefix(mk)} ساخته می‌شود.`);
  };

  window.generateCode = async function generateCode() {
    const item = makeCodePayload({
      name: $('code-name')?.value?.trim() || 'کاربر جدید',
      phone: $('code-phone')?.value?.trim() || '—',
      plan: $('code-plan')?.value || 'حرفه‌ای',
      marketerId: $('code-marketer')?.value || ''
    });
    await saveGeneratedCode(item);
    showGeneratedCode(item, 'panel');
  };

  window.createCodeModal = async function createCodeModal() {
    const item = makeCodePayload({
      name: $('m-name')?.value?.trim() || 'کاربر جدید',
      phone: $('m-phone')?.value?.trim() || '—',
      plan: $('m-plan')?.value || 'حرفه‌ای',
      marketerId: $('m-marketer')?.value || ''
    });
    await saveGeneratedCode(item);
    showGeneratedCode(item, 'modal');
    // پنجره بسته نمی‌شود تا ادمین کد ساخته‌شده را واضح ببیند و بتواند کپی کند.
  };

  window.copyCode = async function copyCode() {
    const modalOpen = $('new-code-modal')?.classList?.contains('open');
    const modalCode = $('m-code-display')?.textContent?.trim();
    const panelCode = $('generated-code')?.textContent?.trim();
    const code = (modalOpen && modalCode && modalCode !== '—') ? modalCode : (panelCode && panelCode !== '— — — —' ? panelCode : modalCode || '');
    try { await navigator.clipboard.writeText(code); toast('کد کپی شد.'); }
    catch { prompt('کد:', code); }
  };
  window.sendCode = () => toast('ارسال پیامک در حالت دمو شبیه‌سازی شد.');

  window.addMarketer = async function addMarketer() {
    const name = $('marketer-name')?.value?.trim();
    const rawPrefix = $('marketer-prefix')?.value?.trim();
    const percent = Number($('marketer-percent')?.value || 10);
    if (!name) { toast('نام بازاریاب را وارد کنید.', 'warn'); return null; }
    const prefix = String(rawPrefix || name.slice(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!prefix) { toast('کد بازاریاب معتبر نیست.', 'warn'); return null; }
    const list = readJSON(LS.marketers, []);
    if (list.some((m) => safeMarketerPrefix(m) === prefix)) { toast('این پیش‌شماره قبلاً برای بازاریاب دیگری ثبت شده است.', 'warn'); return null; }
    const item = { id: `mk_${Date.now()}`, name, prefix, percent, regs: 0, sales: 0, commissionTotal: 0, createdAt: Date.now(), code: `MK-${prefix}` };
    list.push(item);
    writeJSON(LS.marketers, list);
    await addRemote('marketers', item, item.id);
    renderMarketers();
    qa('.marketer-select').forEach((sel) => { sel.value = item.id; });
    setText('last-marketer-name', item.name);
    setText('last-marketer-code', item.code);
    setText('last-marketer-prefix', `M-${prefix}`);
    const box = $('last-marketer-box');
    if (box) box.style.display = 'block';
    $('marketer-name') && ($('marketer-name').value = '');
    $('marketer-prefix') && ($('marketer-prefix').value = '');
    $('marketer-percent') && ($('marketer-percent').value = '');
    toast(`بازاریاب ثبت شد و به فیلد بازاریاب معرف ساخت کد لینک شد. پیش‌شماره مشتری: ${prefix}`);
    return item;
  };

  window.addMarketerThenCreateCode = async function addMarketerThenCreateCode() {
    const item = await window.addMarketer();
    if (!item) return;
    window.selectMarketerForCode(item.id);
  };

  function renderMarketers() {
    if (page !== 'admin') return;
    const list = readJSON(LS.marketers, []);
    const codes = readJSON(LS.codes, []);
    const enriched = list.map((m) => {
      const related = codes.filter((c) => String(c.marketerId) === String(m.id) || (c.marketerPrefix && c.marketerPrefix === safeMarketerPrefix(m)) || c.marketerName === m.name);
      const regs = Math.max(Number(m.regs || 0), related.length);
      const sales = Math.max(Number(m.sales || 0), related.reduce((s, c) => s + Number(c.planPrice || planPriceValue(c.plan)), 0));
      const commissionTotal = Math.max(Number(m.commissionTotal || 0), related.reduce((s, c) => s + Number(c.commission || 0), 0));
      return { ...m, regs, sales, commissionTotal };
    });
    setText('mk-total', toFa(enriched.length));
    setText('mk-regs', toFa(enriched.reduce((s, m) => s + Number(m.regs || 0), 0)));
    setText('mk-commission', `${faNumber(enriched.reduce((s, m) => s + Number(m.commissionTotal || 0), 0))} تومان`);
    const tbody = $('marketers-tbody');
    if (tbody) tbody.innerHTML = enriched.map((m) => `
      <tr>
        <td>${escapeHTML(m.name)}</td>
        <td><strong dir="ltr">${escapeHTML(m.code || `MK-${safeMarketerPrefix(m)}`)}</strong><div style="font-size:11px;color:var(--muted2)" dir="ltr">customer prefix: M-${escapeHTML(safeMarketerPrefix(m))}</div></td>
        <td>${toFa(m.regs || 0)}</td>
        <td>${faNumber(m.sales || 0)} تومان</td>
        <td>${toFa(m.percent || 0)}٪</td>
        <td>${faNumber(m.commissionTotal || 0)} تومان</td>
        <td><button class="tbl-btn tbl-btn-green" onclick="selectMarketerForCode('${escapeHTML(m.id)}')">ساخت کد مشتری</button></td>
      </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted2)">بازاریابی ثبت نشده است.</td></tr>`;

    qa('.marketer-select').forEach((sel) => {
      const current = sel.value;
      sel.innerHTML = '<option value="">بدون معرف</option>' + enriched.map((m) => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.name)} — پیش‌شماره ${escapeHTML(safeMarketerPrefix(m))}</option>`).join('');
      if (current && enriched.some((m) => String(m.id) === String(current))) sel.value = current;
    });
  }

  window.renewMember = function renewMember(name) { toast(`اشتراک ${name || 'کاربر'} تمدید شد.`); };
  window.sendAllReminders = () => toast('یادآوری تمدید برای همه ارسال شد.');


  function planOptionsHTML(selected = '') {
    const selectedName = cleanPlanName(selected || 'حرفه‌ای');
    return adminPlans(true).map((p) => `<option value="${escapeHTML(p.name)}" ${p.name === selectedName ? 'selected' : ''}>${escapeHTML(p.name)}</option>`).join('');
  }

  function renderPlanSelects() {
    qa('#code-plan, #m-plan').forEach((sel) => {
      const current = sel.value || 'حرفه‌ای';
      sel.innerHTML = planOptionsHTML(current);
    });
  }

  window.addAdminPlan = function addAdminPlan() {
    const name = $('new-plan-name')?.value?.trim();
    const price = Number($('new-plan-price')?.value || 0);
    const limit = Number($('new-plan-limit')?.value || 0);
    const items = String($('new-plan-items')?.value || '').split(/[،,]/).map((x) => x.trim()).filter(Boolean);
    if (!name) { toast('نام پلن را وارد کنید.', 'warn'); return; }
    if (!price) { toast('قیمت پلن را وارد کنید.', 'warn'); return; }
    const settings = readSettings();
    if ((settings.plans || []).some((p) => p.name === name)) { toast('این پلن قبلاً وجود دارد.', 'warn'); return; }
    settings.plans.push({ id: `plan_${Date.now()}`, name, price, limit: limit || 0, status: 'active', items });
    writeSettings(settings);
    ['new-plan-name','new-plan-price','new-plan-limit','new-plan-items'].forEach((id) => { if ($(id)) $(id).value = ''; });
    renderAdminSettings();
    renderAdminSupportCenter();
    renderPlanSelects();
    toast('پلن جدید اضافه شد و در ساخت کد قابل انتخاب است.');
  };

  window.updateAdminPlan = function updateAdminPlan(id, field, value) {
    const settings = readSettings();
    settings.plans = (settings.plans || []).map((p) => {
      if (String(p.id) !== String(id)) return p;
      const next = { ...p };
      if (field === 'price' || field === 'limit') next[field] = Number(value || 0);
      else if (field === 'items') next.items = String(value || '').split(/[،,]/).map((x) => x.trim()).filter(Boolean);
      else next[field] = value;
      return next;
    });
    writeSettings(settings);
    renderAdminSettings();
    renderPlanSelects();
    toast('تنظیمات پلن ذخیره شد.');
  };

  window.deleteAdminPlan = function deleteAdminPlan(id) {
    const settings = readSettings();
    if ((settings.plans || []).length <= 1) { toast('حداقل یک پلن باید باقی بماند.', 'warn'); return; }
    if (!confirm('این پلن حذف شود؟')) return;
    settings.plans = (settings.plans || []).filter((p) => String(p.id) !== String(id));
    writeSettings(settings);
    renderAdminSettings();
    renderPlanSelects();
    toast('پلن حذف شد.');
  };

  window.resetAdminPlans = function resetAdminPlans() {
    if (!confirm('پلن‌ها به حالت پیش‌فرض برگردند؟')) return;
    const settings = readSettings();
    settings.plans = defaultAdminPlans();
    writeSettings(settings);
    renderAdminSettings();
    renderPlanSelects();
    toast('پلن‌ها به پیش‌فرض برگشتند.');
  };

  window.updateAdminUser = async function updateAdminUser(uid, field, value) {
    const users = readJSON(LS.users, []);
    const updated = users.map((u) => {
      if (String(u.uid) !== String(uid)) return u;
      const next = { ...u, [field]: value };
      if (field === 'plan') {
        next.planKey = findAdminPlan(value).id;
        next.planPrice = planPriceValue(value);
        next.propertyLimit = planLimitValue(value);
        next.access = accessFromPlan(value);
      }
      return next;
    });
    writeJSON(LS.users, updated);
    const user = updated.find((u) => String(u.uid) === String(uid));
    if (user) await addRemote('users', user, user.uid);
    renderMembers();
    renderAdminSettings();
    toast('اطلاعات کاربر ذخیره شد.');
  };

  window.setCodeStatus = async function setCodeStatus(id, status) {
    const codes = readJSON(LS.codes, []).map((c) => String(c.id) === String(id) ? { ...c, status } : c);
    writeJSON(LS.codes, codes);
    const changed = codes.find((c) => String(c.id) === String(id));
    if (changed) {
      const users = readJSON(LS.users, []).map((u) => normalizeCode(u.code || u.uniqueCode) === normalizeCode(changed.code) ? { ...u, status } : u);
      writeJSON(LS.users, users);
      await addRemote('codes', changed, changed.id);
    }
    renderCodes();
    renderMembers();
    renderAdminSettings();
    toast(status === 'active' ? 'کد فعال شد.' : 'کد غیرفعال شد.');
  };

  window.deleteIssuedCode = function deleteIssuedCode(id) {
    const codes = readJSON(LS.codes, []);
    const item = codes.find((c) => String(c.id) === String(id));
    if (!item) return;
    if (!confirm(`کد ${item.code} حذف شود؟`)) return;
    writeJSON(LS.codes, codes.filter((c) => String(c.id) !== String(id)));
    writeJSON(LS.users, readJSON(LS.users, []).filter((u) => normalizeCode(u.code || u.uniqueCode) !== normalizeCode(item.code)));
    renderCodes();
    renderMembers();
    renderAdminSettings();
    renderIndexStats();
    toast('کد حذف شد.');
  };

  function renderAdminSettings() {
    if (page !== 'admin') return;
    const plans = adminPlans(true);
    const users = readJSON(LS.users, []).filter((u) => u.role !== 'admin');
    const codes = readJSON(LS.codes, []);
    setText('settings-plan-count', toFa(plans.filter((p) => String(p.status || 'active') !== 'inactive').length));
    setText('settings-user-count', toFa(users.length));
    setText('settings-code-count', toFa(codes.length));

    const planTbody = $('settings-plans-tbody');
    if (planTbody) planTbody.innerHTML = plans.map((p) => `
      <tr>
        <td><input class="modal-input" style="height:38px;min-width:120px;" value="${escapeHTML(p.name)}" onchange="updateAdminPlan('${escapeHTML(p.id)}','name',this.value)"></td>
        <td><input class="modal-input" style="height:38px;min-width:120px;" type="number" value="${Number(p.price || 0)}" onchange="updateAdminPlan('${escapeHTML(p.id)}','price',this.value)"><div style="font-size:11px;color:var(--muted2);">${faNumber(p.price || 0)} تومان</div></td>
        <td><input class="modal-input" style="height:38px;min-width:80px;" type="number" value="${Number(p.limit || 0)}" onchange="updateAdminPlan('${escapeHTML(p.id)}','limit',this.value)"></td>
        <td><input class="modal-input" style="height:38px;min-width:240px;" value="${escapeHTML((p.items || []).join('، '))}" onchange="updateAdminPlan('${escapeHTML(p.id)}','items',this.value)"></td>
        <td><select class="modal-input" style="height:38px;" onchange="updateAdminPlan('${escapeHTML(p.id)}','status',this.value)"><option value="active" ${String(p.status || 'active') === 'active' ? 'selected' : ''}>فعال</option><option value="inactive" ${String(p.status) === 'inactive' ? 'selected' : ''}>غیرفعال</option></select></td>
        <td><button class="tbl-btn tbl-btn-red" onclick="deleteAdminPlan('${escapeHTML(p.id)}')">حذف</button></td>
      </tr>`).join('');

    const term = $('settings-user-search')?.value?.trim() || '';
    const visibleUsers = term ? users.filter((u) => `${u.name} ${u.agency} ${u.phone} ${u.code} ${u.city}`.includes(term)) : users;
    const usersTbody = $('settings-users-tbody');
    if (usersTbody) usersTbody.innerHTML = visibleUsers.map((u) => `
      <tr>
        <td><input class="modal-input" style="height:38px;min-width:130px;" value="${escapeHTML(u.name)}" onchange="updateAdminUser('${escapeHTML(u.uid)}','name',this.value)"></td>
        <td><input class="modal-input" style="height:38px;min-width:140px;" value="${escapeHTML(u.agency || u.role || '')}" onchange="updateAdminUser('${escapeHTML(u.uid)}','agency',this.value)"><div style="font-size:11px;color:var(--muted2)">${escapeHTML(u.role || 'consultant')}</div></td>
        <td><input class="modal-input" style="height:38px;min-width:120px;" dir="ltr" value="${escapeHTML(u.phone || '')}" onchange="updateAdminUser('${escapeHTML(u.uid)}','phone',this.value)"></td>
        <td><strong dir="ltr">${escapeHTML(u.code || u.uniqueCode || u.agencyCode || '—')}</strong></td>
        <td><input class="modal-input" style="height:38px;min-width:100px;" value="${escapeHTML(u.city || '')}" onchange="updateAdminUser('${escapeHTML(u.uid)}','city',this.value)"></td>
        <td><select class="modal-input" style="height:38px;min-width:120px;" onchange="updateAdminUser('${escapeHTML(u.uid)}','plan',this.value)">${planOptionsHTML(u.plan)}</select></td>
        <td><select class="modal-input" style="height:38px;min-width:110px;" onchange="updateAdminUser('${escapeHTML(u.uid)}','status',this.value)"><option value="active" ${String(u.status || 'active') === 'active' ? 'selected' : ''}>فعال</option><option value="inactive" ${String(u.status) === 'inactive' ? 'selected' : ''}>غیرفعال</option><option value="expiring" ${String(u.status) === 'expiring' ? 'selected' : ''}>در انقضا</option></select></td>
        <td><button class="tbl-btn tbl-btn-green" onclick="renewMember('${escapeHTML(u.name)}')">تمدید</button></td>
      </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--muted2)">کاربری پیدا نشد.</td></tr>`;

    const codesTbody = $('settings-codes-tbody');
    if (codesTbody) codesTbody.innerHTML = codes.map((c) => `
      <tr>
        <td><strong dir="ltr">${escapeHTML(c.code)}</strong></td>
        <td>${escapeHTML(c.name || '—')}</td>
        <td dir="ltr">${escapeHTML(c.phone || '—')}</td>
        <td>${escapeHTML(c.plan || '—')}</td>
        <td>${escapeHTML(c.marketerName || 'بدون معرف')}</td>
        <td>${statusBadge(c.status || 'active')}</td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;"><button class="tbl-btn tbl-btn-green" onclick="setCodeStatus('${escapeHTML(c.id)}','active')">فعال</button><button class="tbl-btn tbl-btn-orange" onclick="setCodeStatus('${escapeHTML(c.id)}','inactive')">غیرفعال</button><button class="tbl-btn tbl-btn-red" onclick="deleteIssuedCode('${escapeHTML(c.id)}')">حذف</button></td>
      </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted2)">کدی صادر نشده است.</td></tr>`;
  }

  window.renderAdminSettings = renderAdminSettings;

  function sameReportDay(ts, yyyyMMdd) {
    if (!yyyyMMdd || !ts) return false;
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return false;
    return d.toISOString().slice(0, 10) === yyyyMMdd;
  }

  function selectedReportSections() {
    return qa('.daily-report-check').filter((x) => x.checked).map((x) => x.value);
  }

  let lastDailyReportRows = [];

  window.generateDailyReport = function generateDailyReport() {
    const day = $('daily-report-date')?.value || new Date().toISOString().slice(0, 10);
    if ($('daily-report-date')) $('daily-report-date').value = day;
    const selected = selectedReportSections();
    const rows = [];
    const users = readJSON(LS.users, []).filter((u) => u.role !== 'admin');
    const codes = readJSON(LS.codes, []);
    const props = allProperties();
    const services = readJSON(LS.services, []);
    const pages = readJSON(LS.pages, []);
    const marketers = readJSON(LS.marketers, []);
    const plans = adminPlans(true);
    const add = (section, metric, today, total) => rows.push({ section, metric, today, total });

    if (selected.includes('users')) {
      add('کاربران و مالکان', 'کاربر فعال', users.filter((u) => sameReportDay(u.createdAt, day)).length, users.filter((u) => String(u.status || 'active') === 'active').length);
      add('کاربران و مالکان', 'کاربر در انقضا/غیرفعال', users.filter((u) => sameReportDay(u.updatedAt, day)).length, users.filter((u) => String(u.status || '') !== 'active').length);
    }
    if (selected.includes('codes')) {
      add('کدها', 'کد صادرشده', codes.filter((c) => sameReportDay(c.createdAt, day)).length, codes.length);
      add('کدها', 'کد دارای بازاریاب معرف', codes.filter((c) => sameReportDay(c.createdAt, day) && c.marketerId).length, codes.filter((c) => c.marketerId).length);
    }
    if (selected.includes('properties')) {
      add('ملک‌ها', 'فایل ثبت‌شده', props.filter((p) => sameReportDay(p.createdAt, day)).length, props.length);
      add('ملک‌ها', 'فایل پین‌شده', props.filter((p) => sameReportDay(p.createdAt, day) && p.isPinned).length, props.filter((p) => p.isPinned).length);
    }
    if (selected.includes('services')) {
      add('درخواست خدمات', 'درخواست جدید', services.filter((s) => sameReportDay(s.createdAt, day)).length, services.length);
      add('درخواست خدمات', 'در انتظار بررسی', services.filter((s) => sameReportDay(s.createdAt, day) && String(s.status || '').includes('pending')).length, services.filter((s) => String(s.status || '').includes('pending')).length);
    }
    if (selected.includes('pages')) {
      add('صفحه‌های حرفه‌ای', 'درخواست صفحه', pages.filter((x) => sameReportDay(x.createdAt, day)).length, pages.length);
    }
    if (selected.includes('marketers')) {
      const marketerDailyReports = readJSON('melkino_marketer_daily_reports', []);
      const reportToday = marketerDailyReports.filter((r) => String(r.date || '') === day || sameReportDay(r.createdAt, day));
      const sumField = (list, field) => list.reduce((s, r) => s + Number(r[field] || 0), 0);
      add('بازاریاب‌ها', 'بازاریاب فعال', marketers.filter((m) => sameReportDay(m.createdAt, day)).length, marketers.length);
      add('بازاریاب‌ها', 'ثبت منتسب به بازاریاب', codes.filter((c) => sameReportDay(c.createdAt, day) && c.marketerId).length, codes.filter((c) => c.marketerId).length);
      add('بازاریاب‌ها', 'گزارش شبانه ثبت‌شده', reportToday.length, marketerDailyReports.length);
      add('بازاریاب‌ها', 'مشتری جدید گزارش‌شده', sumField(reportToday, 'newLeads'), sumField(marketerDailyReports, 'newLeads'));
      add('بازاریاب‌ها', 'مراجعه حضوری گزارش‌شده', sumField(reportToday, 'visits'), sumField(marketerDailyReports, 'visits'));
    }
    if (selected.includes('finance')) {
      const todayIncome = codes.filter((c) => sameReportDay(c.createdAt, day)).reduce((s, c) => s + Number(c.planPrice || planPriceValue(c.plan)), 0);
      const totalIncome = codes.reduce((s, c) => s + Number(c.planPrice || planPriceValue(c.plan)), 0);
      add('مالی و پلن‌ها', 'درآمد پلن‌ها', `${faNumber(todayIncome)} تومان`, `${faNumber(totalIncome)} تومان`);
      add('مالی و پلن‌ها', 'تعداد پلن تعریف‌شده', plans.filter((p) => String(p.status || 'active') === 'active').length, plans.length);
    }

    lastDailyReportRows = rows;
    const tbody = $('daily-report-tbody');
    if (tbody) tbody.innerHTML = rows.map((r) => `<tr><td>${escapeHTML(r.section)}</td><td>${escapeHTML(r.metric)}</td><td>${toFa(r.today)}</td><td>${toFa(r.total)}</td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--muted2)">هیچ بخشی انتخاب نشده است.</td></tr>`;
    const summary = $('daily-report-summary');
    if (summary) summary.innerHTML = [
      { icon: '👥', label: 'کاربران', value: users.length },
      { icon: '🏠', label: 'فایل‌ها', value: props.length },
      { icon: '🔑', label: 'کدها', value: codes.length }
    ].map((x) => `<div class="stat-card green"><div class="stat-icon">${x.icon}</div><div class="stat-num">${toFa(x.value)}</div><div class="stat-label">${x.label}</div></div>`).join('');
    const text = [`گزارش روزانه ملکینو — ${day}`, ...rows.map((r) => `- ${r.section} / ${r.metric}: امروز ${toFa(r.today)} | مجموع ${toFa(r.total)}`)].join('\n');
    if ($('daily-report-text')) $('daily-report-text').value = text;
    toast('گزارش روزانه ساخته شد.');
  };

  window.exportDailyReportCSV = function exportDailyReportCSV() {
    if (!lastDailyReportRows.length) window.generateDailyReport();
    exportCSV('melkino-daily-report.csv', lastDailyReportRows.map((r) => ({ بخش: r.section, شاخص: r.metric, مقدار_امروز: r.today, مجموع: r.total })));
  };

  function renderPinnedFiles() {
    if (page !== 'admin') return;
    const term = $('pin-search')?.value?.trim() || '';
    const status = $('pin-status-filter')?.value || '';
    let list = allProperties().filter((p) => p.isPinned || p.package);
    if (term) list = list.filter((p) => `${p.title} ${p.agency} ${p.neighborhood}`.includes(term));
    if (status === 'active') list = list.filter((p) => p.isPinned);
    const tbody = $('pinned-files-tbody');
    if (tbody) tbody.innerHTML = list.map((p) => `<tr><td>${escapeHTML(p.title)}</td><td>${escapeHTML(p.agency)}</td><td>${escapeHTML(p.package || '—')}</td><td>${faNumber(400000)} تومان</td><td>${statusBadge('active')}</td><td><button class="tbl-btn tbl-btn-red" onclick="unpinProperty('${escapeHTML(p.id)}')">حذف پین</button></td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--muted2)">فایل پین‌شده‌ای وجود ندارد.</td></tr>`;
    setText('pin-active-count', toFa(list.length));
    setText('pin-expiring-count', '۰');
    setText('pin-income-short', `${faNumber(list.length * 400000)} تومان`);
    setText('pin-total-count', toFa(list.length));
    setText('pin-table-count', `${toFa(list.length)} مورد`);
  }
  window.renderPinnedFiles = renderPinnedFiles;
  window.unpinProperty = async function unpinProperty(id) {
    const list = getLocalProperties();
    const idx = list.findIndex((p) => p.id === id);
    if (idx >= 0) { list[idx].isPinned = false; list[idx].package = ''; setLocalProperties(list); await updateRemote('properties', id, { isPinned: false, package: '' }); renderEverything(); }
  };

  function renderServiceRequests() {
    if (page !== 'admin') return;
    const term = $('service-search')?.value?.trim() || '';
    const status = $('service-status-filter')?.value || '';
    const type = $('service-type-filter')?.value || '';
    let list = readJSON(LS.services, []);
    if (term) list = list.filter((s) => `${s.title} ${s.property} ${s.user} ${s.code}`.includes(term));
    if (status) list = list.filter((s) => s.status === status);
    if (type) list = list.filter((s) => s.type === type);
    const tbody = $('service-requests-tbody');
    if (tbody) tbody.innerHTML = list.map((s) => `<tr><td>${escapeHTML(s.code || '—')}</td><td>${escapeHTML(s.user || '—')}</td><td>${escapeHTML(s.title || s.property || '—')}</td><td>${escapeHTML(s.priceText || faNumber(s.price || 0) + ' تومان')}</td><td>${statusBadge(s.status === 'approved' ? 'active' : 'pending')}</td><td><button class="tbl-btn tbl-btn-green" onclick="approveService('${escapeHTML(s.id)}')">تایید</button></td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--muted2)">درخواستی وجود ندارد.</td></tr>`;
    setText('svc-pending-count', toFa(list.filter((s) => s.status === 'pending').length));
    setText('svc-approved-count', toFa(list.filter((s) => s.status === 'approved').length));
    setText('svc-income-short', `${faNumber(list.reduce((sum, s) => sum + Number(s.price || 0), 0))} تومان`);
    setText('svc-pin-requests-count', toFa(list.filter((s) => s.type === 'pin').length));
    setText('service-table-count', `${toFa(list.length)} مورد`);
  }
  window.renderServiceRequests = renderServiceRequests;
  window.approveService = async function approveService(id) {
    const list = readJSON(LS.services, []);
    const item = list.find((s) => s.id === id); if (item) item.status = 'approved';
    writeJSON(LS.services, list);
    if (item) await updateRemote('service_requests', id, { status: 'approved' });
    renderServiceRequests(); toast('درخواست تایید شد.');
  };
  window.seedDemoServiceRequest = async function seedDemoServiceRequest() {
    const list = readJSON(LS.services, []);
    const item = { id: `svc_${Date.now()}`, type: 'entry', title: 'ثبت فایل توسط ادمین', property: 'آپارتمان تست', user: 'کاربر تست', code: 'M-9999', price: 700000, status: 'pending', createdAt: Date.now() };
    list.unshift(item);
    writeJSON(LS.services, list);
    await addRemote('service_requests', item, item.id);
    renderServiceRequests(); toast('درخواست تست اضافه شد.');
  };

  function renderAgencyPages() {
    if (page !== 'admin') return;
    const term = $('agency-page-search')?.value?.trim() || '';
    const status = $('agency-page-status-filter')?.value || '';
    let list = readJSON(LS.pages, []);
    if (term) list = list.filter((p) => `${p.agency} ${p.user} ${p.code}`.includes(term));
    if (status) list = list.filter((p) => p.status === status);
    const tbody = $('agency-pages-tbody');
    if (tbody) tbody.innerHTML = list.map((p) => `<tr><td>${escapeHTML(p.agency)}</td><td>${escapeHTML(p.user)}</td><td>${escapeHTML(p.code)}</td><td>${statusBadge(p.status === 'active' ? 'active' : 'pending')}</td><td>${faNumber(p.income || 0)} تومان</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:var(--muted2)">صفحه‌ای وجود ندارد.</td></tr>`;
    setText('agency-pro-count', toFa(list.filter((p) => p.status === 'active').length));
    setText('agency-pending-count', toFa(list.filter((p) => p.status === 'pending').length));
    setText('agency-income-short', `${faNumber(list.reduce((s, p) => s + Number(p.income || 0), 0))} تومان`);
  }
  window.renderAgencyPages = renderAgencyPages;
  window.seedDemoAgencyPage = function seedDemoAgencyPage() {
    const list = readJSON(LS.pages, []);
    list.unshift({ id: `pg_${Date.now()}`, agency: 'بنگاه نمونه', user: 'کاربر نمونه', code: 'M-7777', status: 'pending', income: 2500000 });
    writeJSON(LS.pages, list); renderAgencyPages(); toast('نمونه صفحه اضافه شد.');
  };

  window.renderAssistSelectedMember = function renderAssistSelectedMember() {
    const uid = $('assist-member-select')?.value;
    const u = readJSON(LS.users, []).find((x) => x.uid === uid) || readJSON(LS.users, [])[1];
    setText('assist-selected-member', u ? `${u.name} — ${u.agency} — ${u.code || u.uniqueCode}` : '—');
  };

  window.renderAssistProps = function renderAssistProps() {
    const uid = $('assist-member-select')?.value;
    const props = allProperties().filter((p) => !uid || p.ownerId === uid);
    setText('assist-prop-count', toFa(props.length));
    const tbody = $('assist-props-tbody');
    if (tbody) tbody.innerHTML = props.map((p) => `<tr><td>${escapeHTML(p.title)}</td><td>${escapeHTML(p.address)}</td><td>${escapeHTML(p.price)}</td><td>${statusBadge(p.status)}</td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--muted2)">ملکی ثبت نشده است.</td></tr>`;
  };

  window.assistProcessFiles = function assistProcessFiles(files) {
    assistFiles = files || [];
    const grid = $('assist-preview-grid');
    if (grid) grid.innerHTML = assistFiles.map((f) => `<div style="background:var(--bg);border-radius:10px;padding:10px;font-size:11px;color:var(--muted);">📎 ${escapeHTML(f.name)}</div>`).join('');
  };
  window.handleAssistDrop = function handleAssistDrop(event) {
    event.preventDefault();
    window.assistProcessFiles(Array.from(event.dataTransfer?.files || []));
  };
  window.clearAssistForm = function clearAssistForm() {
    qa('#panel-user-assist input').forEach((x) => x.value = '');
    assistFiles = [];
    const grid = $('assist-preview-grid'); if (grid) grid.innerHTML = '';
    toast('فرم پاک شد.');
  };
  window.openSelectedUserPanel = function openSelectedUserPanel() { window.open('panel.html', '_blank'); };
  window.saveAssistPropertyForUser = async function saveAssistPropertyForUser() {
    const uid = $('assist-member-select')?.value;
    const u = readJSON(LS.users, []).find((x) => x.uid === uid) || currentUser();
    const prop = normalizeProperty({
      id: `p_${Date.now()}`,
      title: $('assist-prop-name')?.value || `${$('assist-prop-type')?.value || 'ملک'} ${$('assist-prop-area')?.value || ''}م`,
      type: $('assist-prop-type')?.value || 'آپارتمان',
      area: $('assist-prop-area')?.value || '',
      price: $('assist-prop-price')?.value || 'قیمت توافقی',
      address: $('assist-prop-address')?.value || '—',
      rooms: $('assist-prop-bed')?.value || '—',
      collab: $('assist-prop-collab')?.checked ?? true,
      ownerId: u.uid,
      ownerCode: u.code,
      agency: u.agency
    });
    upsertLocalProperty(prop);
    await addRemote('properties', prop, prop.id);
    setText('assist-success', 'ملک برای بنگاه ذخیره شد.');
    const success = $('assist-success'); if (success) success.style.display = 'block';
    renderAssistProps();
    toast('ملک به نام بنگاه ثبت شد.');
  };

  function renderFinancials() {
    if (page !== 'admin') return;
    const users = readJSON(LS.users, []).filter((u) => u.role !== 'admin');
    const pins = allProperties().filter((p) => p.isPinned).length;
    const services = readJSON(LS.services, []);
    const pages = readJSON(LS.pages, []);
    const sub = users.length * 5000000;
    const pinIncome = pins * 400000;
    const svcIncome = services.reduce((s, x) => s + Number(x.price || 0), 0);
    const pageIncome = pages.reduce((s, x) => s + Number(x.income || 0), 0);
    const expense = 35000000;
    const total = sub + pinIncome + svcIncome + pageIncome;
    setText('dash-sub-income', `${faNumber(sub)} تومان`);
    setText('dash-pin-income', `${faNumber(pinIncome)} تومان`);
    setText('dash-service-income', `${faNumber(svcIncome)} تومان`);
    setText('dash-pro-page-income', `${faNumber(pageIncome)} تومان`);
    setText('dash-total-income', `${faNumber(total)} تومان`);
    setText('dash-expense-total', `${faNumber(expense)} تومان`);
    setText('dash-net-income', `${faNumber(total - expense)} تومان`);
    setText('sub-sub-income-short', `${faNumber(sub)} تومان`);
    setText('sub-pin-income-short', `${faNumber(pinIncome)} تومان`);
    setText('sub-service-income-short', `${faNumber(svcIncome)} تومان`);
    setText('sub-pro-page-income-short', `${faNumber(pageIncome)} تومان`);
    setText('sub-total-income-short', `${faNumber(total)} تومان`);
    setText('sub-expense-short', `${faNumber(expense)} تومان`);
    setText('sub-net-income-short', `${faNumber(total - expense)} تومان`);
    const exp = $('dash-expense-breakdown');
    if (exp) exp.innerHTML = ['حقوق تیم: ۲۰,۰۰۰,۰۰۰ تومان', 'زیرساخت: ۸,۰۰۰,۰۰۰ تومان', 'تبلیغات: ۷,۰۰۰,۰۰۰ تومان'].map((x) => `<div style="font-size:12px;color:var(--muted);padding:4px 0;">${x}</div>`).join('');
  }

  window.resetMonthlyExpenses = function resetMonthlyExpenses() { toast('هزینه‌ها به پیش‌فرض برگشت.'); renderFinancials(); };

  window.exportData = () => exportCSV('melkino-export.csv', allProperties());
  window.exportMarketerReport = () => exportCSV('melkino-marketers.csv', readJSON(LS.marketers, []));
  window.exportPinnedReport = () => exportCSV('melkino-pinned.csv', allProperties().filter((p) => p.isPinned));
  window.exportServiceReport = () => exportCSV('melkino-services.csv', readJSON(LS.services, []));

  function exportCSV(filename, rows) {
    const list = rows || [];
    if (!list.length) { toast('داده‌ای برای خروجی وجود ندارد.', 'warn'); return; }
    const headers = Array.from(new Set(list.flatMap((r) => Object.keys(r))));
    const csv = [headers.join(','), ...list.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('فایل خروجی ساخته شد.');
  }

  function setupAdminLogin() {
    if (page !== 'admin') return;
    const form = $('melkinoAdminLoginForm');
    const unlock = () => {
      document.body.classList.remove('admin-locked');
      const screen = $('melkinoAdminLoginScreen');
      if (screen) screen.style.display = 'none';
    };
    const lock = () => {
      document.body.classList.add('admin-locked');
      const screen = $('melkinoAdminLoginScreen');
      if (screen) screen.style.display = 'flex';
    };
    let savedAdmin = readJSON(LS.admin, null);
    let savedUser = readJSON(LS.user, null);
    let adminCandidate = String(savedUser?.role || '').toLowerCase() === 'admin' ? savedUser : (String(savedAdmin?.role || '').toLowerCase() === 'admin' ? savedAdmin : null);

    // سازگاری با ورود از index.html و نسخه‌های قبلی: اگر ادمین از صفحه اصلی آمده باشد
    // ولی نشست امنیتی جدید هنوز ساخته نشده باشد، همین‌جا نشست معتبر ادمین ساخته می‌شود.
    if (adminCandidate && !authSessionValid(adminCandidate)) {
      const candidateCode = normalizeLoginCode(adminCandidate.code || adminCandidate.uniqueCode || adminCandidate.adminCode || '');
      if (isAdminCode(candidateCode) || adminCandidate.adminCode || adminCandidate.uid === 'admin-demo') {
        const normalizedAdmin = { ...fallbackAdminUser(), ...adminCandidate, role: 'admin', code: 'ADMIN', uniqueCode: 'ADMIN', adminCode: 'ADMIN', status: 'active' };
        writeJSON(LS.user, normalizedAdmin);
        writeJSON(LS.admin, normalizedAdmin);
        createAuthSession(normalizedAdmin, 'ADMIN');
        savedUser = normalizedAdmin;
        savedAdmin = normalizedAdmin;
      }
    }

    if ((String(savedAdmin?.role || '').toLowerCase() === 'admin' || String(savedUser?.role || '').toLowerCase() === 'admin') && authSessionValid(savedUser || savedAdmin)) unlock();
    else { clearAuthSession('admin_session_missing_or_expired'); lock(); }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = normalizeLoginCode($('melkinoAdminCode')?.value || '');
        const err = $('melkinoAdminLoginError');
        if (err) err.style.display = 'none';

        if (isLoginLocked()) {
          if (err) { err.style.display = 'block'; err.textContent = 'ورود به دلیل تلاش‌های ناموفق موقتاً قفل شده است.'; }
          return;
        }
        if (isAdminCode(code)) {
          const base = readJSON(LS.users, []).find((u) => u.role === 'admin') || fallbackAdminUser();
          const normalized = rememberLoggedInUser({ ...fallbackAdminUser(), ...base, role: 'admin', code: 'ADMIN' }, code);
          writeJSON(LS.admin, normalized);
          unlock();
          renderEverything();
          toast('ورود ادمین انجام شد.');
        } else if (isAgencyCode(code)) {
          const agent = readJSON(LS.users, []).find((u) => {
            if (u.role === 'admin') return false;
            if (String(u.status || 'active').toLowerCase() === 'inactive') return false;
            const fields = [u.uniqueCode, u.code, u.agencyCode].filter(Boolean).map(normalizeLoginCode);
            return fields.includes(code);
          });
          if (!agent && !code.startsWith('MK-') && !code.startsWith('ST-')) {
            recordFailedLogin(code, 'admin_screen_non_existing_agency_code');
            if (err) { err.style.display = 'block'; err.textContent = 'کد واردشده معتبر نیست یا غیرفعال شده است.'; }
            return;
          }
          const normalizedUser = code.startsWith('MK-') ? marketerUserFromRecord(code, findLocalMarketerByCode(code)) : { ...fallbackAgencyUser(code), ...agent, role: 'consultant', code, uniqueCode: code };
          rememberLoggedInUser(normalizedUser, code);
          toast(code.startsWith('MK-') ? 'این کد بازاریاب است؛ در حال انتقال به پنل بازاریاب.' : 'این کد بنگاه‌دار است؛ در حال انتقال به پنل بنگاه‌دار.', 'warn');
          location.href = code.startsWith('MK-') ? 'marketer.html' : 'panel.html';
        } else if (err) {
          recordFailedLogin(code, 'admin_screen_bad_format');
          err.style.display = 'block';
        }
      });
    }
    const out = $('melkinoAdminLogoutBtn');
    if (out) out.addEventListener('click', () => {
      clearAuthSession('admin_logout');
      lock();
    });
  }

  function roleSecurityGuard() {
    const user = readJSON(LS.user, null);
    const protectedPage = ['admin','panel','marketer','staff'].includes(page);
    if (!user) {
      if (['marketer','staff'].includes(page)) { location.href = 'index.html'; return false; }
      return true;
    }
    if (protectedPage && !authSessionValid(user)) {
      const target = page === 'admin' ? 'admin.html' : 'index.html';
      clearAuthSession('protected_page_invalid_session');
      location.href = target;
      return false;
    }
    const role = String(user.role || '').toLowerCase();
    const safeGo = (url) => { if (!location.pathname.toLowerCase().endsWith(url.toLowerCase())) location.href = url; };
    if (page === 'admin' && role !== 'admin') { logSecurityEvent('route_blocked', { wanted: page, role }); safeGo(role === 'marketer' ? 'marketer.html' : role === 'staff' ? 'staff.html?code=' + encodeURIComponent(user.code || '') : 'panel.html'); return false; }
    if (page === 'panel' && !['consultant','agency'].includes(role)) { logSecurityEvent('route_blocked', { wanted: page, role }); safeGo(role === 'admin' ? 'admin.html' : role === 'marketer' ? 'marketer.html' : 'staff.html?code=' + encodeURIComponent(user.code || '')); return false; }
    if (page === 'marketer' && role !== 'marketer') { logSecurityEvent('route_blocked', { wanted: page, role }); safeGo(role === 'admin' ? 'admin.html' : role === 'staff' ? 'staff.html?code=' + encodeURIComponent(user.code || '') : 'panel.html'); return false; }
    if (page === 'staff' && role !== 'staff') { logSecurityEvent('route_blocked', { wanted: page, role }); safeGo(role === 'admin' ? 'admin.html' : role === 'marketer' ? 'marketer.html' : 'panel.html'); return false; }
    refreshAuthSession();
    localStorage.setItem('melkino_last_activity', String(Date.now()));
    return true;
  }

  function renderEverything() {
    enforcePropertyLifecycle();
    renderIndexStats();
    renderPanelProperties();
    renderServiceListPanel();
    renderTickets();
    renderMembers();
    renderAdminProperties();
    renderCodes();
    renderMarketers();
    renderPinnedFiles();
    renderServiceRequests();
    renderAgencyPages();
    renderFinancials();
    renderAdminSettings();
    renderPlanSelects();
  }

  function initPanel() {
    if (page !== 'panel') return;
    const requested = decodeURIComponent((location.hash || '').replace(/^#/, '')).trim();
    let user = readJSON(LS.user, null);
    if (user && !['consultant','agency'].includes(String(user.role || '').toLowerCase())) {
      routeAfterCodeLogin(user);
      return;
    }
    if (user?.role === 'admin') {
      writeJSON(LS.admin, user);
      location.href = 'admin.html';
      return;
    }
    if (user) {
      const screen = $('login-screen');
      if (screen) screen.style.display = 'none';
      bindUserProfile(user);
    } else if (location.hash === '#register') {
      window.switchAuth('register');
    }
    activatePanelFromHash();
    window.addEventListener('hashchange', activatePanelFromHash);
    setupClock();
    setText('daily-quote', 'فایل تمیز، عکس خوب و پاسخ سریع؛ سه عامل اصلی بستن همکاری موفق هستند.');
    window.onDealTypeChange();
    window.updateSalesServicePrice();
  }

  function initIndex() {
    if (page !== 'index') return;
    // Landing page remains untouched; pricing buttons route to panel/register.
  }

  function initAdmin() {
    if (page !== 'admin') return;
    setupAdminLogin();
    activatePanelFromHash();
    window.addEventListener('hashchange', activatePanelFromHash);
    setupClock();
    if ($('daily-report-date')) $('daily-report-date').value = new Date().toISOString().slice(0, 10);
  }

  window.addEventListener('storage', (event) => {
    if ([LS.props, LS.users, LS.user, LS.settings, LS.codes, LS.marketers, LS.services, LS.pages, LS.tickets, LS.chats].includes(event.key)) {
      propertyCache = getLocalProperties();
      renderEverything();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    seedIfEmpty();
    if (!roleSecurityGuard()) return;
    propertyCache = getLocalProperties();
    initIndex();
    initPanel();
    initAdmin();
    renderEverything();
    initFirebase();
  });

  window.MELKINO_SECURITY = {
    isSessionValid: () => authSessionValid(readJSON(LS.user, null)),
    logout: () => { clearAuthSession('manual_logout'); location.href = 'index.html'; },
    events: () => readJSON(LS.securityEvents, []),
    currentRole: () => String((readJSON(LS.user, null) || {}).role || ''),
    currentCode: () => normalizeCode((readJSON(LS.user, null) || {}).code || '')
  };

  // Expose minimal DB helpers for older auxiliary files.
  window.melkinoCreateProperty = async (p) => { const prop = normalizeProperty(p); upsertLocalProperty(prop); renderEverything(); await addRemote('properties', prop, prop.id); return prop; };
  window.melkinoGetProperties = async () => allProperties();
  window.MELKINO_READY = true;
  console.info('MELKINO runtime loaded: latest explore, 30-day property lifecycle, and hardened route/session guard active.');
})();
