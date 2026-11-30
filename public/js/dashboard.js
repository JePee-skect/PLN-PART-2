/* =====================================================================
   VISITOR MANAGEMENT SYSTEM - PT PLN (PERSERO) PUSHARLIS
   Dashboard Admin: Tabel Data Tamu, Check-in/out & Export Excel
   ===================================================================== */

function initDashboard() {
  if ($('#d1') && $('#d2')) {
    $('#d1').value = $('#d2').value = ymd();
  }
  updateFilterButtons();

  const btnShowAll = $('#btn-show-all');
  if (btnShowAll) {
    btnShowAll.onclick = () => {
      if ($('#d1')) $('#d1').value = '';
      if ($('#d2')) $('#d2').value = '';
      updateFilterButtons();
      renderTable();
      if (typeof say === 'function') {
        say(`Menampilkan seluruh data tamu yang hadir, total ${data.length} pengunjung.`);
      }
    };
  }

  const btnShowToday = $('#btn-show-today');
  if (btnShowToday) {
    btnShowToday.onclick = () => {
      const today = ymd();
      if ($('#d1')) $('#d1').value = today;
      if ($('#d2')) $('#d2').value = today;
      updateFilterButtons();
      renderTable();
      if (typeof say === 'function') {
        const count = data.filter((r) => r.tgl === today).length;
        say(`Menampilkan data tamu hari ini, total ${count} pengunjung.`);
      }
    };
  }

  // Sinkronisasi data awal & polling otomatis per 5 detik untuk admin dashboard
  if (typeof fetchVisitorsFromServer === 'function') {
    fetchVisitorsFromServer();
    if (!window._vmsDashPoll) {
      window._vmsDashPoll = setInterval(() => {
        const dash = $('#v-dashboard') || $('#dashboard');
        if (dash && !dash.classList.contains('hide')) {
          fetchVisitorsFromServer();
        }
      }, 5000);
    }
  }

  ['d1', 'd2', 'q'].forEach((id) => {
    const el = $('#' + id);
    if (el) el.oninput = renderTable;
  });

  const tb = $('#tb');
  if (tb) {
    tb.onclick = (e) => {
      const btn = e.target.closest('button[data-id]');
      if (!btn) return;

      const id = btn.dataset.id;
      const action = btn.dataset.action;

      if (action === 'detail') {
        showVisitorDetail(id);
        return;
      }

      if (action === 'toggle-briefing') {
        const isK3 = (typeof adminRole !== 'undefined' && adminRole === 'admink3');
        if (!isK3) {
          if (typeof say === 'function') {
            say('Hanya Admin K3 yang memiliki wewenang untuk mengubah status briefing.');
          }
          alert('Perhatian: Fitur status briefing ini hanya dapat diubah oleh Petugas Admin K3 (ADMINK3).');
          return;
        }

        const r = data.find((x) => String(x.id) === String(id));
        if (!r) return;

        const currentBriefed = (r.briefed === true || r.briefed === 'true' || r.briefed === 1 || String(r.apd || '').includes('[K3_BRIEFED]'));
        r.briefed = !currentBriefed;

        // Update tag APD untuk redundansi cloud database
        let apdStr = Array.isArray(r.apd) ? r.apd.join(', ') : String(r.apd || '');
        apdStr = apdStr.replace(/\|?\s*\[K3_BRIEFED\]/gi, '').trim();
        if (r.briefed) {
          apdStr = apdStr ? `${apdStr} | [K3_BRIEFED]` : '[K3_BRIEFED]';
        }
        r.apd = apdStr;

        // Simpan langsung ke cache lokal & storage persistent
        const briefedMap = (typeof store !== 'undefined' ? store.get('vms-briefed-ids', {}) : {}) || {};
        briefedMap[String(r.id)] = r.briefed;
        if (typeof store !== 'undefined') {
          store.set('vms-briefed-ids', briefedMap);
          store.set('vms-data', data);
        }

        if (r.briefed && typeof registerBriefedVisitor === 'function') {
          registerBriefedVisitor(r);
        } else if (!r.briefed && typeof unregisterBriefedVisitor === 'function') {
          unregisterBriefedVisitor(r, data);
        }

        renderTable();
        if (typeof syncDataToServer === 'function') {
          syncDataToServer(r.briefed ? r : { ...r, _manualBriefingOff: true });
        }

        const msg = r.briefed
          ? `Tamu ${r.nama} telah selesai diberikan safety briefing K3.`
          : `Status safety briefing untuk ${r.nama} diubah menjadi belum briefing.`;
        if (typeof say === 'function') say(msg);
        return;
      }

      const r = data.find((x) => String(x.id) === String(id));
      if (!r) return;

      if (r.status === 'Check In') {
        r.status = 'Selesai';
        r.outAt  = ymd();
      } else if (r.status === 'Menunggu') {
        r.status = 'Check In';
        r.inAt   = ymd();
      } else {
        r.status = 'Selesai';
        r.outAt  = ymd();
      }

      store.set('vms-data', data);
      if (typeof syncDataToServer === 'function') syncDataToServer(r);
      renderTable();

      const msg = (r.status === 'Selesai')
        ? `${r.nama} sudah check out. Terima kasih atas kunjungannya.`
        : `${r.nama} berhasil check in. Silakan masuk.`;
      say(msg);
    };
  }

  const btnXl = $('#xl');
  if (btnXl) {
    btnXl.onclick = () => exportToExcel();
  }
}

