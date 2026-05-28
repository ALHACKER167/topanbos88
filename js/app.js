/**
 * app.js – Dashboard TopanBos88 v6
 * 3 Tab: Laporan Deposit | Validasi Manual | Laporan Lotto
 */

/* ─────────────── Konstanta ─────────────── */
const BULAN = ['','Januari','Februari','Maret','April','Mei','Juni',
               'Juli','Agustus','September','Oktober','November','Desember'];

/* ─────────────── State ─────────────── */
let validasiMap = {};
let xlsMap      = {};
let autoRefresh = false;
let refreshTimer= null;

/* ─────────────── Helper ─────────────── */
function pad(n) { return String(n).padStart(2,'0'); }

function fmtRp(num) {
  if (!num || num === 0) return '0';
  return Math.round(num).toLocaleString('en-US');
}

function fmtNum(num) {
  if (!num && num !== 0) return '0';
  return Math.round(num).toLocaleString('en-US');
}

function formatReadableDate(ymd) {
  if (!ymd) return '-';
  const [y,m,d] = ymd.split('-');
  return `${parseInt(d)} ${BULAN[parseInt(m)]} ${y}`;
}

function toNum(v) {
  if (!v && v !== 0) return 0;
  const n = parseFloat(String(v).replace(/\./g,'').replace(/,/g,'.'));
  return isNaN(n) ? 0 : n;
}

function parseAmericanNum(s) {
  if (!s) return 0;
  // Remove commas (thousands separator), then parseFloat → strips trailing .00
  const n = parseFloat(String(s).replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
}

function cleanNum(s) {
  if (!s) return 0;
  return parseFloat(String(s).replace(/[^0-9]/g,'')) || 0;
}

function getToday() {
  const t = new Date();
  return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`;
}

function getRandomDate() {
  // Random date within last 30 days
  const now = new Date();
  const daysBack = Math.floor(Math.random() * 30);
  now.setDate(now.getDate() - daysBack);
  return `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
}

/* ─────────────── Jam Real-Time ─────────────── */
function updateClock() {
  const n  = new Date();
  document.getElementById('liveClock').textContent =
    `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())} WIB`;
}
updateClock();
setInterval(updateClock, 1000);

/* ─────────────── Set tanggal default ─────────────── */
(function initDates() {
  const today = getToday();
  document.getElementById('reportDate').value = today;
  document.getElementById('v_date').value     = today;
  document.getElementById('syd_date').value   = today;
  document.getElementById('hk_date').value    = today;
})();

/* ─────────────── Toast ─────────────── */
let toastTimer;
function showToast(msg, type='success') {
  clearTimeout(toastTimer);
  const icons = { success:'✅', error:'❌', warn:'⚠️', info:'ℹ️' };
  document.getElementById('toastIcon').textContent = icons[type] || '✅';
  document.getElementById('toastMsg').textContent  = msg;
  const el = document.getElementById('toast');
  el.className = `toast ${type}`;
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3500);
}

/* ─────────────── Status badge ─────────────── */
function setStatus(el, msg, isErr=false, hide=false) {
  if (hide) { el.classList.add('hidden'); return; }
  el.textContent = msg;
  el.classList.remove('hidden');
  el.classList.toggle('err', isErr);
}

/* ─────────────── Copy helper ─────────────── */
function copyText(text, successMsg) {
  if (!text.trim()) { showToast('Tidak ada teks untuk disalin.', 'warn'); return; }
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg || 'Berhasil disalin!', 'success'))
      .catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}
function fallbackCopy(text, msg) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta); ta.select();
  document.execCommand('copy'); document.body.removeChild(ta);
  showToast(msg || 'Berhasil disalin!', 'success');
}

/* ═══════════════════════════════════════════
   MAIN TABS
   ═══════════════════════════════════════════ */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

/* ═══════════════════════════════════════════
   TAB 1 – LAPORAN DEPOSIT
   ═══════════════════════════════════════════ */

