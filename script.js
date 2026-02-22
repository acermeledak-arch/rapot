// ===== Rekap Data Rapot — Full Rewrite with Supabase =====
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ===== Configuration =====
const CONFIG = {
    API_KEY: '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',
    API_URL: 'https://openrouter.ai/api/v1/chat/completions',
    MODEL: 'google/gemini-2.0-flash-001',
    MAX_RETRIES: 2
};

const SUPABASE_URL = 'https://arbovmbneaxblijbtykb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFyYm92bWJuZWF4YmxpamJ0eWtiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE2NTYzMzcsImV4cCI6MjA4NzIzMjMzN30.jzVQBez-szKrBXiY2OsZjKydxNA0BIwsi9k2-X19i1g';

// ===== Predefined Subject Order & Codes =====
const SUBJECT_ORDER = ['PAI', 'PP', 'BINDO', 'BING', 'MTK', 'IPA', 'IPS', 'PJOK', 'SENI', 'INF'];
const SUBJECT_COLUMNS = ['pai', 'pp', 'bindo', 'bing', 'mtk', 'ipa', 'ips', 'pjok', 'seni', 'inf'];
const SEMESTER_ORDER = ['7-1', '7-2', '8-1', '8-2', '9-1'];

function sortSubjects(subjectsSet) {
    const arr = Array.from(subjectsSet);
    return arr.sort((a, b) => {
        const idxA = SUBJECT_ORDER.indexOf(a);
        const idxB = SUBJECT_ORDER.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
    });
}

// ===== Supabase Client =====
let db;
try {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} catch (e) {
    console.error('Supabase init error:', e);
}

// ===== State =====
let uploadedFiles = [];

// ===== DOM Elements (initialized after DOM ready) =====
let uploadZone, fileInput, fileList, fileItems, processBtn, clearAllBtn;
let processingSection, processingLog, progressFill, progressText, progressPercent;
let uploadResultSection, uploadStats, uploadAgainBtn, uploadSection, dbStatusEl;
let tabs, tabContents;
let dataCardsGrid, refreshDataBtn;
let completenessHead, completenessBody;
let successModal, modalStats, modalCardsGrid, modalSubtitle, modalCloseBtn;
let exportBtn, exportStats;
let pdfArchiveList, pdfWaliFilter;

document.addEventListener('DOMContentLoaded', function () {
    // ===== Preloader =====
    const preloader = document.getElementById('preloader');
    const infoModal = document.getElementById('infoModal');
    const infoCloseBtn = document.getElementById('infoCloseBtn');
    const waliModal = document.getElementById('waliModal');
    const waliCloseBtn = document.getElementById('waliCloseBtn');
    const waliListContainer = document.getElementById('waliListContainer');

    setTimeout(() => {
        preloader.classList.add('fade-out');
        setTimeout(() => {
            preloader.style.display = 'none';
            infoModal.classList.add('active');
        }, 600);
    }, 2500);

    // Info popup → close → open wali popup
    function closeInfoShowWali() {
        infoModal.classList.remove('active');
        waliModal.classList.add('active');
        loadWaliList();
    }
    infoCloseBtn.addEventListener('click', closeInfoShowWali);
    infoModal.addEventListener('click', e => { if (e.target === infoModal) closeInfoShowWali(); });

    // Wali popup close
    waliCloseBtn.addEventListener('click', () => waliModal.classList.remove('active'));
    waliModal.addEventListener('click', e => { if (e.target === waliModal) waliModal.classList.remove('active'); });

    // Load wali kelas data
    async function loadWaliList() {
        try {
            const { data: grades, error } = await db
                .from('grades')
                .select('wali_kelas, kelas, semester');
            if (error) throw error;

            if (!grades || grades.length === 0) {
                waliListContainer.innerHTML = '<div class="info-box" style="text-align:center;color:var(--text-muted);">Belum ada data wali kelas.</div>';
                return;
            }

            // Group by wali_kelas
            const waliMap = {};
            grades.forEach(g => {
                if (!g.wali_kelas) return;
                if (!waliMap[g.wali_kelas]) waliMap[g.wali_kelas] = new Set();
                waliMap[g.wali_kelas].add(`${g.kelas}-${g.semester}`);
            });

            const sorted = Object.entries(waliMap).sort((a, b) => a[0].localeCompare(b[0]));

            waliListContainer.innerHTML = sorted.map(([name, semesters], i) => {
                const badges = [...semesters].sort().map(s => {
                    const [k, sem] = s.split('-');
                    return `<span class="info-tag">Kelas ${k} Sem ${sem}</span>`;
                }).join('');
                return `<div class="info-box" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <span style="font-size:0.82rem;font-weight:600;color:var(--text-primary);min-width:140px;">
                        ${i + 1}. ${name}
                    </span>
                    <div class="info-tags" style="flex:1;">${badges}</div>
                </div>`;
            }).join('');
        } catch (err) {
            waliListContainer.innerHTML = `<div class="info-box" style="color:var(--error);">Error: ${err.message}</div>`;
        }
    }

    // DOM Elements
    uploadZone = document.getElementById('uploadZone');
    fileInput = document.getElementById('fileInput');
    fileList = document.getElementById('fileList');
    fileItems = document.getElementById('fileItems');
    processBtn = document.getElementById('processBtn');
    clearAllBtn = document.getElementById('clearAllBtn');
    processingSection = document.getElementById('processingSection');
    processingLog = document.getElementById('processingLog');
    progressFill = document.getElementById('progressFill');
    progressText = document.getElementById('progressText');
    progressPercent = document.getElementById('progressPercent');
    uploadResultSection = document.getElementById('uploadResultSection');
    uploadStats = document.getElementById('uploadStats');
    uploadAgainBtn = document.getElementById('uploadAgainBtn');
    uploadSection = document.getElementById('uploadSection');
    dbStatusEl = document.getElementById('dbStatus');

    tabs = document.querySelectorAll('.tab');
    tabContents = document.querySelectorAll('.tab-content');

    dataCardsGrid = document.getElementById('dataCardsGrid');
    refreshDataBtn = document.getElementById('refreshDataBtn');
    completenessHead = document.getElementById('completenessHead');
    completenessBody = document.getElementById('completenessBody');

    successModal = document.getElementById('successModal');
    modalStats = document.getElementById('modalStats');
    modalCardsGrid = document.getElementById('modalCardsGrid');
    modalSubtitle = document.getElementById('modalSubtitle');
    modalCloseBtn = document.getElementById('modalCloseBtn');

    exportBtn = document.getElementById('exportBtn');
    exportStats = document.getElementById('exportStats');
    pdfArchiveList = document.getElementById('pdfArchiveList');
    pdfWaliFilter = document.getElementById('pdfWaliFilter');

    // ===== Check DB Connection =====
    checkDB();

    // ===== Tab Navigation =====
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.tab;
            tabs.forEach(t => t.classList.remove('active'));
            tabContents.forEach(tc => tc.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(`tab${target.charAt(0).toUpperCase() + target.slice(1)}`).classList.add('active');

            if (target === 'data') { loadDataCards(); loadCompletenessTable(); loadPdfArchive(); }
            if (target === 'export') loadExportStats();
        });
    });

    // ===== File Upload Handlers =====
    uploadZone.addEventListener('click', () => fileInput.click());
    uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
    uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
    uploadZone.addEventListener('drop', e => {
        e.preventDefault(); uploadZone.classList.remove('drag-over');
        handleFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener('change', () => handleFiles(fileInput.files));
    clearAllBtn.addEventListener('click', resetUpload);
    uploadAgainBtn.addEventListener('click', resetUpload);
    processBtn.addEventListener('click', startProcessing);
    refreshDataBtn.addEventListener('click', () => { loadDataCards(); loadCompletenessTable(); loadPdfArchive(); });
    exportBtn.addEventListener('click', downloadFullExcel);
    pdfWaliFilter.addEventListener('change', () => loadPdfArchive());
    modalCloseBtn.addEventListener('click', () => successModal.classList.remove('active'));
    successModal.addEventListener('click', e => { if (e.target === successModal) successModal.classList.remove('active'); });

    // Student detail modal close
    const studentDetailModal = document.getElementById('studentDetailModal');
    const studentDetailCloseBtn = document.getElementById('studentDetailCloseBtn');
    studentDetailCloseBtn.addEventListener('click', () => studentDetailModal.classList.remove('active'));
    studentDetailModal.addEventListener('click', e => { if (e.target === studentDetailModal) studentDetailModal.classList.remove('active'); });
});