function exportToExcel() {
  if (!data || data.length === 0) {
    alert('Belum ada data tamu untuk diekspor ke Excel.');
    return;
  }

  const today = ymd();
  const fileName = `Data_Tamu_PLN_Pusharlis_${today}.xlsx`;

  // Ambil filter yang sedang aktif jika ada
  const from  = $('#d1') ? $('#d1').value : '';
  const to    = $('#d2') ? $('#d2').value : '';
  const query = $('#q') ? $('#q').value.toLowerCase() : '';

  const filteredData = data.filter((r) => {
    const matchDate  = (!from || r.tgl >= from) && (!to || r.tgl <= to);
    const matchQuery = !query || r.nama.toLowerCase().includes(query);
    return matchDate && matchQuery;
  });

  const exportRows = (filteredData.length > 0) ? filteredData : data;

  const headers = [
    'No',
    'Tanggal Kunjungan',
    'Nama Tamu',
    'No. KTP / Identitas',
    'Nama Perusahaan',
    'Alamat Perusahaan',
    'Pegawai Yang Dituju',
    'Pemakaian APD',
    'Keperluan Kunjungan',
    'Kendaraan (Jenis / No.Pol)',
    'No Name Tag Tamu',
    'Jumlah Tamu',
    'Status Kunjungan',
    'Status Briefing K3'
  ];

  // Susun data dengan nomor KTP dan Name Tag sebagai STRING murni
  const rows = exportRows.map((r, i) => [
    i + 1,
    r.tgl || '',
    r.nama || '',
    String(r.ktp || ''), // Memastikan string murni agar tidak menjadi format ilmiah 1.26E+15
    r.usaha || '',
    r.alamat || '',
    r.pegawai || '',
    Array.isArray(r.apd) ? r.apd.join(', ') : String(r.apd || '').replace(/\|?\s*\[K3_BRIEFED\]/gi, '').trim(),
    r.perlu || '',
    r.kend || '',
    String(r.tag || ''),
    Number(r.jml) || 1,
    r.status || '',
    (r.briefed === true || r.briefed === 'true' || r.briefed === 1) ? 'Sudah Briefing' : 'Belum Briefing'
  ]);

  // JIKA LIBRARY XLSX (SheetJS) TERSEDIA
  if (typeof XLSX !== 'undefined') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    // Format kolom No. KTP (c:3) dan Name Tag (c:10)
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      [3, 10].forEach((cIdx) => {
        const cellRef = XLSX.utils.encode_cell({ r: R, c: cIdx });
        if (ws[cellRef]) {
          ws[cellRef].t = 's'; // Tipe data teks (String)
          ws[cellRef].z = '@'; // Format angka sebagai teks di Excel
        }
      });
    }

    // Penataan lebar kolom agar rapi saat dibuka di Microsoft Excel
    ws['!cols'] = [
      { wch: 6 },  // No
      { wch: 18 }, // Tanggal
      { wch: 25 }, // Nama Tamu
      { wch: 24 }, // No KTP
      { wch: 26 }, // Perusahaan
      { wch: 30 }, // Alamat
      { wch: 24 }, // Pegawai Dituju
      { wch: 30 }, // APD
      { wch: 32 }, // Keperluan
      { wch: 22 }, // Kendaraan
      { wch: 18 }, // Name Tag
      { wch: 12 }, // Jumlah
      { wch: 16 }, // Status
      { wch: 20 }  // Status Briefing
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Data Tamu');

    // Buat file blob .xlsx dan unduh langsung secara instan
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    downloadBlob(blob, fileName);
    if (typeof say === 'function') {
      say('File Excel berhasil diunduh. Silakan buka file tersebut untuk melihat data tamu.');
    }
    return;
  }

  // FALLBACK NATIVE XML: Jika XLSX belum termuat, unduh format SpreadsheetML .xls
  downloadExcelXmlFallback(headers, rows, fileName.replace('.xlsx', '.xls'));
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadExcelXmlFallback(headers, rows, fileName) {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n' +
    ' xmlns:o="urn:schemas-microsoft-com:office:office"\n' +
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"\n' +
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
    '<Styles>\n' +
    ' <Style ss:ID="Header">\n' +
    '  <Font ss:Bold="1" ss:Color="#FFFFFF"/>\n' +
    '  <Interior ss:Color="#17435A" ss:Pattern="Solid"/>\n' +
    '  <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>\n' +
    ' </Style>\n' +
    ' <Style ss:ID="TextFormat">\n' +
    '  <NumberFormat ss:Format="@"/>\n' +
    ' </Style>\n' +
    '</Styles>\n' +
    '<Worksheet ss:Name="Data Tamu">\n' +
    '<Table>\n' +
    '<Row ss:StyleID="Header">\n';

  headers.forEach((h) => {
    xml += ` <Cell><Data ss:Type="String">${esc(h)}</Data></Cell>\n`;
  });
  xml += '</Row>\n';

  rows.forEach((row) => {
    xml += '<Row>\n';
    row.forEach((val, colIdx) => {
      const isNum = (colIdx === 0 || colIdx === 11) && !isNaN(val) && val !== '';
      const type = isNum ? 'Number' : 'String';
      const styleAttr = (colIdx === 3 || colIdx === 10) ? ' ss:StyleID="TextFormat"' : '';
      xml += ` <Cell${styleAttr}><Data ss:Type="${type}">${esc(String(val))}</Data></Cell>\n`;
    });
    xml += '</Row>\n';
  });

  xml += '</Table>\n</Worksheet>\n</Workbook>';

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  downloadBlob(blob, fileName);
  if (typeof say === 'function') {
    say('File Excel berhasil diunduh. Silakan buka file tersebut untuk melihat data.');
  }
}