/* --- Step 1: Parse W/L --- */
document.getElementById('parseWLBtn').addEventListener('click', () => {
  const raw = document.getElementById('wlInput').value.trim();
  if (!raw) { showToast('Data W/L kosong!', 'warn'); return; }
  const result = parseWLText(raw);
  if (result.total === 0) {
    showToast('Tidak ada data valid. Pastikan format W/L benar.', 'error');
    setStatus(document.getElementById('wlStatus'), '❌ Gagal parse', true);
    return;
  }
  validasiMap = result.map;
  setStatus(document.getElementById('wlStatus'), `✅ ${result.total} baris parsed`);
  showToast(`Berhasil: ${result.total} data W/L, ${Object.keys(validasiMap).length} upline.`, 'success');
  refreshUplineFilter();
});

document.getElementById('clearWLBtn').addEventListener('click', () => {
  document.getElementById('wlInput').value = '';
  validasiMap = {};
  setStatus(document.getElementById('wlStatus'), '', false, true);
  showToast('Data W/L dihapus.', 'warn');
});

function parseWLText(raw) {
  const lines = raw.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const map = {}; let total = 0;
  for (const line of lines) {
    if (line.startsWith('W/L')) {
      const parts = line.split('\t');
      if (parts.length >= 4) {
        let upline = (parts[3] || '').trim();
        if (!upline || upline === '-') upline = '-';
        map[upline] = (map[upline] || 0) + 1;
        total++;
      }
    }
  }
  return { map, total };
}

/* --- Step 2: Upload Excel --- */
const dropZone  = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const fileNameEl= document.getElementById('fileName');
const xlsStatus = document.getElementById('xlsStatus');
const clearExcelBtn = document.getElementById('clearExcelBtn');

dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault(); dropZone.classList.remove('drag-over');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});
dropZone.addEventListener('click', () => fileInput.click());

// FIX: Reset input value before each click so same file can be re-uploaded
fileInput.addEventListener('click', function() { this.value = ''; });
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

clearExcelBtn.addEventListener('click', () => {
  xlsMap = {};
  fileInput.value = '';
  fileNameEl.textContent = 'Belum ada file dipilih';
  fileNameEl.classList.remove('ok');
  clearExcelBtn.classList.add('hidden');
  setStatus(xlsStatus, '', false, true);
  showToast('File Excel dihapus.', 'warn');
  refreshUplineFilter();
});

function handleFile(file) {
  fileNameEl.textContent = `📂 ${file.name}`;
  fileNameEl.classList.add('ok');

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = new Uint8Array(e.target.result);
      const wb   = XLSX.read(data, { type:'array', cellDates:true });
      const ws   = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(ws, { defval:'' });
      if (!json.length) { showToast('File kosong atau tidak terbaca.','error'); return; }
      xlsMap = buildXlsMap(json);
      const cnt = Object.keys(xlsMap).length;
      setStatus(xlsStatus, `✅ ${json.length} baris, ${cnt} upline`);
      showToast(`Excel berhasil dibaca: ${json.length} member, ${cnt} upline.`, 'success');
      clearExcelBtn.classList.remove('hidden');
      refreshUplineFilter();
      // Auto-proses laporan setelah Excel berhasil diupload
      generateReport();
    } catch(err) {
      showToast('Gagal baca Excel: ' + err.message, 'error');
      setStatus(xlsStatus, '❌ Error baca file', true);
    }
  };
  reader.readAsArrayBuffer(file);
}

function buildXlsMap(rows) {
  const map = {};
  for (const r of rows) {
    let upline = String(r['User name（upline）'] || r['upline'] || '').trim();
    if (!upline || upline === '-') upline = '-';
    const depo = toNum(r['Total Deposit'] || 0);
    const cnt  = toNum(r['Total Deposit Count'] || 0);
    const wd   = toNum(r['Total Withdraw'] || 0);
    if (!map[upline]) map[upline] = { aktif:0, depo:0, wd:0 };
    map[upline].depo += depo;
    map[upline].wd   += wd;
    if (cnt > 0) map[upline].aktif++;
  }
  return map;
}

