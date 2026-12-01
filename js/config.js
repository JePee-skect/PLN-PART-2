/* =====================================================================
   VISITOR MANAGEMENT SYSTEM - PT PLN (PERSERO) PUSHARLIS
   Config & State: Utilitas Dasar, LocalStorage & Kredensial
   ===================================================================== */

// Selektor DOM Cepat
const $  = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// LocalStorage Helper
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }
};

// Format Tanggal & Keamanan Teks
const ymd = (d = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const getPart = (type) => parts.find(part => part.type === type).value;
  return `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;'
}[c]));

// Sesi Login Admin (Default selalu 'user' untuk tamu yang baru membuka web)
let isAdminSession = false;
try {
  isAdminSession = (sessionStorage.getItem('vms-admin-auth') === 'true');
} catch (e) {}

const PURGED_DUMMY_IDS = new Set([
  '1794798197275-ouvpwz',
  '1794795914255-rhpiwj',
  '1794681120848-ncgvkq',
  '1794399629857-kzdtcg',
  '1794399110702-83dw83',
  '1794384138323',
  '1794380051648-b3eqd2',
  '1794374977824-lly8tf',
  '1794374802339-jvugjs'
]);

let role  = isAdminSession ? 'admin' : 'user';
let data  = (store.get('vms-data', []) || []).filter(r => r && r.id && !PURGED_DUMMY_IDS.has(String(r.id)));
store.set('vms-data', data);
let photo = '';

const ROLE_PAGES = ['dashboard', 'registrasi'];
const APD_LIST = ['Safety Helmet', 'Safety Shoes', 'Seragam Kerja'];
const PHOTO_PLACEHOLDER = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 168 233\'%3E%3Crect width=\'168\' height=\'233\' fill=\'%23bdbdbd\'/%3E%3Ccircle cx=\'84\' cy=\'70\' r=\'34\' fill=\'%238a8a8a\'/%3E%3Cpath d=\'M20 170c0-45 30-60 64-60s64 15 64 60z\' fill=\'%238a8a8a\'/%3E%3Ctext x=\'84\' y=\'195\' font-size=\'22\' fill=\'%23f2f2f2\' text-anchor=\'middle\' font-family=\'sans-serif\'%3ENo Image%3C/text%3E%3Ctext x=\'84\' y=\'220\' font-size=\'22\' fill=\'%23f2f2f2\' text-anchor=\'middle\' font-family=\'sans-serif\'%3EAvailable%3C/text%3E%3C/svg%3E';

// Kredensial Resmi Petugas Admin PLN Pusharlis (Mendukung Multi-Akun & Admin K3)
const ADMIN_ACCOUNTS = [
  {
    user: 'admin',
    pass: 'admin123',
    role: 'admin',
    title: 'Petugas Admin',
    sub: 'PLN PUSHARLIS',
    avatar: 'A'
  },
  {
    user: 'ADMINK3',
    pass: 'ADMIN123',
    role: 'admink3',
    title: 'Petugas Admin K3',
    sub: 'K3 & K3LH PUSHARLIS',
    avatar: 'K3'
  }
];

// Fallback kredensial lama untuk kompatibilitas
const ADMIN_CREDENTIALS = {
  user: 'admin',
  pass: 'admin123'
};

let adminRole = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('vms-admin-role') : null) || 'admin';
let adminName = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('vms-admin-name') : null) || 'Petugas Admin';

// Konfigurasi Suara AI EasyVoice (Key Resmi Pengguna)
const DEFAULT_EASYVOICE_KEY = 'ev_a8dd782ce24e59571a03d3cbda4039cd73c68d9a0013647a9d295a6e7cc87e16';
const DEFAULT_EASYVOICE_VOICE = 'af_heart';

// =====================================================================
// SISTEM VALIDASI OTOMATIS STATUS BRIEFING K3
// Kriteria: Nama Tamu, Nama PT/Perusahaan, atau No. KTP
// =====================================================================
const BRIEFING_INVALID_PLACEHOLDERS = new Set([
  '-', '--', 'tidak ada', 'none', 'pribadi', 'individu', 'umum',
  'perorangan', 'n/a', 'na', 'null', 'undefined'
]);

function normalizeKtp(ktp) {
  if (!ktp) return '';
  const digits = String(ktp).replace(/\D/g, '').trim();
  if (digits.length < 6 || /^0+$/.test(digits)) return '';
  return digits;
}

function normalizeCompany(usaha) {
  if (!usaha) return '';
  let str = String(usaha).toLowerCase().trim();
  if (BRIEFING_INVALID_PLACEHOLDERS.has(str)) return '';
  str = str.replace(/^(pt|cv|ud|po|fa|nv|pd|perum|koperasi|yayasan)\.?\s+/gi, '');
  str = str.replace(/\s+(tbk|ltd|inc|co)\.?$/gi, '');
  str = str.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (str.length < 3 || BRIEFING_INVALID_PLACEHOLDERS.has(str)) return '';
  return str;
}

function normalizePersonName(name) {
  if (!name) return '';
  let str = String(name).toLowerCase().trim();
  if (BRIEFING_INVALID_PLACEHOLDERS.has(str)) return '';
  str = str.replace(/^(bapak|bpk|ibu|bu|sdr|sdri|mr|mrs|ms|dr|ir|h|hj)\.?\s+/gi, '');
  str = str.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (str.length < 3 || BRIEFING_INVALID_PLACEHOLDERS.has(str)) return '';
  return str;
}

function matchesVisitorIdentity(target, source) {
  if (!target || !source) return false;

  // 1. Prioritas Utama: No. KTP (NIK Identitas Pribadi)
  const k1 = normalizeKtp(target.ktp);
  const k2 = normalizeKtp(source.ktp);

  // Jika kedua data memiliki No. KTP:
  if (k1 && k2) {
    // Jika No. KTP berbeda, PASTI bukan orang yang sama -> JANGAN diverifikasi (tetap pending)!
    if (k1 !== k2) return false;
    // Jika No. KTP sama persis, PASTI orang yang sama -> langsung otomatis terverifikasi!
    return true;
  }

  // 2. Jika salah satu atau kedua data TIDAK memiliki No. KTP valid:
  const n1 = normalizePersonName(target.nama);
  const n2 = normalizePersonName(source.nama);
  if (n1 && n2) {
    const n1Ph = n1.replace(/y/g, 'i');
    const n2Ph = n2.replace(/y/g, 'i');

    // 2a. Nama persis sama (dengan toleransi y/i)
    if (n1 === n2 || n1Ph === n2Ph) return true;

    // 2b. Toleransi spasi: "jepe cuy" == "jepecuy"
    const n1Flat = n1Ph.replace(/\s+/g, '');
    const n2Flat = n2Ph.replace(/\s+/g, '');
    if (n1Flat && n2Flat && n1Flat === n2Flat) return true;

    // 2c. Prefix multi-kata: "Ahmad Budi" vs "Ahmad Budi Santoso" (>= 2 kata lengkap)
    const w1 = n1Ph.split(' ').filter(Boolean);
    const w2 = n2Ph.split(' ').filter(Boolean);
    if (Math.min(w1.length, w2.length) >= 2 && (n1Ph.startsWith(n2Ph + ' ') || n2Ph.startsWith(n1Ph + ' '))) {
      return true;
    }

    // 2d. Prefix nama depan/panggilan (1 kata / potongan nama): "jepe" vs "jepecuy", "budi" vs "budi santoso"
    //     Karena nama depan/panggilan bisa ambigu dan rawan tertukar, tanpa KTP sama TIDAK boleh auto-verifikasi
    if (n1Flat && n2Flat && Math.min(n1Flat.length, n2Flat.length) >= 3) {
      const shorter = n1Flat.length <= n2Flat.length ? n1Flat : n2Flat;
      const longer  = n1Flat.length <= n2Flat.length ? n2Flat : n1Flat;
      if (longer.startsWith(shorter) && shorter.length < longer.length) {
        return false;
      }
    }
  }

  return false;
}

function registerBriefedVisitor(record) {
  if (!record || typeof store === 'undefined') return;
  const registry = store.get('vms-briefed-registry', []) || [];
  const cleanEntry = {
    nama: record.nama || '',
    ktp: record.ktp || '',
    usaha: record.usaha || '',
    briefedAt: new Date().toISOString()
  };

  if (!normalizeKtp(cleanEntry.ktp) && !normalizeCompany(cleanEntry.usaha) && !normalizePersonName(cleanEntry.nama)) {
    return;
  }

  const alreadyExact = registry.some(item =>
    normalizePersonName(item.nama) === normalizePersonName(cleanEntry.nama) &&
    normalizeCompany(item.usaha) === normalizeCompany(cleanEntry.usaha) &&
    normalizeKtp(item.ktp) === normalizeKtp(cleanEntry.ktp)
  );
  if (!alreadyExact) {
    registry.push(cleanEntry);
    store.set('vms-briefed-registry', registry);
  }
}

function unregisterBriefedVisitor(record, visitorList = data) {
  if (!record || typeof store === 'undefined') return;
  const registry = store.get('vms-briefed-registry', []) || [];

  const activeBriefedRows = (Array.isArray(visitorList) ? visitorList : []).filter(r =>
    r &&
    String(r.id) !== String(record.id) &&
    (r.briefed === true || r.briefed === 'true' || r.briefed === 1 || String(r.apd || '').includes('[K3_BRIEFED]'))
  );

  const nextRegistry = registry.filter(item => {
    if (!matchesVisitorIdentity(record, item)) return true;
    return activeBriefedRows.some(active => matchesVisitorIdentity(active, item));
  });

  store.set('vms-briefed-registry', nextRegistry);
}

function isVisitorPreviouslyBriefed(record, visitorList = data) {
  if (!record) return false;

  // 1. Cek di seluruh data riwayat kunjungan yang briefing-nya aktif
  if (Array.isArray(visitorList)) {
    const matchedHistory = visitorList.some(prev => {
      if (!prev) return false;
      if (prev.id && record.id && String(prev.id) === String(record.id)) return false;
      const wasBriefed = (
        prev.briefed === true ||
        prev.briefed === 'true' ||
        prev.briefed === 1 ||
        String(prev.apd || '').includes('[K3_BRIEFED]')
      );
      if (!wasBriefed) return false;
      return matchesVisitorIdentity(record, prev);
    });
    if (matchedHistory) return true;
  }

  // 2. Cek di registry lokal tamu yang sudah dibriefing
  if (typeof store !== 'undefined') {
    const registry = store.get('vms-briefed-registry', []) || [];
    if (Array.isArray(registry) && registry.some(item => matchesVisitorIdentity(record, item))) {
      return true;
    }
  }

  return false;
}

// Fungsi Penggabungan Data Server dan Status Briefing Lokal / APD Marker
function mergeVisitorsWithLocalState(serverList) {
  if (!Array.isArray(serverList)) return data || [];
  const localMap = new Map((data || []).map(r => [String(r.id), r]));
  const briefedMap = (typeof store !== 'undefined' ? store.get('vms-briefed-ids', {}) : {}) || {};

  const merged = serverList
    .filter(r => r && r.id && !PURGED_DUMMY_IDS.has(String(r.id)))
    .map(serverRow => {
      const id = String(serverRow.id);
      const localRow = localMap.get(id);

      const hasServerExplicit = (serverRow.briefed === true || serverRow.briefed === 'true' || serverRow.briefed === 1);
      const hasApdTag = String(serverRow.apd || '').includes('[K3_BRIEFED]');
      const hasStored = !!briefedMap[id];
      const hasLocal = localRow ? (localRow.briefed === true || localRow.briefed === 'true' || localRow.briefed === 1) : false;

      let isBriefed = false;
      if (serverRow.briefed !== undefined && serverRow.briefed !== null) {
        isBriefed = hasServerExplicit || hasApdTag;
      } else {
        isBriefed = hasApdTag || hasStored || hasLocal;
      }

      const serverApd = String(serverRow.apd || '');
      const inMatch = serverApd.match(/\[IN:([^\]]+)\]/i);
      const outMatch = serverApd.match(/\[OUT:([^\]]+)\]/i);

      const resolvedInAt = inMatch ? inMatch[1] : (
        (localRow && typeof localRow.inAt === 'string' && localRow.inAt.includes('T') && serverRow.inAt && localRow.inAt.startsWith(String(serverRow.inAt).slice(0, 10)))
          ? localRow.inAt
          : serverRow.inAt
      );
      const resolvedOutAt = outMatch ? outMatch[1] : (
        (localRow && typeof localRow.outAt === 'string' && localRow.outAt.includes('T') && serverRow.outAt && localRow.outAt.startsWith(String(serverRow.outAt).slice(0, 10)))
          ? localRow.outAt
          : serverRow.outAt
      );

      briefedMap[id] = isBriefed;
      if (isBriefed) {
        registerBriefedVisitor(serverRow);
      }

      return {
        ...serverRow,
        inAt: resolvedInAt,
        outAt: resolvedOutAt,
        briefed: isBriefed
      };
    });

  if (typeof store !== 'undefined') {
    store.set('vms-briefed-ids', briefedMap);
  }
  return merged;
}

// Sinkronisasi Data Pengunjung Real-time Lintas Perangkat (Cloud Database)
async function fetchVisitorsFromServer() {
  if (!location.protocol.startsWith('http')) return;
  try {
    const res = await fetch('/api/data');
    if (!res.ok) return;
    const json = await res.json();
    if (json && Array.isArray(json.data)) {
      data = mergeVisitorsWithLocalState(json.data);
      store.set('vms-data', data);
      if (typeof updateDbStatus === 'function') updateDbStatus(true, data.length);
      if (typeof renderTable === 'function') renderTable();
    }
  } catch (e) {
    if (typeof updateDbStatus === 'function') updateDbStatus(false, (data || []).length);
  }
}

async function syncDataToServer(payload = data) {
  if (!location.protocol.startsWith('http')) return;
  try {
    const res = await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return;
    const json = await res.json();
    if (json && Array.isArray(json.data)) {
      data = mergeVisitorsWithLocalState(json.data);
      store.set('vms-data', data);
      if (typeof renderTable === 'function') renderTable();
    }
    return json;
  } catch (e) {
    // Abaikan jika offline
  }
}

// Inisialisasi pengambilan data server pertama kali saat halaman dimuat
if (location.protocol.startsWith('http')) {
  fetchVisitorsFromServer();
}