function formatApdBadges(apd) {
  if (!apd) return '<span class="apd-tag none">Tidak Ada</span>';
  let rawApd = Array.isArray(apd) ? apd.join(', ') : String(apd);
  rawApd = rawApd.replace(/\|?\s*\[K3_BRIEFED\]/gi, '').trim();
  if (!rawApd) return '<span class="apd-tag none">Tidak Ada</span>';
  if (rawApd.toLowerCase().includes('tidak')) {
    return '<span class="apd-tag none">⚠️ Tidak memakai APD</span>';
  }
  const list = rawApd.split(',').map(s => s.trim()).filter(Boolean);
  if (list.length === 0) return '<span class="apd-tag none">Tidak Ada</span>';
  return list.map(item => `<span class="apd-tag">${esc(item)}</span>`).join(' ');
}

function formatStatusBadge(status) {
  if (status === 'Check In') {
    return '<span class="status-badge in">🟢 Check In</span>';
  }
  if (status === 'Selesai') {
    return '<span class="status-badge done">⚪ Selesai</span>';
  }
  return '<span class="status-badge wait">🟡 Menunggu</span>';
}

function formatLogDateTime(val, fallbackDate, fallbackId) {
  let d = null;
  if (val && typeof val === 'string') {
    if (val.includes('T')) {
      d = new Date(val);
    } else if (val.includes(':') && /\d{4}-\d{2}-\d{2}/.test(val)) {
      d = new Date(val.replace(' ', 'T'));
    }
  }
  if (!d || isNaN(d.getTime())) {
    if (fallbackId && String(fallbackId).includes('-')) {
      const ts = parseInt(String(fallbackId).split('-')[0], 10);
      if (!isNaN(ts) && ts > 1000000000000) d = new Date(ts);
    }
  }
  if (!d || isNaN(d.getTime())) {
    if (fallbackDate && /\d{4}-\d{2}-\d{2}/.test(fallbackDate)) {
      d = new Date(fallbackDate + 'T08:00:00');
    } else if (val && /\d{4}-\d{2}-\d{2}/.test(val)) {
      d = new Date(val + 'T08:00:00');
    }
  }
  if (!d || isNaN(d.getTime())) return val || fallbackDate || '—';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const day = d.getDate();
  const m = months[d.getMonth()];
  const y = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${m} ${y}, ${hh}.${mm}`;
}

function showVisitorDetail(id) {
  const r = data.find((x) => String(x.id) === String(id));
  if (!r) return;

  const photoSrc = r.foto || PHOTO_PLACEHOLDER;
  const statusDisplay = formatStatusBadge(r.status);
  const isBriefed = (
    r.briefed === true ||
    r.briefed === 'true' ||
    r.briefed === 1 ||
    String(r.apd || '').includes('[K3_BRIEFED]')
  );

  let cleanApd = Array.isArray(r.apd) ? r.apd.join(', ') : String(r.apd || '');
  cleanApd = cleanApd.replace(/\|?\s*\[K3_BRIEFED\]/gi, '').trim();
  if (!cleanApd) cleanApd = 'Tidak memakai APD';

  const checkInFormatted = formatLogDateTime(r.createdAt || r.inAt, r.tgl, r.id);
  const checkOutFormatted = (r.status === 'Selesai' && (r.outAt || r.updatedAt))
    ? formatLogDateTime(r.outAt || r.updatedAt, r.tgl)
    : (r.outAt && r.outAt !== r.inAt ? formatLogDateTime(r.outAt, r.tgl) : '—');

  const detailHtml = `
    <div class="visitor-detail-modal" style="display:flex;flex-direction:column;font-family:inherit;">
      <!-- Header Profil Tamu -->
      <div style="display:flex;gap:16px;align-items:center;padding-bottom:16px;border-bottom:1px solid #f1f5f9;margin-bottom:18px;">
        <img src="${photoSrc}" alt="${esc(r.nama)}" style="width:72px;height:90px;object-fit:cover;border-radius:8px;border:1.5px solid #cbd5e1;box-shadow:0 4px 10px rgba(0,0,0,0.08);flex-shrink:0;">
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">${esc(r.nama)}</h3>
            ${statusDisplay}
          </div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:#64748b;margin-bottom:4px;">
            <div><span style="font-weight:600;color:#475569;">No. KTP:</span> <span style="font-family:monospace;font-weight:600;color:#0f172a;">${esc(r.ktp || '—')}</span></div>
            <div><span style="font-weight:600;color:#475569;">Name Tag:</span> <span class="tag-badge" style="font-size:11px;">${esc(r.tag || '—')}</span></div>
          </div>
          ${r.alamat ? `<div style="font-size:12px;color:#64748b;"><span style="font-weight:600;color:#475569;">Alamat:</span> ${esc(r.alamat)}</div>` : ''}
        </div>
      </div>

      <!-- Section: Perusahaan & Pegawai Tujuan -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px 20px;">
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><line x1="9" y1="6" x2="9.01" y2="6"></line><line x1="15" y1="6" x2="15.01" y2="6"></line><line x1="9" y1="10" x2="9.01" y2="10"></line><line x1="15" y1="10" x2="15.01" y2="10"></line><line x1="9" y1="14" x2="9.01" y2="14"></line><line x1="15" y1="14" x2="15.01" y2="14"></line><line x1="9" y1="18" x2="15" y2="18"></line></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Perusahaan</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(r.usaha || '—')}</div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Pegawai Tujuan</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(r.pegawai || '—')}</div>
          </div>
        </div>
      </div>

      <!-- Section: Informasi Tambahan -->
      <div style="font-size:15px;font-weight:700;color:#1e293b;margin:20px 0 14px;padding-top:14px;border-top:1px solid #f1f5f9;">Informasi Tambahan</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px 20px;">
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Keperluan</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(r.perlu || '—')}</div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="9" rx="2"></rect><path d="M5 11l2-6h10l2 6"></path><circle cx="7.5" cy="16.5" r="1.5"></circle><circle cx="16.5" cy="16.5" r="1.5"></circle></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Kendaraan</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(r.kend || '—')}</div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Jumlah Tamu</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(r.jml || '1')}</div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Status Induksi</div>
            <div style="font-size:14px;color:${isBriefed ? '#16a34a' : '#475569'};margin-top:3px;font-weight:600;line-height:1.4;">${isBriefed ? 'Ya' : 'Tidak'}</div>
          </div>
        </div>
      </div>

      <!-- Section: APD Yang Dipakai -->
      <div style="font-size:15px;font-weight:700;color:#1e293b;margin:20px 0 14px;padding-top:14px;border-top:1px solid #f1f5f9;">APD Yang Dipakai</div>
      <div>
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a8 8 0 0 0-16 0v2z"></path><path d="M10 10V6a2 2 0 0 1 4 0v4"></path></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">APD</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${esc(cleanApd)}</div>
          </div>
        </div>
      </div>

      <!-- Section: Log Tamu -->
      <div style="font-size:15px;font-weight:700;color:#1e293b;margin:20px 0 14px;padding-top:14px;border-top:1px solid #f1f5f9;">Log Tamu</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px 20px;">
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Jam Check-in</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${checkInFormatted}</div>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="color:#0e7490;flex-shrink:0;margin-top:2px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#334155;line-height:1.3;">Jam Check-out</div>
            <div style="font-size:14px;color:#0f172a;margin-top:3px;font-weight:400;line-height:1.4;">${checkOutFormatted}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const isK3 = (typeof adminRole !== 'undefined' && adminRole === 'admink3');

  let actionBtns = `<button class="btn ghost" onclick="$('#ov').classList.add('hide')">Tutup</button>`;
  actionBtns += `<button class="btn ghost" style="color:#e5483b;border-color:rgba(229,72,59,0.5);" onclick="deleteVisitor('${r.id}')" title="Hapus data tamu ini"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>Hapus</button>`;

  if (isK3) {
    const briefActionLabel = isBriefed
      ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>Batal Briefing'
      : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;margin-right:4px;"><polyline points="20 6 9 17 4 12"></polyline></svg>Selesai Briefing';
    actionBtns += `<button class="btn ghost" style="border-color:${isBriefed ? '#e5483b' : '#27ae60'};color:${isBriefed ? '#e5483b' : '#27ae60'};" onclick="toggleVisitorBriefing('${r.id}')" title="Ubah status safety briefing (Khusus Admin K3)">${briefActionLabel}</button>`;
  }

  if (r.status === 'Check In') {
    actionBtns += `<button class="btn" onclick="updateVisitorStatus('${r.id}', 'Selesai')">Check Out Sekarang</button>`;
  } else if (r.status === 'Menunggu') {
    actionBtns += `<button class="btn" onclick="updateVisitorStatus('${r.id}', 'Check In')">Check In Sekarang</button>`;
  }

  if (typeof openDialog === 'function') {
    openDialog('Detail Data Tamu', detailHtml, actionBtns);
  }
}