function refreshUplineFilter() {
  const all = new Set([...Object.keys(validasiMap), ...Object.keys(xlsMap)]);
  all.delete('-');
  // gifters168 selalu ada di pilihan filter, meski tidak ada di data
  all.add('gifters168');
  const sorted = [...all].sort();
  const sel = document.getElementById('uplineFilter');
  const prev = sel.value;
  sel.innerHTML = '<option value="all">Semua Upline</option>' +
    sorted.map(u => `<option value="${u}">${u}</option>`).join('');
  // Pertahankan pilihan sebelumnya jika masih ada
  if ([...sorted, 'all'].includes(prev)) {
    sel.value = prev;
  }
  // Jika sebelumnya "all" (default) → auto-select gifters168
  if (sel.value === 'all') {
    sel.value = 'gifters168';
  }
}

/* ── Step 2 sub-tab toggle ── */
document.querySelectorAll('.step2-tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.step2-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.step2-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('s2panel-' + btn.dataset.s2tab).classList.add('active');
  });
});

/* ── Parse Manual Data ── */
function parseManualNum(v) {
  if (!v && v !== 0) return 0;
  // American format: commas = thousands separator, dot = decimal
  const n = parseFloat(String(v).replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
}

function buildXlsMapFromManual(text) {
  const map = {};
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  let total = 0;
  for (const line of lines) {
    const cols = line.split('\t');
    if (cols.length < 10) continue;
    let upline = (cols[3] || '').trim();
    if (!upline || upline === '-') upline = '-';
    const totalTrx  = parseManualNum(cols[8]);  // total deposit count
    const totalDepo = parseManualNum(cols[9]);   // total deposit amount
    const totalWd   = parseManualNum(cols[11] || '0'); // WD amount
    if (!map[upline]) map[upline] = { aktif:0, depo:0, wd:0 };
    map[upline].depo += totalDepo;
    map[upline].wd   += totalWd;
    if (totalTrx > 0) map[upline].aktif++;
    total++;
  }
  return { map, total };
}

document.getElementById('parseManualBtn').addEventListener('click', () => {
  const raw = document.getElementById('manualDataInput').value.trim();
  if (!raw) { showToast('Data manual kosong!', 'warn'); return; }
  const { map, total } = buildXlsMapFromManual(raw);
  if (total === 0) {
    showToast('Tidak ada data valid. Pastikan format tab-separated benar.', 'error');
    setStatus(document.getElementById('xlsStatus'), '❌ Gagal parse', true);
    return;
  }
  xlsMap = map;
  const cnt = Object.keys(xlsMap).length;
  setStatus(document.getElementById('xlsStatus'), `✅ ${total} member, ${cnt} upline (manual)`, false);
  showToast(`Berhasil: ${total} member dari ${cnt} upline diproses.`, 'success');
  refreshUplineFilter();
});

document.getElementById('clearManualBtn').addEventListener('click', () => {
  document.getElementById('manualDataInput').value = '';
  // Hanya reset xlsMap jika sumber aktif adalah manual
  const manualActive = document.getElementById('s2panel-manual').classList.contains('active');
  if (manualActive) {
    xlsMap = {};
    setStatus(document.getElementById('xlsStatus'), '', false, true);
    showToast('Data manual dihapus.', 'warn');
    refreshUplineFilter();
  } else {
    showToast('Input manual dibersihkan.', 'warn');
  }
});


document.getElementById('generateBtn').addEventListener('click', generateReport);

function generateReport() {
  const valHasData = Object.keys(validasiMap).length > 0;
  const xlsHasData = Object.keys(xlsMap).length > 0;
  if (!valHasData && !xlsHasData) {
    showToast('Belum ada data! Paste W/L dan/atau upload Excel dulu.', 'warn'); return;
  }

  const allUplines = new Set([...Object.keys(validasiMap), ...Object.keys(xlsMap)]);
  // gifters168 selalu ada di laporan meski tidak ada di data manapun
  allUplines.add('gifters168');
  allUplines.delete('-');

  const selUpline = document.getElementById('uplineFilter').value;
  // Jika filter spesifik (bukan "all"), hanya tampilkan upline itu + non-reff ('-')
  // tapi gifters168 tetap masuk jika filter = gifters168
  let keysNamed;
  if (selUpline !== 'all') {
    keysNamed = new Set([selUpline]);
  } else {
    keysNamed = allUplines;
  }

  // Gabungkan dengan non-reff ('-') jika ada data non-reff
  const finalKeys = new Set();
  if (Object.keys(validasiMap).includes('-') || Object.keys(xlsMap).includes('-')) {
    finalKeys.add('-');
  }
  keysNamed.forEach(u => finalKeys.add(u));

  const keys = [...finalKeys].sort((a,b) => {
    if (a === '-') return -1; if (b === '-') return 1; return a.localeCompare(b);
  });

  const platform  = document.getElementById('platformName').value.trim() || 'TopanBos88';
  const dateLabel = formatReadableDate(document.getElementById('reportDate').value);
  const jamLabel  = getJamLabelDeposit();
  const lines = []; const tblRows = [];

  lines.push(`Info : ${platform}`); lines.push(dateLabel); lines.push(`Pukul : ${jamLabel}`);
  let gVal=0, gAktif=0, gDepo=0, gWD=0;

  for (const key of keys) {
    const isNonReff  = key === '-';
    const uplineName = isNonReff ? 'non reff' : key;
    const validasi   = validasiMap[key] || 0;
    const xlsData    = xlsMap[key] || { aktif:0, depo:0, wd:0 };
    const hasXls     = xlsMap[key] !== undefined;
    gVal += validasi; gAktif += xlsData.aktif; gDepo += xlsData.depo; gWD += xlsData.wd;

    lines.push('');
    lines.push(`Refferal : ${uplineName} `);
    lines.push(`Total Validasi : ${validasi}`);

    // Tampilkan baris Member Aktif / Depo / WD hanya jika:
    // - Ada data excel/manual secara global (xlsHasData=true) ATAU
    // - Upline ini memang ada di xlsMap
    // Jika hanya ada data W/L (tidak ada excel sama sekali), skip baris ini
    if (xlsHasData || hasXls) {
      lines.push(`Member Aktif : ${xlsData.aktif > 0 ? xlsData.aktif : 0}`);
      lines.push(`Total Depo : ${xlsData.depo > 0 ? 'Rp. '+fmtRp(xlsData.depo)+',-' : 'Rp. 0,-'}`);
      lines.push(`Total WD : ${xlsData.wd > 0 ? 'Rp. '+fmtRp(xlsData.wd)+',-' : 'Rp. 0,-'}`);
    }

    tblRows.push({ uplineName, isNonReff, validasi, aktif: xlsData.aktif, depo: xlsData.depo, wd: xlsData.wd, hasXls: xlsHasData || hasXls });
  }

  document.getElementById('reportOutput').textContent = lines.join('\n');
  renderTable(tblRows, { gVal, gAktif, gDepo, gWD }, xlsHasData);
  document.getElementById('summaryCard').classList.remove('hidden');
  document.getElementById('reportCard').classList.remove('hidden');
  document.getElementById('reportCard').scrollIntoView({ behavior:'smooth', block:'start' });
  showToast('Laporan berhasil di-generate! 🎉', 'success');
}

function getJamLabelDeposit() {
  const sel = document.getElementById('hourFilter').value;
  if (sel === 'realtime') return `${pad(new Date().getHours())}:00 Wib`;
  return `${sel}:00 Wib`;
}

function renderTable(rows, grand, xlsHasData) {
  const body = rows.map((r,i) => `
    <tr>
      <td class="td-num">${i+1}</td>
      <td class="td-upline ${r.isNonReff?'td-nonreff':''}">${r.uplineName}</td>
      <td class="td-num">${r.validasi}</td>
      ${xlsHasData ? `
      <td class="td-num">${r.aktif > 0 ? r.aktif : '<span class="td-zero">0</span>'}</td>
      <td class="td-depo td-num">${r.depo > 0 ? 'Rp '+fmtRp(r.depo) : '<span class="td-zero">Rp 0</span>'}</td>
      <td class="td-wd td-num">${r.wd > 0 ? 'Rp '+fmtRp(r.wd) : '<span class="td-zero">Rp 0</span>'}</td>
      ` : ''}
    </tr>`).join('');

  const xlsCols = xlsHasData
    ? '<th>Member Aktif</th><th>Total Deposit</th><th>Total WD</th>'
    : '';
  const xlsFoot = xlsHasData
    ? `<td>${grand.gAktif}</td><td class="td-depo">Rp ${fmtRp(grand.gDepo)}</td><td class="td-wd">Rp ${fmtRp(grand.gWD)}</td>`
    : '';

  document.getElementById('summaryTable').innerHTML = `
    <table>
      <thead><tr><th>#</th><th>Upline / Referral</th><th>Total Validasi</th>${xlsCols}</tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="2">TOTAL</td><td>${grand.gVal}</td>${xlsFoot}</tr></tfoot>
    </table>`;
}

/* Auto Refresh */
document.getElementById('autoRefreshBtn').addEventListener('click', () => {
  autoRefresh = !autoRefresh;
  const btn = document.getElementById('autoRefreshBtn');
  btn.textContent = `⏱ Auto Refresh: ${autoRefresh ? 'ON' : 'OFF'}`;
  btn.classList.toggle('active', autoRefresh);
  if (autoRefresh) {
    refreshTimer = setInterval(() => {
      if (Object.keys(validasiMap).length || Object.keys(xlsMap).length) generateReport();
    }, 60_000);
    showToast('Auto Refresh aktif (60 detik).', 'info');
  } else {
    clearInterval(refreshTimer);
    showToast('Auto Refresh dimatikan.', 'warn');
  }
});

/* Copy */
document.getElementById('copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('reportOutput').textContent, 'Laporan berhasil disalin! 📋');
});