// ===== Check DB Connection =====
async function checkDB() {
    try {
        const { count, error } = await db.from('students').select('*', { count: 'exact', head: true });
        if (error) throw error;
        dbStatusEl.textContent = `Database OK • ${count} siswa`;
        dbStatusEl.parentElement.style.borderColor = 'rgba(52,211,153,0.2)';
        dbStatusEl.parentElement.style.background = 'rgba(52,211,153,0.1)';
    } catch (err) {
        dbStatusEl.textContent = 'DB Error';
        dbStatusEl.parentElement.style.borderColor = 'rgba(248,113,113,0.2)';
        dbStatusEl.parentElement.style.background = 'rgba(248,113,113,0.1)';
        dbStatusEl.parentElement.querySelector('.badge-dot').style.background = '#f87171';
        console.error('DB check error:', err);
    }
}

function handleFiles(files) {
    const pdfFiles = Array.from(files).filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (pdfFiles.length === 0) return;

    uploadedFiles.push(...pdfFiles);
    renderFileList();
    fileList.style.display = 'block';
    processBtn.style.display = 'flex';
}

function renderFileList() {
    fileItems.innerHTML = uploadedFiles.map((file, i) => `
        <div class="file-item" id="file-${i}">
            <div class="file-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            </div>
            <div class="file-info">
                <div class="file-name">${escapeHtml(file.name)}</div>
                <div class="file-size">${(file.size / 1024).toFixed(1)} KB</div>
            </div>
            <span class="file-status ready" id="status-${i}">Siap</span>
            <button class="file-remove" onclick="removeFile(${i})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
        </div>
    `).join('');
}

window.removeFile = function (index) {
    uploadedFiles.splice(index, 1);
    if (uploadedFiles.length === 0) resetUpload();
    else renderFileList();
};

function resetUpload() {
    uploadedFiles = [];
    fileItems.innerHTML = '';
    fileList.style.display = 'none';
    processBtn.style.display = 'none';
    processingSection.style.display = 'none';
    uploadResultSection.style.display = 'none';
    uploadSection.querySelector('.upload-zone').style.display = 'block';
    fileInput.value = '';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ===== PDF Text Extraction (Chunked, 12 pages per chunk, NO page skipping) =====
const MAX_PAGES_PER_CHUNK = 12;

async function extractTextChunksFromPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const totalPages = pdf.numPages;
    const chunks = [];

    for (let start = 1; start <= totalPages; start += MAX_PAGES_PER_CHUNK) {
        const end = Math.min(start + MAX_PAGES_PER_CHUNK - 1, totalPages);
        let chunkText = '';

        for (let i = start; i <= end; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageText = content.items.map(item => item.str).join(' ');
            chunkText += `[HALAMAN ${i}]\n${pageText}\n\n`;
        }

        chunks.push({ text: chunkText, startPage: start, endPage: end });
    }

    return { chunks, totalPages };
}