function toggleVisitorBriefing(id) {
  const isK3 = (typeof adminRole !== 'undefined' && adminRole === 'admink3');
  if (!isK3) {
    alert('Perhatian: Fitur status briefing ini hanya dapat diubah oleh Petugas Admin K3 (ADMINK3).');
    return;
  }
  const r = data.find((x) => String(x.id) === String(id));
  if (!r) return;
  const currentBriefed = (r.briefed === true || r.briefed === 'true' || r.briefed === 1 || String(r.apd || '').includes('[K3_BRIEFED]'));
  r.briefed = !currentBriefed;

  let apdStr = Array.isArray(r.apd) ? r.apd.join(', ') : String(r.apd || '');
  apdStr = apdStr.replace(/\|?\s*\[K3_BRIEFED\]/gi, '').trim();
  if (r.briefed) {
    apdStr = apdStr ? `${apdStr} | [K3_BRIEFED]` : '[K3_BRIEFED]';
  }
  r.apd = apdStr;

  const briefedMap = (typeof store !== 'undefined' ? store.get('vms-briefed-ids', {}) : {}) || {};
  briefedMap[String(r.id)] = r.briefed;
  if (typeof store !== 'undefined') {
    store.set('vms-briefed-ids', briefedMap);
    store.set('vms-data', data);
  }

  if (r.briefed && typeof registerBriefedVisitor === 'function') {
    registerBriefedVisitor(r);
  } else if (!r.briefed && typeof unregisterBriefedVisitor === 'function') {
    unregisterBriefedVisitor(r, data);
  }

  renderTable();
  showVisitorDetail(id);
  if (typeof syncDataToServer === 'function') {
    syncDataToServer(r.briefed ? r : { ...r, _manualBriefingOff: true });
  }
  const msg = r.briefed
    ? `Tamu ${r.nama} telah selesai diberikan safety briefing K3.`
    : `Status safety briefing untuk ${r.nama} diubah menjadi belum briefing.`;
  if (typeof say === 'function') say(msg);
}