/* Regenerate on filter change */
['hourFilter','uplineFilter','platformName','reportDate'].forEach(id => {
  document.getElementById(id).addEventListener('change', () => {
    if (Object.keys(validasiMap).length || Object.keys(xlsMap).length) generateReport();
  });
});


/* ═══════════════════════════════════════════
   TAB 2 – VALIDASI MANUAL
   ═══════════════════════════════════════════ */
document.getElementById('v_generateBtn').addEventListener('click', () => {
  const platform   = document.getElementById('v_platform').value.trim() || 'TopanBos88';
  const dateVal    = document.getElementById('v_date').value;
  const hourSel    = document.getElementById('v_hour').value;
  const validasi   = document.getElementById('v_validasi').value;
  const aktif      = document.getElementById('v_aktif').value;
  const memberDepo = document.getElementById('v_member_depo').value;
  const nominalDepo= parseAmericanNum(document.getElementById('v_nominal_depo').value);
  const memberWd   = document.getElementById('v_member_wd').value;
  const nominalWd  = parseAmericanNum(document.getElementById('v_nominal_wd').value);

  if (!dateVal) { showToast('Pilih tanggal dulu!', 'warn'); return; }

  const jamLabel = hourSel === 'realtime'
    ? `${pad(new Date().getHours())}:00 Wib`
    : `${hourSel}:00 Wib`;

  const lines = [
    `Info : ${platform}`,
    formatReadableDate(dateVal),
    `Pukul : ${jamLabel}`,
    ``,
    `Total Validasi : ${validasi || 0}`,
    ``,
    `Total Member Aktif / Deposit : ${aktif || 0}`,
    `Total Member Yang Deposit : ${memberDepo || 0}`,
    ``,
    `Total Nominal Deposit : Rp. ${fmtRp(nominalDepo)},-`,
    `Total Member Yang Withdraw : ${memberWd || 0}`,
    `Total Nominal Withdraw : Rp. ${fmtRp(nominalWd)},-`
  ];

  document.getElementById('v_reportOutput').textContent = lines.join('\n');
  document.getElementById('v_resultCard').classList.remove('hidden');
  document.getElementById('v_resultCard').scrollIntoView({ behavior:'smooth', block:'start' });
  showToast('Laporan validasi berhasil dibuat! 🎉', 'success');
});