// ===== AI Extraction =====
async function extractDataWithAI(text, fileName, chunkLabel) {
    const systemPrompt = `Kamu adalah AI yang ahli mengekstrak data dari rapot siswa Indonesia.
Tugasmu adalah mengekstrak data berikut dari teks rapot yang diberikan:

1. Nama Siswa (lengkap)
2. NIS (Nomor Induk Siswa) - WAJIB ada
3. NISN (Nomor Induk Siswa Nasional) - jika ada
4. Kelas - angka DAN huruf. Contoh: kelas=7, kelas_huruf="A"
   Konversi romawi: VII=7, VIII=8, IX=9
5. Semester (1 atau 2)
6. Tahun Ajaran - contoh: "2024/2025"
7. Nama Wali Kelas - biasanya ada di halaman terakhir rapot
8. Daftar Mata Pelajaran beserta Nilainya

PENTING: Kembalikan data dalam format JSON yang valid, tanpa markdown code block. Format:
{
  "nama": "Nama Lengkap Siswa",
  "nis": "nomor NIS",
  "nisn": "nomor NISN atau kosong",
  "kelas": 7,
  "kelas_huruf": "A",
  "semester": 1,
  "tahun_ajaran": "2024/2025",
  "wali_kelas": "Nama Wali Kelas, S.Pd",
  "nilai": {
    "PAI": 85,
    "PP": 90
  }
}

Jika dalam satu bagian terdapat data rapot untuk beberapa siswa, kembalikan sebagai array:
[
  { ... data siswa 1 ... },
  { ... data siswa 2 ... }
]

Jika hanya 1 record, tetap kembalikan sebagai array dengan 1 elemen.

Pastikan:
- Nama mata pelajaran ditulis lengkap dan konsisten
- Nilai berupa angka
- Hanya ekstrak data yang memang ada dalam teks
- Kelas: angka saja di field "kelas" (7/8/9), huruf kelas di "kelas_huruf" (A/B/C/D)
- Tahun ajaran dalam format "YYYY/YYYY" (contoh: "2024/2025")
- Urutan dan nama mata pelajaran di dalam "nilai" HARUS menggunakan KODE SINGKATAN berikut:
  1. PAI (Pendidikan Agama Islam dan Budi Pekerti)
  2. PP (Pendidikan Pancasila)
  3. BINDO (Bahasa Indonesia)
  4. BING (Bahasa Inggris)
  5. MTK (Matematika)
  6. IPA (Ilmu Pengetahuan Alam)
  7. IPS (Ilmu Pengetahuan Sosial)
  8. PJOK (Pendidikan Jasmani, Olahraga, dan Kesehatan)
  9. SENI (Seni, Budaya dan Prakarya)
  10. INF (Informatika)
- Gunakan KODE SINGKATAN di atas sebagai key di JSON, BUKAN nama lengkap
- Wali kelas biasanya ada di halaman ke-3 dari setiap rapot siswa`;

    const userPrompt = `Berikut adalah teks yang diekstrak dari file PDF rapot bernama "${fileName}" (${chunkLabel}):\n\n${text}`;

    for (let attempt = 0; attempt <= CONFIG.MAX_RETRIES; attempt++) {
        try {
            const response = await fetch(CONFIG.API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${CONFIG.API_KEY}`,
                    'HTTP-Referer': window.location.href,
                    'X-Title': 'Rekap Data Rapot'
                },
                body: JSON.stringify({
                    model: CONFIG.MODEL,
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userPrompt }
                    ],
                    temperature: 0.1,
                    max_tokens: 4096
                })
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                if (response.status === 429) {
                    const retryAfter = response.headers.get('retry-after');
                    const waitTime = retryAfter ? Math.max(parseInt(retryAfter) * 1000, 5000) : 15000;
                    addLog(`⏳ Rate limit, menunggu ${Math.round(waitTime / 1000)}s...`, 'info');
                    await sleep(waitTime);
                    attempt--;
                    continue;
                }
                throw new Error(`API Error ${response.status}: ${errData.error?.message || response.statusText}`);
            }

            const data = await response.json();
            const content = data.choices[0].message.content.trim();

            let jsonStr = content;
            const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (codeBlockMatch) jsonStr = codeBlockMatch[1].trim();

            const parsed = JSON.parse(jsonStr);
            return Array.isArray(parsed) ? parsed : [parsed];

        } catch (err) {
            if (attempt < CONFIG.MAX_RETRIES) {
                addLog(`⚠️ Retry ${attempt + 1} untuk ${fileName} ${chunkLabel}: ${err.message}`, 'error');
                await sleep(2000 * (attempt + 1));
            } else {
                throw err;
            }
        }
    }
}

// ===== Supabase Upsert =====
async function upsertToSupabase(records) {
    let inserted = 0, updated = 0, errors = 0;

    for (const record of records) {
        try {
            if (!record.nis) {
                addLog(`⚠️ Skip ${record.nama}: NIS kosong`, 'error');
                errors++;
                continue;
            }

            // Upsert student
            const { data: student, error: studentError } = await db
                .from('students')
                .upsert({
                    nis: record.nis,
                    nisn: record.nisn || null,
                    nama: record.nama,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'nis' })
                .select('id')
                .single();

            if (studentError) throw studentError;

            // Build grade row
            const gradeRow = {
                student_id: student.id,
                kelas: record.kelas,
                kelas_huruf: record.kelas_huruf || null,
                semester: record.semester,
                tahun_ajaran: record.tahun_ajaran || null,
                wali_kelas: record.wali_kelas || null,
                updated_at: new Date().toISOString()
            };

            // Map subject values
            if (record.nilai) {
                for (let s = 0; s < SUBJECT_ORDER.length; s++) {
                    const code = SUBJECT_ORDER[s];
                    const col = SUBJECT_COLUMNS[s];
                    if (record.nilai[code] !== undefined) {
                        gradeRow[col] = parseInt(record.nilai[code]) || null;
                    }
                }
            }

            // Check if grade already exists
            const { data: existing } = await db
                .from('grades')
                .select('id')
                .eq('student_id', student.id)
                .eq('kelas', record.kelas)
                .eq('semester', record.semester)
                .single();

            if (existing) {
                const { error: updateErr } = await db
                    .from('grades')
                    .update(gradeRow)
                    .eq('id', existing.id);
                if (updateErr) throw updateErr;
                updated++;
            } else {
                const { error: insertErr } = await db
                    .from('grades')
                    .insert(gradeRow);
                if (insertErr) throw insertErr;
                inserted++;
            }
        } catch (err) {
            addLog(`❌ DB Error untuk ${record.nama}: ${err.message}`, 'error');
            errors++;
        }
    }

    return { inserted, updated, errors };
}

// ===== Processing Pipeline =====
async function startProcessing() {
    if (uploadedFiles.length === 0) return;

    const totalFiles = uploadedFiles.length;

    uploadSection.querySelector('.upload-zone').style.display = 'none';
    processBtn.style.display = 'none';
    processingSection.style.display = 'block';
    uploadResultSection.style.display = 'none';
    processingLog.innerHTML = '';

    addLog('🚀 Memulai proses ekstraksi data rapot...', 'info');

    // Phase 1: Extract text chunks
    const fileChunks = [];
    let totalChunks = 0;

    for (let i = 0; i < totalFiles; i++) {
        const file = uploadedFiles[i];
        updateFileStatus(i, 'processing', 'Membaca...');

        try {
            addLog(`📄 Mengekstrak teks dari ${file.name}...`, 'info');
            const { chunks, totalPages } = await extractTextChunksFromPDF(file);

            if (chunks.length > 1) {
                addLog(`📑 ${file.name}: ${totalPages} hal → ${chunks.length} bagian`, 'info');
            } else {
                addLog(`✅ ${file.name}: ${totalPages} halaman`, 'success');
            }

            fileChunks.push({ file, chunks, fileIndex: i });
            totalChunks += chunks.length;
        } catch (err) {
            addLog(`❌ Gagal membaca ${file.name}: ${err.message}`, 'error');
            updateFileStatus(i, 'error', 'Error baca');
            fileChunks.push({ file, chunks: [], fileIndex: i });
        }
    }

    addLog(`\n📊 Total: ${totalChunks} bagian dari ${totalFiles} file\n`, 'info');

    // Phase 2: AI extract & save to Supabase
    let processedChunks = 0;
    let totalInserted = 0, totalUpdated = 0, totalErrors = 0;

    for (const { file, chunks, fileIndex } of fileChunks) {
        if (chunks.length === 0) continue;
        let fileRecords = 0;
        let fileMetaWali = null, fileMetaKelas = null, fileMetaSem = null, fileMetaHuruf = null, fileMetaTA = null;

        for (let c = 0; c < chunks.length; c++) {
            const chunk = chunks[c];
            const chunkLabel = chunks.length > 1
                ? `Bagian ${c + 1}/${chunks.length} (hal ${chunk.startPage}-${chunk.endPage})`
                : `hal ${chunk.startPage}-${chunk.endPage}`;

            const progress = Math.round((processedChunks / totalChunks) * 100);
            updateProgress(progress, `${file.name} — ${chunkLabel}`);
            updateFileStatus(fileIndex, 'processing', chunkLabel);

            if (!chunk.text.trim()) {
                addLog(`⚠️ ${file.name} ${chunkLabel}: Tidak ada teks`, 'error');
                processedChunks++;
                continue;
            }

            try {
                addLog(`🤖 ${file.name} — ${chunkLabel}: Mengirim ke AI...`, 'info');
                const records = await extractDataWithAI(chunk.text, file.name, chunkLabel);

                if (records && records.length > 0) {
                    addLog(`💾 Menyimpan ${records.length} record ke database...`, 'info');
                    const result = await upsertToSupabase(records);
                    totalInserted += result.inserted;
                    totalUpdated += result.updated;
                    totalErrors += result.errors;
                    fileRecords += records.length;
                    addLog(`✅ ${file.name} ${chunkLabel}: ${result.inserted} baru, ${result.updated} update`, 'success');

                    // Collect metadata from first valid record
                    if (!fileMetaWali) {
                        for (const rec of records) {
                            if (rec.wali_kelas) { fileMetaWali = rec.wali_kelas; }
                            if (rec.kelas) { fileMetaKelas = rec.kelas; }
                            if (rec.semester) { fileMetaSem = rec.semester; }
                            if (rec.kelas_huruf) { fileMetaHuruf = rec.kelas_huruf; }
                            if (rec.tahun_ajaran) { fileMetaTA = rec.tahun_ajaran; }
                            if (fileMetaWali && fileMetaKelas && fileMetaSem) break;
                        }
                    }
                } else {
                    addLog(`⚠️ ${file.name} ${chunkLabel}: Tidak ada data`, 'error');
                }
            } catch (err) {
                addLog(`❌ ${file.name} ${chunkLabel}: ${err.message}`, 'error');
            }

            processedChunks++;
            if (processedChunks < totalChunks) await sleep(10000);
        }

        updateFileStatus(fileIndex, fileRecords > 0 ? 'done' : 'error',
            fileRecords > 0 ? `${fileRecords} record` : 'No data');

        // Upload PDF to storage after processing
        if (fileRecords > 0) {
            try {
                addLog(`📁 Mengupload ${file.name} ke arsip...`, 'info');
                await uploadPdfToStorage(file, {
                    wali_kelas: fileMetaWali,
                    kelas: fileMetaKelas,
                    semester: fileMetaSem,
                    kelas_huruf: fileMetaHuruf,
                    tahun_ajaran: fileMetaTA,
                    jumlah: fileRecords
                });
                addLog(`✅ ${file.name} tersimpan di arsip`, 'success');
            } catch (storageErr) {
                addLog(`⚠️ Gagal menyimpan ${file.name} ke arsip: ${storageErr.message}`, 'error');
            }
        }
    }

    updateProgress(100, 'Selesai!');
    addLog(`\n🎉 Selesai! ${totalInserted} data baru, ${totalUpdated} diperbarui, ${totalErrors} error`, 'success');

    // Show result summary
    uploadResultSection.style.display = 'block';
    uploadStats.innerHTML = `
        <div class="stat-card"><div class="stat-value">${totalInserted}</div><div class="stat-label">Data Baru</div></div>
        <div class="stat-card"><div class="stat-value">${totalUpdated}</div><div class="stat-label">Diperbarui</div></div>
        <div class="stat-card"><div class="stat-value">${totalErrors}</div><div class="stat-label">Error</div></div>
        <div class="stat-card"><div class="stat-value">${totalFiles}</div><div class="stat-label">File</div></div>
    `;

    checkDB(); // refresh count
    showSuccessModal(totalInserted, totalUpdated, totalErrors, totalFiles);
}

// ===== Show Success Modal =====
async function showSuccessModal(inserted, updated, errors, files) {
    // Stats
    modalSubtitle.textContent = `${inserted + updated} data berhasil diproses dari ${files} file`;
    modalStats.innerHTML = `
        <div class="stat-card"><div class="stat-value">${inserted}</div><div class="stat-label">Data Baru</div></div>
        <div class="stat-card"><div class="stat-value">${updated}</div><div class="stat-label">Diperbarui</div></div>
        <div class="stat-card"><div class="stat-value">${errors}</div><div class="stat-label">Error</div></div>
        <div class="stat-card"><div class="stat-value">${files}</div><div class="stat-label">File</div></div>
    `;

    // Load student data with grades into modal
    modalCardsGrid.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:20px;">Memuat data...</div>';
    successModal.classList.add('active');

    try {
        const { data: grades, error } = await db
            .from('grades')
            .select('kelas, kelas_huruf, semester, wali_kelas, tahun_ajaran, pai, pp, bindo, bing, mtk, ipa, ips, pjok, seni, inf, students(nama, nis)')
            .order('kelas', { ascending: true });
        if (error) throw error;

        if (!grades || grades.length === 0) {
            modalCardsGrid.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:20px;">Tidak ada data.</div>';
            return;
        }

        // Group by kelas-semester-huruf
        const groups = {};
        grades.forEach(g => {
            const huruf = g.kelas_huruf || '-';
            const key = `${g.kelas}-${g.semester}-${huruf}`;
            if (!groups[key]) {
                groups[key] = { kelas: g.kelas, semester: g.semester, huruf: huruf, wali: new Set(), ta: new Set(), rows: [] };
            }
            if (g.wali_kelas) groups[key].wali.add(g.wali_kelas);
            if (g.tahun_ajaran) groups[key].ta.add(g.tahun_ajaran);
            groups[key].rows.push(g);
        });

        const sortedKeys = Object.keys(groups).sort();
        const subjectHeaders = SUBJECT_ORDER.map(s => `<th>${s}</th>`).join('');

        modalCardsGrid.innerHTML = sortedKeys.map(key => {
            const g = groups[key];
            const label = `Kelas ${g.kelas}${g.huruf !== '-' ? g.huruf : ''} — Sem ${g.semester}`;
            const wali = Array.from(g.wali).join(', ') || '-';
            const ta = Array.from(g.ta).join(', ') || '-';
            let angkatan = '-';
            const taArr = Array.from(g.ta);
            if (taArr.length > 0) {
                const sy = parseInt(taArr[0].split('/')[0]);
                if (!isNaN(sy)) { const ay = sy - (g.kelas - 7); angkatan = `${ay}/${ay + 1}`; }
            }

            // Sort students alphabetically
            g.rows.sort((a, b) => {
                const na = a.students ? a.students.nama : '';
                const nb = b.students ? b.students.nama : '';
                return na.localeCompare(nb);
            });

            const tableRows = g.rows.map((row, i) => {
                const name = row.students ? row.students.nama : '-';
                const scores = SUBJECT_COLUMNS.map(col => {
                    const val = row[col];
                    if (!val && val !== 0) return '<td style="color:var(--text-muted);text-align:center;">-</td>';
                    const num = parseFloat(val);
                    const color = num >= 80 ? 'var(--success)' : num >= 70 ? 'var(--warning)' : 'var(--error)';
                    return `<td style="color:${color};font-weight:600;text-align:center;">${num}</td>`;
                }).join('');
                let total = 0, count = 0;
                SUBJECT_COLUMNS.forEach(col => { const v = parseFloat(row[col]); if (!isNaN(v) && v > 0) { total += v; count++; } });
                const avg = count > 0 ? (total / count).toFixed(1) : '-';
                return `<tr>
                    <td>${i + 1}</td>
                    <td style="white-space:nowrap;font-weight:500;color:var(--text-primary);">${escapeHtml(name)}</td>
                    ${scores}
                    <td style="font-weight:700;color:var(--accent-2);text-align:center;">${avg}</td>
                </tr>`;
            }).join('');

            return `<div class="info-box" style="margin-bottom:12px;padding:12px;">
                <h4 style="margin-bottom:4px;font-size:0.9rem;color:var(--accent-2);">${label} <span style="font-weight:400;color:var(--text-muted);">(${g.rows.length} siswa)</span></h4>
                <div style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-bottom:10px;font-size:0.75rem;color:var(--text-secondary);">
                    <span>👨‍🏫 ${escapeHtml(wali)}</span>
                    <span>📅 ${escapeHtml(ta)}</span>
                    <span>🎓 Angkatan ${escapeHtml(angkatan)}</span>
                </div>
                <div class="table-wrapper" style="max-height:300px;overflow:auto;width:100%;">
                    <table class="data-table" style="width:100%;min-width:700px;">
                        <thead><tr>
                            <th>No</th>
                            <th style="text-align:left;">Nama</th>
                            ${subjectHeaders}
                            <th>Rata²</th>
                        </tr></thead>
                        <tbody>${tableRows}</tbody>
                    </table>
                </div>
            </div>`;
        }).join('');

    } catch (err) {
        modalCardsGrid.innerHTML = `<div style="color:var(--error);">Error: ${err.message}</div>`;
    }
}

// ===== Data Tab: Load Data Cards =====
async function loadDataCards() {
    dataCardsGrid.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:40px;">Memuat data...</div>';

    try {
        const { data: grades, error } = await db
            .from('grades')
            .select('kelas, kelas_huruf, semester, wali_kelas, tahun_ajaran');
        if (error) throw error;

        if (!grades || grades.length === 0) {
            dataCardsGrid.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:40px;">Belum ada data. Upload PDF rapot terlebih dahulu.</div>';
            return;
        }

        // Group by kelas-semester-huruf
        const groups = {};
        grades.forEach(g => {
            const huruf = g.kelas_huruf || '-';
            const key = `${g.kelas}-${g.semester}-${huruf}`;
            if (!groups[key]) {
                groups[key] = {
                    kelas: g.kelas,
                    semester: g.semester,
                    huruf: huruf,
                    count: 0,
                    wali: new Set(),
                    tahun_ajaran: new Set()
                };
            }
            groups[key].count++;
            if (g.wali_kelas) groups[key].wali.add(g.wali_kelas);
            if (g.tahun_ajaran) groups[key].tahun_ajaran.add(g.tahun_ajaran);
        });

        // Sort cards: by kelas, semester, huruf
        const sortedKeys = Object.keys(groups).sort((a, b) => {
            const ga = groups[a], gb = groups[b];
            if (ga.kelas !== gb.kelas) return ga.kelas - gb.kelas;
            if (ga.semester !== gb.semester) return ga.semester - gb.semester;
            return ga.huruf.localeCompare(gb.huruf);
        });

        dataCardsGrid.innerHTML = sortedKeys.map(key => {
            const g = groups[key];
            const waliList = Array.from(g.wali).join(', ') || '-';
            const taList = Array.from(g.tahun_ajaran).join(', ') || '-';

            // Calculate angkatan from tahun_ajaran and kelas
            let angkatan = '-';
            const taArr = Array.from(g.tahun_ajaran);
            if (taArr.length > 0) {
                const startYear = parseInt(taArr[0].split('/')[0]);
                if (!isNaN(startYear)) {
                    const angkatanYear = startYear - (g.kelas - 7);
                    angkatan = `${angkatanYear}/${angkatanYear + 1}`;
                }
            }

            const iconUser = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
            const iconCalendar = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
            const iconUsers = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
            const iconGrad = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1 4 3 6 3s6-2 6-3v-5"/></svg>';

            return `
                <div class="data-card" onclick="showStudentDetail(${g.kelas}, ${g.semester}, '${g.huruf}')" style="cursor:pointer;">
                    <div class="dc-header">
                        <div class="dc-title">Kelas ${g.kelas}${g.huruf !== '-' ? g.huruf : ''} — Semester ${g.semester}</div>
                        <span class="dc-badge">${g.count} siswa</span>
                    </div>
                    <div class="dc-details">
                        <div class="dc-row">
                            ${iconGrad}
                            <span class="dc-label">Angkatan</span>
                            <span class="dc-value">${escapeHtml(angkatan)}</span>
                        </div>
                        <div class="dc-row">
                            ${iconUser}
                            <span class="dc-label">Wali Kelas</span>
                            <span class="dc-value">${escapeHtml(waliList)}</span>
                        </div>
                        <div class="dc-row">
                            ${iconCalendar}
                            <span class="dc-label">Thn Ajaran</span>
                            <span class="dc-value">${escapeHtml(taList)}</span>
                        </div>
                        <div class="dc-row">
                            ${iconUsers}
                            <span class="dc-label">Jumlah</span>
                            <span class="dc-value">${g.count} data nilai</span>
                        </div>
                    </div>
                </div>`;
        }).join('');

    } catch (err) {
        dataCardsGrid.innerHTML = `<div style="color:var(--error);padding:20px;">Error: ${err.message}</div>`;
    }
}

// ===== Student Detail Popup =====
async function showStudentDetail(kelas, semester, huruf) {
    const modal = document.getElementById('studentDetailModal');
    const title = document.getElementById('studentDetailTitle');
    const subtitle = document.getElementById('studentDetailSubtitle');
    const content = document.getElementById('studentDetailContent');

    title.textContent = `Kelas ${kelas}${huruf !== '-' ? huruf : ''} — Semester ${semester}`;
    subtitle.textContent = 'Memuat data siswa...';
    content.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:20px;">Memuat...</div>';
    modal.classList.add('active');

    try {
        // Build query
        let query = db.from('grades')
            .select('student_id, pai, pp, bindo, bing, mtk, ipa, ips, pjok, seni, inf, wali_kelas, students(nama, nis)')
            .eq('kelas', kelas)
            .eq('semester', semester);
        if (huruf !== '-') query = query.eq('kelas_huruf', huruf);

        const { data, error } = await query;
        if (error) throw error;

        if (!data || data.length === 0) {
            subtitle.textContent = 'Tidak ada data siswa';
            content.innerHTML = '<div class="info-box" style="text-align:center;color:var(--text-muted);">Data tidak ditemukan.</div>';
            return;
        }

        subtitle.textContent = `${data.length} siswa — Wali Kelas: ${data[0].wali_kelas || '-'}`;

        // Sort by name
        data.sort((a, b) => {
            const nameA = a.students ? a.students.nama : '';
            const nameB = b.students ? b.students.nama : '';
            return nameA.localeCompare(nameB);
        });

        // Build table
        const subjectHeaders = SUBJECT_ORDER.map(s => `<th>${s}</th>`).join('');
        const rows = data.map((row, i) => {
            const name = row.students ? row.students.nama : '-';
            const nis = row.students ? row.students.nis : '-';
            const scores = SUBJECT_COLUMNS.map(col => {
                const val = row[col];
                if (!val && val !== 0) return '<td style="color:var(--text-muted);">-</td>';
                const num = parseFloat(val);
                const color = num >= 80 ? 'var(--success)' : num >= 70 ? 'var(--warning)' : 'var(--error)';
                return `<td style="color:${color};font-weight:600;">${num}</td>`;
            }).join('');

            // Calculate average
            let total = 0, count = 0;
            SUBJECT_COLUMNS.forEach(col => {
                const v = parseFloat(row[col]);
                if (!isNaN(v) && v > 0) { total += v; count++; }
            });
            const avg = count > 0 ? (total / count).toFixed(1) : '-';

            return `<tr>
                <td>${i + 1}</td>
                <td style="white-space:nowrap;font-weight:500;color:var(--text-primary);">${escapeHtml(name)}</td>
                <td>${escapeHtml(nis || '-')}</td>
                ${scores}
                <td style="font-weight:700;color:var(--accent-2);">${avg}</td>
            </tr>`;
        }).join('');

        content.innerHTML = `
            <div class="table-wrapper" style="max-height:400px;overflow:auto;width:100%;">
                <table class="data-table" style="width:100%;min-width:700px;">
                    <thead><tr>
                        <th>No</th>
                        <th style="text-align:left;">Nama</th>
                        <th>NIS</th>
                        ${subjectHeaders}
                        <th>Rata²</th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;

    } catch (err) {
        subtitle.textContent = 'Gagal memuat data';
        content.innerHTML = `<div class="info-box" style="color:var(--error);">Error: ${err.message}</div>`;
    }
}

// ===== Completeness Table per Angkatan =====
async function loadCompletenessTable() {
    completenessHead.innerHTML = '';
    completenessBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:20px;">Memuat...</td></tr>';

    try {
        // Fetch all students with their grades (including subject scores)
        const { data: students, error: sErr } = await db
            .from('students')
            .select('id, nis, nama');
        if (sErr) throw sErr;

        const { data: grades, error: gErr } = await db
            .from('grades')
            .select('student_id, kelas, semester, tahun_ajaran, pai, pp, bindo, bing, mtk, ipa, ips, pjok, seni, inf');
        if (gErr) throw gErr;

        if (!students || students.length === 0 || !grades || grades.length === 0) {
            completenessBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:20px;">Belum ada data.</td></tr>';
            return;
        }

        // Build student name map
        const studentNameMap = {};
        students.forEach(s => { studentNameMap[s.id] = s.nama; });

        // Group grades by student_id
        const studentGrades = {};
        grades.forEach(g => {
            if (!studentGrades[g.student_id]) studentGrades[g.student_id] = [];
            studentGrades[g.student_id].push(g);
        });

        // Determine angkatan for each student
        const angkatanMap = {}; // angkatan_label -> { students: Set, semesters: {...}, studentAvgs: { id: avg } }

        students.forEach(student => {
            const sg = studentGrades[student.id];
            if (!sg || sg.length === 0) return;

            // Find the best tahun_ajaran to calculate angkatan
            let angkatanLabel = null;
            for (const g of sg) {
                if (g.tahun_ajaran) {
                    const startYear = parseInt(g.tahun_ajaran.split('/')[0]);
                    if (!isNaN(startYear)) {
                        const angkatanYear = startYear - (g.kelas - 7);
                        angkatanLabel = `${angkatanYear}/${angkatanYear + 1}`;
                        break;
                    }
                }
            }

            if (!angkatanLabel) {
                angkatanLabel = 'Tidak Diketahui';
            }

            if (!angkatanMap[angkatanLabel]) {
                angkatanMap[angkatanLabel] = { students: new Set(), semesters: {}, studentAvgs: {} };
            }
            angkatanMap[angkatanLabel].students.add(student.id);

            // Calculate average grade for this student across all semesters
            let totalScore = 0, totalCount = 0;
            sg.forEach(g => {
                const semKey = `${g.kelas}-${g.semester}`;
                if (!angkatanMap[angkatanLabel].semesters[semKey]) {
                    angkatanMap[angkatanLabel].semesters[semKey] = new Set();
                }
                angkatanMap[angkatanLabel].semesters[semKey].add(student.id);

                SUBJECT_COLUMNS.forEach(col => {
                    const val = parseFloat(g[col]);
                    if (!isNaN(val) && val > 0) { totalScore += val; totalCount++; }
                });
            });

            if (totalCount > 0) {
                angkatanMap[angkatanLabel].studentAvgs[student.id] = totalScore / totalCount;
            }
        });

        // Build table header
        completenessHead.innerHTML = `<tr>
            <th style="text-align:left;">Angkatan</th>
            <th>Siswa</th>
            <th>7-Sem 1</th>
            <th>7-Sem 2</th>
            <th>8-Sem 1</th>
            <th>8-Sem 2</th>
            <th>9-Sem 1</th>
        </tr>`;

        // Sort angkatan
        const sortedAngkatan = Object.keys(angkatanMap).sort();

        completenessBody.innerHTML = sortedAngkatan.map(angkatan => {
            const data = angkatanMap[angkatan];
            const totalStudents = data.students.size;

            // Find top student (highest average)
            let topName = '';
            let topAvg = -1;
            for (const [sid, avg] of Object.entries(data.studentAvgs)) {
                if (avg > topAvg) { topAvg = avg; topName = studentNameMap[sid] || ''; }
            }

            const topLabel = topName ? `<span class="angkatan-ta">🏆 ${escapeHtml(topName)} (${topAvg.toFixed(1)})</span>` : '';

            const semesterCells = SEMESTER_ORDER.map(semKey => {
                const studentSet = data.semesters[semKey];
                const count = studentSet ? studentSet.size : 0;

                if (count === 0) {
                    return `<td class="cell-missing">❌ 0</td>`;
                } else if (count === totalStudents) {
                    return `<td class="cell-ok">✅ ${count}</td>`;
                } else {
                    return `<td class="cell-ok">⚠️ ${count}/${totalStudents}</td>`;
                }
            }).join('');

            return `<tr>
                <td class="angkatan-label">
                    Angkatan ${angkatan}
                    ${topLabel}
                </td>
                <td>${totalStudents}</td>
                ${semesterCells}
            </tr>`;
        }).join('');

    } catch (err) {
        completenessBody.innerHTML = `<tr><td colspan="7" style="color:var(--error);padding:20px;">Error: ${err.message}</td></tr>`;
    }
}

// ===== Export Tab: Load Stats =====
async function loadExportStats() {
    const kelasFilter = document.getElementById('exportKelasFilter');
    try {
        const { count: studentCount } = await db.from('students').select('*', { count: 'exact', head: true });
        const { data: grades } = await db.from('grades').select('kelas, semester, kelas_huruf');

        const semesterCounts = {};
        const kelasOptions = new Set();
        (grades || []).forEach(g => {
            const key = `${g.kelas}-${g.semester}`;
            semesterCounts[key] = (semesterCounts[key] || 0) + 1;
            const huruf = g.kelas_huruf || '';
            kelasOptions.add(`${g.kelas}-${g.semester}${huruf ? '-' + huruf : ''}`);
        });

        // Populate filter dropdown
        const sorted = [...kelasOptions].sort((a, b) => {
            const [ka, sa] = a.split('-');
            const [kb, sb] = b.split('-');
            if (ka !== kb) return parseInt(kb) - parseInt(ka);
            return parseInt(sb) - parseInt(sa);
        });

        // Keep "all" option, add available classes
        kelasFilter.innerHTML = '<option value="all">Semua Kelas (Rekap Lengkap)</option>';
        sorted.forEach(opt => {
            const parts = opt.split('-');
            const kelas = parts[0], sem = parts[1], huruf = parts[2] || '';
            const label = `Kelas ${kelas}${huruf} — Semester ${sem}`;
            const count = semesterCounts[`${kelas}-${sem}`] || 0;
            kelasFilter.innerHTML += `<option value="${opt}">${label} (${count} siswa)</option>`;
        });

        // Auto-select highest available kelas
        if (sorted.length > 0) {
            kelasFilter.value = sorted[0];
        }

        exportStats.innerHTML = `
            <div class="stat-card"><div class="stat-value">${studentCount || 0}</div><div class="stat-label">Total Siswa</div></div>
            ${SEMESTER_ORDER.map(key => `
                <div class="stat-card">
                    <div class="stat-value">${semesterCounts[key] || 0}</div>
                    <div class="stat-label">Kelas ${key.replace('-', ' Sem ')}</div>
                </div>
            `).join('')}
        `;
    } catch (err) {
        console.error('Export stats error:', err);
    }
}

// ===== Export Full Excel =====
async function downloadFullExcel() {
    exportBtn.disabled = true;
    exportBtn.textContent = 'Memuat data...';

    const filterVal = document.getElementById('exportKelasFilter').value;

    try {
        // Fetch all students with grades
        const { data: students, error: sErr } = await db
            .from('students')
            .select('id, nis, nisn, nama');
        if (sErr) throw sErr;

        const { data: grades, error: gErr } = await db
            .from('grades')
            .select('*');
        if (gErr) throw gErr;

        // Group grades by student_id
        const gradeMap = {};
        grades.forEach(g => {
            if (!gradeMap[g.student_id]) gradeMap[g.student_id] = {};
            gradeMap[g.student_id][`${g.kelas}-${g.semester}`] = g;
        });

        // Determine which semesters to export
        let semestersToExport;
        let filteredStudents;

        if (filterVal === 'all') {
            // Export all semesters
            semestersToExport = SEMESTER_ORDER;
            filteredStudents = students;
        } else {
            // Parse filter: e.g. "8-1" or "8-1-E"
            const parts = filterVal.split('-');
            const filterKelas = parseInt(parts[0]);
            const filterSem = parseInt(parts[1]);
            const filterHuruf = parts[2] || null;

            // Only include semesters up to and including the selected kelas-semester
            semestersToExport = SEMESTER_ORDER.filter(sem => {
                const [k, s] = sem.split('-').map(Number);
                return k < filterKelas || (k === filterKelas && s <= filterSem);
            });

            // Only include students who have data in the selected kelas-semester
            filteredStudents = students.filter(st => {
                const sg = gradeMap[st.id];
                if (!sg) return false;
                // Check if student has a grade for the selected kelas-semester
                const matchKey = `${filterKelas}-${filterSem}`;
                const g = sg[matchKey];
                if (!g) return false;
                if (filterHuruf && g.kelas_huruf !== filterHuruf) return false;
                return true;
            });
        }

        // Sort students by nama
        filteredStudents.sort((a, b) => a.nama.localeCompare(b.nama));

        if (filteredStudents.length === 0) {
            alert('Tidak ada data siswa untuk filter yang dipilih.');
            return;
        }

        // ===== Build 2-row header =====
        const subjCount = SUBJECT_ORDER.length;
        const fixedCols = 4; // No, Nama, NIS, NISN

        // Row 1 (parent headers)
        const row1 = ['No', 'Nama', 'NIS', 'NISN'];
        semestersToExport.forEach(sem => {
            const [kls, s] = sem.split('-');
            row1.push(`Kelas ${kls} Semester ${s}`);
            for (let i = 1; i < subjCount; i++) row1.push('');
        });

        // Row 2 (subject headers)
        const row2 = ['', '', '', ''];
        semestersToExport.forEach(() => {
            SUBJECT_ORDER.forEach(subj => row2.push(subj));
        });

        // Build data rows
        const dataRows = filteredStudents.map((st, idx) => {
            const row = [idx + 1, st.nama, st.nis || '', st.nisn || ''];
            const sg = gradeMap[st.id] || {};

            semestersToExport.forEach(sem => {
                const g = sg[sem];
                SUBJECT_COLUMNS.forEach(col => {
                    row.push(g ? (g[col] ?? '') : '');
                });
            });

            return row;
        });

        // Create worksheet
        const ws = XLSX.utils.aoa_to_sheet([row1, row2, ...dataRows]);

        // ===== Apply merge ranges for semester parent headers =====
        ws['!merges'] = [];

        // Merge fixed header cells vertically (row 1 & 2)
        for (let c = 0; c < fixedCols; c++) {
            ws['!merges'].push({ s: { r: 0, c: c }, e: { r: 1, c: c } });
        }

        // Merge semester parent headers horizontally
        let colOffset = fixedCols;
        semestersToExport.forEach(() => {
            ws['!merges'].push({
                s: { r: 0, c: colOffset },
                e: { r: 0, c: colOffset + subjCount - 1 }
            });
            colOffset += subjCount;
        });

        // Set column widths
        const totalCols = fixedCols + semestersToExport.length * subjCount;
        ws['!cols'] = [];
        for (let i = 0; i < totalCols; i++) {
            if (i === 0) ws['!cols'].push({ wch: 5 });       // No
            else if (i === 1) ws['!cols'].push({ wch: 25 });  // Nama
            else if (i <= 3) ws['!cols'].push({ wch: 15 });   // NIS, NISN
            else ws['!cols'].push({ wch: 7 });                // Subjects
        }

        // Generate filename
        let fileName;
        if (filterVal === 'all') {
            fileName = `Rekap_Nilai_Lengkap_${new Date().toISOString().slice(0, 10)}.xlsx`;
        } else {
            const parts = filterVal.split('-');
            fileName = `Rekap_Nilai_Kelas${parts[0]}${parts[2] || ''}_Sem${parts[1]}_${new Date().toISOString().slice(0, 10)}.xlsx`;
        }

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai');
        XLSX.writeFile(wb, fileName);

    } catch (err) {
        console.error('Export error:', err);
        alert('Error export: ' + err.message);
    } finally {
        exportBtn.disabled = false;
        exportBtn.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Download Excel Rekap`;
    }
}

// ===== Utility Functions =====
function updateFileStatus(index, statusClass, text) {
    const el = document.getElementById(`status-${index}`);
    if (el) { el.className = `file-status ${statusClass}`; el.textContent = text; }
}

function updateProgress(percent, text) {
    progressFill.style.width = `${percent}%`;
    progressPercent.textContent = `${percent}%`;
    if (text) progressText.textContent = text;
}

function addLog(message, type = '') {
    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.innerHTML = `<span class="log-time">[${now}]</span> <span>${escapeHtml(message)}</span>`;
    processingLog.appendChild(entry);
    processingLog.scrollTop = processingLog.scrollHeight;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ===== PDF Archive: Upload to Supabase Storage =====
async function uploadPdfToStorage(file, meta) {
    // Build descriptive filename: walas_Semester_kelas_tahunAjar_jumlahData.pdf
    const waliName = (meta.wali_kelas || 'Unknown').replace(/[^a-zA-Z0-9 .,'-]/g, '').trim().replace(/\s+/g, '_');
    const semLabel = meta.semester ? `Semester${meta.semester}` : 'Sem-';
    const kelasLabel = meta.kelas ? `Kelas${meta.kelas}${meta.kelas_huruf || ''}` : 'Kelas-';
    const taLabel = meta.tahun_ajaran ? meta.tahun_ajaran.replace('/', '-') : 'TA-';
    const jumlahLabel = `${meta.jumlah || 0}data`;
    const timestamp = Date.now();

    const displayName = `${waliName}_${semLabel}_${kelasLabel}_${taLabel}_${jumlahLabel}.pdf`;
    const storagePath = `${timestamp}_${displayName}`;

    // Upload file to Supabase Storage bucket 'rapot-pdfs'
    const { error: uploadErr } = await db.storage
        .from('rapot-pdfs')
        .upload(storagePath, file, { contentType: 'application/pdf', upsert: false });
    if (uploadErr) throw uploadErr;

    // Save metadata to pdf_files table
    const { error: metaErr } = await db
        .from('pdf_files')
        .insert({
            file_name: displayName,
            storage_path: storagePath,
            file_size: file.size,
            wali_kelas: meta.wali_kelas,
            kelas: meta.kelas,
            semester: meta.semester,
            kelas_huruf: meta.kelas_huruf
        });
    if (metaErr) throw metaErr;
}

// ===== PDF Archive: Load & Render List =====
async function loadPdfArchive() {
    if (!pdfArchiveList) return;
    pdfArchiveList.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:30px;">Memuat arsip PDF...</div>';

    try {
        // Load all pdf_files
        const { data: files, error } = await db
            .from('pdf_files')
            .select('*')
            .order('uploaded_at', { ascending: false });
        if (error) throw error;

        if (!files || files.length === 0) {
            pdfArchiveList.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:30px;">Belum ada file PDF tersimpan. Upload dan proses rapot terlebih dahulu.</div>';
            // Clear filter
            pdfWaliFilter.innerHTML = '<option value="all">Semua Wali Kelas</option>';
            return;
        }

        // Populate wali kelas filter
        const waliSet = new Set();
        files.forEach(f => { if (f.wali_kelas) waliSet.add(f.wali_kelas); });
        const currentFilter = pdfWaliFilter.value;
        pdfWaliFilter.innerHTML = '<option value="all">Semua Wali Kelas</option>';
        [...waliSet].sort().forEach(w => {
            pdfWaliFilter.innerHTML += `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`;
        });
        // Restore selection
        if (currentFilter !== 'all' && waliSet.has(currentFilter)) {
            pdfWaliFilter.value = currentFilter;
        }

        // Apply filter
        const filterVal = pdfWaliFilter.value;
        const filtered = filterVal === 'all' ? files : files.filter(f => f.wali_kelas === filterVal);

        if (filtered.length === 0) {
            pdfArchiveList.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:30px;">Tidak ada file untuk wali kelas ini.</div>';
            return;
        }

        // Render as table
        const rows = filtered.map((f, i) => {
            const dateStr = new Date(f.uploaded_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            const sizeKB = f.file_size ? (f.file_size / 1024).toFixed(1) + ' KB' : '-';
            const kelasLabel = f.kelas ? `${f.kelas}${f.kelas_huruf || ''}` : '-';
            const semLabel = f.semester || '-';
            const wali = f.wali_kelas || '-';

            return `<tr>
                <td>${i + 1}</td>
                <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(f.file_name)}">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" style="flex-shrink:0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(f.file_name)}</span>
                    </div>
                </td>
                <td>${kelasLabel}</td>
                <td>${semLabel}</td>
                <td style="white-space:nowrap;">${escapeHtml(wali)}</td>
                <td>${sizeKB}</td>
                <td style="white-space:nowrap;">${dateStr}</td>
                <td>
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-outline btn-sm pdf-action-btn" onclick="viewPdf('${escapeHtml(f.storage_path)}')" title="View">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        </button>
                        <button class="btn btn-outline btn-sm pdf-action-btn" onclick="downloadPdf('${escapeHtml(f.storage_path)}', '${escapeHtml(f.file_name)}')" title="Download">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        </button>
                        <button class="btn btn-ghost btn-sm pdf-action-btn" onclick="deletePdfFile('${f.id}', '${escapeHtml(f.storage_path)}')" title="Hapus">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');

        pdfArchiveList.innerHTML = `
            <div class="table-wrapper">
                <table class="data-table pdf-archive-table">
                    <thead><tr>
                        <th>No</th>
                        <th style="text-align:left;">Nama File</th>
                        <th>Kelas</th>
                        <th>Sem</th>
                        <th>Wali Kelas</th>
                        <th>Ukuran</th>
                        <th>Tanggal Upload</th>
                        <th>Aksi</th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            <div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted);text-align:right;">${filtered.length} file ditemukan</div>`;

    } catch (err) {
        pdfArchiveList.innerHTML = `<div style="color:var(--error);padding:20px;">Error: ${err.message}</div>`;
    }
}

// ===== PDF Archive: View in new tab =====
window.viewPdf = function (storagePath) {
    const { data } = db.storage.from('rapot-pdfs').getPublicUrl(storagePath);
    if (data && data.publicUrl) {
        window.open(data.publicUrl, '_blank');
    } else {
        alert('Gagal mendapatkan URL file.');
    }
};

// ===== PDF Archive: Download =====
window.downloadPdf = async function (storagePath, fileName) {
    try {
        const { data } = db.storage.from('rapot-pdfs').getPublicUrl(storagePath);
        if (!data || !data.publicUrl) throw new Error('URL tidak ditemukan');

        const response = await fetch(data.publicUrl);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (err) {
        alert('Gagal download: ' + err.message);
    }
};

// ===== PDF Archive: Delete =====
window.deletePdfFile = async function (id, storagePath) {
    if (!confirm('Hapus file PDF ini dari arsip?')) return;

    try {
        // Delete from storage
        const { error: storageErr } = await db.storage
            .from('rapot-pdfs')
            .remove([storagePath]);
        if (storageErr) console.warn('Storage delete warning:', storageErr.message);

        // Delete metadata
        const { error: dbErr } = await db
            .from('pdf_files')
            .delete()
            .eq('id', id);
        if (dbErr) throw dbErr;

        // Reload
        loadPdfArchive();
    } catch (err) {
        alert('Gagal menghapus: ' + err.message);
    }
};