function deleteVisitor(id) {
  const r = data.find((x) => String(x.id) === String(id));
  const nama = r ? r.nama : 'tamu ini';
  if (!confirm(`Apakah Anda yakin ingin menghapus data ${nama}?`)) return;

  data = data.filter((x) => String(x.id) !== String(id));
  store.set('vms-data', data);
  if ($('#ov')) $('#ov').classList.add('hide');
  renderTable();

  // Sinkronkan penghapusan ke cloud server
  if (location.protocol.startsWith('http')) {
    fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', deleteId: String(id) })
    }).catch(() => {});
  }
}

function updateVisitorStatus(id, newStatus) {
  const r = data.find((x) => String(x.id) === String(id));
  if (!r) return;
  r.status = newStatus;
  if (newStatus === 'Check In') r.inAt = ymd();
  if (newStatus === 'Selesai') r.outAt = ymd();
  store.set('vms-data', data);
  if (typeof syncDataToServer === 'function') syncDataToServer(r);
  renderTable();
  if ($('#ov')) $('#ov').classList.add('hide');
  if (typeof say === 'function') {
    say(`${r.nama} berhasil diubah statusnya menjadi ${newStatus}.`);
  }
}

window.showVisitorDetail = showVisitorDetail;
window.updateVisitorStatus = updateVisitorStatus;
window.deleteVisitor = deleteVisitor;
window.toggleVisitorBriefing = toggleVisitorBriefing;