document.getElementById('v_resetBtn').addEventListener('click', () => {
  ['v_validasi','v_aktif','v_member_depo','v_nominal_depo','v_member_wd','v_nominal_wd'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('v_platform').value = 'TopanBos88';
  document.getElementById('v_date').value = getToday();
  document.getElementById('v_hour').value = 'realtime';
  document.getElementById('v_resultCard').classList.add('hidden');
  showToast('Form di-reset.', 'warn');
});

document.getElementById('v_copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('v_reportOutput').textContent, 'Laporan validasi berhasil disalin! 📋');
});


/* ═══════════════════════════════════════════
   TAB 3 – LOTTO TABS
   ═══════════════════════════════════════════ */
document.querySelectorAll('.lotto-tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.lotto-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.lotto-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('lotto-' + btn.dataset.lotto).classList.add('active');
  });
});

/* ── SYDNEY ── */
document.getElementById('syd_randomDate').addEventListener('click', () => {
  document.getElementById('syd_date').value = getRandomDate();
  showToast('Tanggal Sydney di-random!', 'info');
});

document.getElementById('syd_generateBtn').addEventListener('click', () => {
  generateLotto('syd', 'Sydney Lotto');
});
document.getElementById('syd_resetBtn').addEventListener('click', () => resetLotto('syd'));
document.getElementById('syd_copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('syd_reportOutput').textContent, 'Laporan Sydney berhasil disalin! 📋');
});

/* ── HONGKONG ── */
document.getElementById('hk_randomDate').addEventListener('click', () => {
  document.getElementById('hk_date').value = getRandomDate();
  showToast('Tanggal Hongkong di-random!', 'info');
});

document.getElementById('hk_generateBtn').addEventListener('click', () => {
  generateLotto('hk', 'Hongkong Lotto');
});
document.getElementById('hk_resetBtn').addEventListener('click', () => resetLotto('hk'));
document.getElementById('hk_copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('hk_reportOutput').textContent, 'Laporan Hongkong berhasil disalin! 📋');
});

function generateLotto(prefix, pasaranName) {
  const platform = document.getElementById(`${prefix}_platform`).value.trim() || 'TopanBos88';
  const dateVal  = document.getElementById(`${prefix}_date`).value;
  const status   = document.getElementById(`${prefix}_status`).value;
  const toRaw    = document.getElementById(`${prefix}_to`).value.trim();
  const to       = parseAmericanNum(toRaw);
  const winlose  = parseAmericanNum(document.getElementById(`${prefix}_winlose`).value);

  if (!dateVal) { showToast('Pilih tanggal dulu!', 'warn'); return; }
  if (!winlose) { showToast('Total Win/Lose tidak boleh kosong!', 'warn'); return; }

  const lines = [
    `Info : ${platform}`,
    `Perihal : Pendapatan ${pasaranName}`,
    `Tanggal : ${formatReadableDate(dateVal)}`,
    ``
  ];

  // Total TO opsional – jika ada tampilkan, jika kosong tampilkan 0
  lines.push(`Total TO : ${fmtNum(to)},`);
  lines.push(`Total Win/Lose : ${fmtNum(winlose)},- ( ${status} )`);

  document.getElementById(`${prefix}_reportOutput`).textContent = lines.join('\n');
  document.getElementById(`${prefix}_resultCard`).classList.remove('hidden');
  document.getElementById(`${prefix}_resultCard`).scrollIntoView({ behavior:'smooth', block:'start' });
  showToast(`Laporan ${pasaranName} berhasil dibuat! 🎉`, 'success');
}

function resetLotto(prefix) {
  document.getElementById(`${prefix}_platform`).value = 'TopanBos88';
  document.getElementById(`${prefix}_date`).value     = getToday();
  document.getElementById(`${prefix}_status`).value   = 'WIN';
  document.getElementById(`${prefix}_to`).value       = '';
  document.getElementById(`${prefix}_winlose`).value  = '';
  document.getElementById(`${prefix}_resultCard`).classList.add('hidden');
  showToast('Form di-reset.', 'warn');
}

/* ═══════════════════════════════════════════
   TAB: VALIDASI BANK (Harian & Monthly)
   ═══════════════════════════════════════════ */