function updateDbStatus(isConnected, count = (data || []).length) {}
window.updateDbStatus = updateDbStatus;

function updateFilterButtons() {
  const d1Val = $('#d1') ? $('#d1').value : '';
  const d2Val = $('#d2') ? $('#d2').value : '';
  const today = ymd();

  const isToday = (d1Val === today && d2Val === today);
  const isAll = (!d1Val && !d2Val);

  if ($('#btn-show-today')) $('#btn-show-today').classList.toggle('on', isToday);
  if ($('#btn-show-all')) $('#btn-show-all').classList.toggle('on', isAll);
}
window.updateFilterButtons = updateFilterButtons;

function renderTable() {
  const tb = $('#tb');
  if (!tb) return;
  updateFilterButtons();

  const today = ymd();
  const from  = $('#d1') ? $('#d1').value : '';
  const to    = $('#d2') ? $('#d2').value : '';
  const query = $('#q') ? $('#q').value.trim().toLowerCase() : '';

  if ($('#s1')) $('#s1').textContent = data.filter((r) => r.tgl === today).length;
  if ($('#s2')) $('#s2').textContent = data.filter((r) => r.inAt === today).length;
  if ($('#s3')) $('#s3').textContent = data.filter((r) => r.outAt === today).length;

  const rows = data.filter((r) => {
    const matchDate  = (!from || r.tgl >= from) && (!to || r.tgl <= to);
    const matchQuery = !query || (r.nama && r.nama.toLowerCase().includes(query)) || (r.usaha && r.usaha.toLowerCase().includes(query));
    return matchDate && matchQuery;
  });

  const getActionBtn = (r) => {
    if (r.status === 'Selesai') {
      return `<button class="btn sm ghost" data-action="detail" data-id="${r.id}" title="Lihat detail lengkap" style="display:inline-flex;align-items:center;gap:4px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg><span>Detail</span></button>`;
    }
    const label = r.status === 'Menunggu' ? 'Check In' : 'Check Out';
    return `
      <div style="display:flex;gap:6px;align-items:center;">
        <button class="btn sm" data-action="status" data-id="${r.id}">${label}</button>
        <button class="btn sm ghost" data-action="detail" data-id="${r.id}" title="Lihat detail lengkap" style="display:inline-flex;align-items:center;gap:4px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg><span>Detail</span></button>
      </div>
    `;
  };

  const getBriefingBtn = (r) => {
    const isBriefed = (r.briefed === true || r.briefed === 'true' || r.briefed === 1 || String(r.apd || '').includes('[K3_BRIEFED]'));
    const isK3 = (typeof adminRole !== 'undefined' && adminRole === 'admink3');

    const checkIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    const crossIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

    if (isBriefed) {
      if (isK3) {
        return `<button class="btn sm" data-action="toggle-briefing" data-id="${r.id}" style="background:#27ae60;border-color:#219150;color:#fff;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:5px 11px;font-size:12px;font-weight:600;" title="Klik untuk membatalkan status briefing (Khusus Admin K3)">${checkIcon}<span>Sudah</span></button>`;
      } else {
        return `<button class="btn sm" data-action="toggle-briefing" data-id="${r.id}" disabled style="background:#27ae60;border-color:#219150;color:#fff;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;opacity:0.75;cursor:not-allowed;padding:5px 11px;font-size:12px;font-weight:600;" title="Sudah briefing K3 (Hanya Admin K3 yang dapat mengubah)">${checkIcon}<span>Sudah</span></button>`;
      }
    } else {
      if (isK3) {
        return `<button class="btn sm ghost" data-action="toggle-briefing" data-id="${r.id}" style="color:#e5483b;border-color:rgba(229,72,59,0.6);background:rgba(229,72,59,0.06);white-space:nowrap;display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:5px 11px;font-size:12px;font-weight:600;" title="Klik untuk menandai sudah briefing K3 (Khusus Admin K3)">${crossIcon}<span>Belum</span></button>`;
      } else {
        return `<button class="btn sm ghost" data-action="toggle-briefing" data-id="${r.id}" disabled style="color:#e5483b;border-color:rgba(229,72,59,0.6);background:rgba(229,72,59,0.06);white-space:nowrap;display:inline-flex;align-items:center;gap:5px;opacity:0.75;cursor:not-allowed;padding:5px 11px;font-size:12px;font-weight:600;" title="Belum briefing K3 (Hanya Admin K3 yang dapat mengubah)">${crossIcon}<span>Belum</span></button>`;
      }
    }
  };

  if (rows.length > 0) {
    tb.innerHTML = rows.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;">
          <img src="${r.foto || PHOTO_PLACEHOLDER}" alt="${esc(r.nama)}" class="tb-thumb" onclick="showVisitorDetail('${r.id}')" title="Klik untuk lihat foto & detail lengkap">
        </td>
        <td>${r.tgl || '—'}</td>
        <td><strong class="tb-name" onclick="showVisitorDetail('${r.id}')" title="Klik untuk lihat detail">${esc(r.nama)}</strong></td>
        <td class="wrap">${esc(r.usaha || '—')}</td>
        <td class="wrap">${esc(r.pegawai || '—')}</td>
        <td class="wrap">${formatApdBadges(r.apd)}</td>
        <td class="wrap">${esc(r.perlu || '—')}</td>
        <td><span style="font-family:monospace;letter-spacing:0.5px;">${esc(r.ktp || '—')}</span></td>
        <td>${esc(r.kend || '—')}</td>
        <td style="text-align:center;"><span class="tag-badge">${esc(r.tag || '—')}</span></td>
        <td style="text-align:center;">${esc(r.jml || '1')} Orang</td>
        <td style="text-align:center;">${formatStatusBadge(r.status)}</td>
        <td style="text-align:center;">${getBriefingBtn(r)}</td>
        <td>${getActionBtn(r)}</td>
      </tr>
    `).join('');
  } else {
    tb.innerHTML = '<tr><td colspan="15" class="e">Tidak ada data tamu.</td></tr>';
  }
}