const BANKS = ['BCA','MANDIRI','BNI','BRI','DANAMON','CIMB','BSI','MAYBANK','DANA','OVO','GOPAY','LINKAJA','JAGO','SEABANK','OCBC','ALLOBANK'];

/* Normalize bank name from raw data */
function normBank(raw) {
  const s = (raw || '').toUpperCase().trim();
  // Match common aliases
  if (s.startsWith('BCA'))      return 'BCA';
  if (s.startsWith('MANDIRI'))  return 'MANDIRI';
  if (s.startsWith('BNI'))      return 'BNI';
  if (s.startsWith('BRI') || s.startsWith('BR'))    return 'BRI';
  if (s.startsWith('DANAMON'))  return 'DANAMON';
  if (s.startsWith('CIMB'))     return 'CIMB';
  if (s.startsWith('BSI'))      return 'BSI';
  if (s.startsWith('MAYBANK'))  return 'MAYBANK';
  if (s.startsWith('DANA'))     return 'DANA';
  if (s.startsWith('OVO'))      return 'OVO';
  if (s.startsWith('GOPAY'))    return 'GOPAY';
  if (s.startsWith('LINKAJA'))  return 'LINKAJA';
  if (s.startsWith('JAGO'))     return 'JAGO';
  if (s.startsWith('SEABANK'))  return 'SEABANK';
  if (s.startsWith('OCBC'))     return 'OCBC';
  if (s.startsWith('ALLOBANK')) return 'ALLOBANK';
  return null;
}

/* Parse W/L text → bank counts object */
function parseBankCounts(raw) {
  const counts = {};
  BANKS.forEach(b => counts[b] = 0);

  const lines = raw.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  let total = 0;

  for (const line of lines) {
    // Support lines that start with W/L (existing format)
    // or lines that contain W/L in column 2 (when row number is present)
    let parts = null;
    if (line.startsWith('W/L')) {
      parts = line.split('\t');
      // parts[4] = bank info
    } else {
      const p = line.split('\t');
      // Check if 3rd col (index 2) is W/L
      if (p[2] === 'W/L') {
        // shift: p[6] = bank info
        const bankRaw = (p[6] || '').split(',')[0];
        const b = normBank(bankRaw);
        if (b) { counts[b]++; total++; }
        continue;
      }
    }

    if (parts) {
      // parts[4] = bank info when starts with W/L
      const bankRaw = (parts[4] || '').split(',')[0];
      const b = normBank(bankRaw);
      if (b) { counts[b]++; total++; }
    }
  }
  return { counts, total };
}

/* Render bank table */
function renderBankTable(counts, containerId) {
  const max = Math.max(...BANKS.map(b => counts[b]));
  const headers = BANKS.map(b => `<th>${b}</th>`).join('');
  const cells = BANKS.map(b => {
    const v = counts[b];
    let cls = v === 0 ? 'bank-zero' : (v === max && max > 0 ? 'bank-hot' : '');
    return `<td class="${cls}">${v}</td>`;
  }).join('');
  document.getElementById(containerId).innerHTML = `
    <table class="bank-table">
      <thead><tr>${headers}</tr></thead>
      <tbody><tr>${cells}</tr></tbody>
    </table>`;
}

/* Format result as tab-separated string */
function bankCountsToTabStr(counts) {
  return BANKS.map(b => counts[b]).join('\t');
}

/* ── Bank Sub-tabs ── */
document.querySelectorAll('.bank-sub-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bank-sub-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.bank-sub-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('bsub-' + btn.dataset.bsub).classList.add('active');
  });
});

/* Init dates */
(function initBankDates() {
  const today = getToday();
  document.getElementById('bh_date').value = today;
  document.getElementById('bm_date').value = today;
})();

/* ── HARIAN ── */
document.getElementById('bh_hitungBtn').addEventListener('click', () => {
  const raw = document.getElementById('bh_wlInput').value.trim();
  if (!raw) { showToast('Data W/L kosong!', 'warn'); return; }
  const { counts, total } = parseBankCounts(raw);
  if (total === 0) { showToast('Tidak ada data bank ditemukan. Cek format data.', 'error'); return; }

  renderBankTable(counts, 'bh_tableWrap');
  const tabStr = bankCountsToTabStr(counts);
  document.getElementById('bh_resultText').textContent = tabStr;
  document.getElementById('bh_resultCard').classList.remove('hidden');
  document.getElementById('bh_resultCard').scrollIntoView({ behavior:'smooth', block:'start' });
  showToast(`${total} validasi dihitung dari ${Object.values(counts).filter(v=>v>0).length} jenis bank! 🏦`, 'success');
});

document.getElementById('bh_clearBtn').addEventListener('click', () => {
  document.getElementById('bh_wlInput').value = '';
  document.getElementById('bh_resultCard').classList.add('hidden');
  showToast('Data harian dihapus.', 'warn');
});

document.getElementById('bh_copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('bh_resultText').textContent, 'Hasil bank berhasil disalin! 📋');
});

/* ── MONTHLY ── */
let monthlyEntries = []; // [{date, label, counts}]

function renderMonthlyEntries() {
  const list = document.getElementById('bm_entriesList');
  document.getElementById('bm_entryCount').textContent = monthlyEntries.length;

  if (monthlyEntries.length === 0) {
    document.getElementById('bm_entriesCard').style.display = 'none';
    document.getElementById('bm_totalCard').classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  document.getElementById('bm_entriesCard').style.display = '';

  list.innerHTML = monthlyEntries.map((e, i) => {
    const cells = BANKS.map(b => {
      const v = e.counts[b];
      return `<td class="${v===0?'bank-zero':''}">${v}</td>`;
    }).join('');
    const headers = BANKS.map(b => `<th>${b}</th>`).join('');
    return `
    <div class="monthly-entry">
      <div class="monthly-entry-head">
        <span class="monthly-entry-date">📅 ${e.label || e.date} &nbsp;|&nbsp; Total: ${e.total} validasi</span>
        <button class="btn btn-ghost btn-sm" onclick="removeMonthlyEntry(${i})">✕ Hapus</button>
      </div>
      <div class="bank-table-wrap">
        <table class="bank-table">
          <thead><tr>${headers}</tr></thead>
          <tbody><tr>${cells}</tr></tbody>
        </table>
      </div>
    </div>`;
  }).join('');

  // Calculate totals
  const totalCounts = {};
  BANKS.forEach(b => totalCounts[b] = 0);
  monthlyEntries.forEach(e => BANKS.forEach(b => totalCounts[b] += e.counts[b]));

  renderBankTable(totalCounts, 'bm_totalTableWrap');
  document.getElementById('bm_resultText').textContent = bankCountsToTabStr(totalCounts);
  document.getElementById('bm_totalCard').classList.remove('hidden');
}

window.removeMonthlyEntry = function(idx) {
  monthlyEntries.splice(idx, 1);
  renderMonthlyEntries();
  showToast('Entri dihapus.', 'warn');
};

document.getElementById('bm_addBtn').addEventListener('click', () => {
  const raw = document.getElementById('bm_wlInput').value.trim();
  if (!raw) { showToast('Data W/L kosong!', 'warn'); return; }
  const { counts, total } = parseBankCounts(raw);
  if (total === 0) { showToast('Tidak ada data bank ditemukan.', 'error'); return; }

  const date  = document.getElementById('bm_date').value || getToday();
  const label = document.getElementById('bm_label').value.trim() || date;

  monthlyEntries.push({ date, label, counts, total });
  renderMonthlyEntries();

  // Clear inputs
  document.getElementById('bm_wlInput').value = '';
  document.getElementById('bm_label').value = '';
  showToast(`Entri "${label}" ditambahkan! (${total} validasi)`, 'success');
});

document.getElementById('bm_clearAllBtn').addEventListener('click', () => {
  if (monthlyEntries.length === 0) { showToast('Tidak ada entri.', 'warn'); return; }
  monthlyEntries = [];
  renderMonthlyEntries();
  showToast('Semua entri monthly dihapus.', 'warn');
});

document.getElementById('bm_copyBtn').addEventListener('click', () => {
  copyText(document.getElementById('bm_resultText').textContent, 'Total monthly berhasil disalin! 📋');
});
