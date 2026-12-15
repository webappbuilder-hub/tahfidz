/**
 * ============================================================================
 * RUMAH TAHFIDZ - GOOGLE APPS SCRIPT BACKEND CONTROLLER (code.gs)
 * ============================================================================
 * Standar Rekayasa:
 * - Index-Based Column Mapping (COL_*) anti-perubahan teks header.
 * - Penomoran ID sekuensial (PREFIX-YYYYMM-XXX) dilindungi LockService.
 * - Backend Search, Filter, & Pagination (limit default 20).
 * - Sanitasi input & normalisasi WhatsApp (08... -> 628...).
 * - Seluruh data kembalian berupa JSON-safe primitive (bebas objek Date mentah).
 * ============================================================================
 */

var APP_TIMEZONE = 'Asia/Jakarta';
var MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
var TOTAL_QURAN_AYAHS = 6236;

var SHEET_NAMES = {
  USERS: 'Users',
  SETORAN: 'SetoranHafalan',
  MUTABAAH: 'MutabaahYaumiyah',
  MATERI: 'MateriBelajar',
  KONFIG: 'Konfigurasi'
};

var COL_USERS = {
  USER_ID: 0,
  NAMA_LENGKAP: 1,
  NO_WA: 2,
  PIN: 3,
  ROLE: 4,
  STATUS: 5,
  KATEGORI: 6,
  KELOMPOK: 7,
  PEMBIMBING_ID: 8,
  TANGGAL_DAFTAR: 9
};

var COL_SETORAN = {
  SETORAN_ID: 0,
  TANGGAL: 1,
  SANTRI_ID: 2,
  NAMA_SANTRI: 3,
  PEMBIMBING_ID: 4,
  JENIS_SETORAN: 5,
  METODE: 6,
  JUZ: 7,
  SURAH: 8,
  AYAT_AWAL: 9,
  AYAT_AKHIR: 10,
  AUDIO_URL: 11,
  CATATAN_SANTRI: 12,
  STATUS_VERIFIKASI: 13,
  NILAI: 14,
  CATATAN_USTADZ: 15,
  WAKTU_VERIFIKASI: 16
};

var COL_MUTABAAH = {
  MUTABAAH_ID: 0,
  TANGGAL: 1,
  SANTRI_ID: 2,
  NAMA_SANTRI: 3,
  SHALAT_5_WAKTU: 4,
  SHALAT_DHUHA: 5,
  QIYAMUL_LAIL: 6,
  TILAWAH_HALAMAN: 7,
  DZIKIR_PAGI_PETANG: 8,
  PUASA_SUNNAH: 9,
  CATATAN: 10
};

var COL_MATERI = {
  MATERI_ID: 0,
  TANGGAL: 1,
  JUDUL: 2,
  KATEGORI: 3,
  DESKRIPSI: 4,
  LINK_YOUTUBE: 5,
  FILE_DRIVE_URL: 6,
  PEMBUAT_NAMA: 7
};

var COL_KONFIG = {
  KEY: 0,
  VALUE: 1
};

// Katalog lengkap 114 Surah Al-Qur'an: [nomor, nama, jumlahAyat, juzUtama]
var SURAH_CATALOG = [
  [1, 'Al-Fatihah', 7, 1],
  [2, 'Al-Baqarah', 286, 1],
  [3, "Ali 'Imran", 200, 3],
  [4, "An-Nisa'", 176, 4],
  [5, "Al-Ma'idah", 120, 6],
  [6, "Al-An'am", 165, 7],
  [7, "Al-A'raf", 206, 8],
  [8, 'Al-Anfal', 75, 9],
  [9, 'At-Taubah', 129, 10],
  [10, 'Yunus', 109, 11],
  [11, 'Hud', 123, 11],
  [12, 'Yusuf', 111, 12],
  [13, "Ar-Ra'd", 43, 13],
  [14, 'Ibrahim', 52, 13],
  [15, 'Al-Hijr', 99, 14],
  [16, 'An-Nahl', 128, 14],
  [17, "Al-Isra'", 111, 15],
  [18, 'Al-Kahf', 110, 15],
  [19, 'Maryam', 98, 16],
  [20, 'Taha', 135, 16],
  [21, "Al-Anbiya'", 112, 17],
  [22, 'Al-Hajj', 78, 17],
  [23, "Al-Mu'minun", 118, 18],
  [24, 'An-Nur', 64, 18],
  [25, 'Al-Furqan', 77, 18],
  [26, "Asy-Syu'ara'", 227, 19],
  [27, 'An-Naml', 93, 19],
  [28, 'Al-Qasas', 88, 20],
  [29, "Al-'Ankabut", 69, 20],
  [30, 'Ar-Rum', 60, 21],
  [31, 'Luqman', 34, 21],
  [32, 'As-Sajdah', 30, 21],
  [33, 'Al-Ahzab', 73, 21],
  [34, "Saba'", 54, 22],
  [35, 'Fatir', 45, 22],
  [36, 'Yasin', 83, 22],
  [37, 'As-Saffat', 182, 23],
  [38, 'Sad', 88, 23],
  [39, 'Az-Zumar', 75, 23],
  [40, 'Ghafir', 85, 24],
  [41, 'Fussilat', 54, 24],
  [42, 'Asy-Syura', 53, 25],
  [43, 'Az-Zukhruf', 89, 25],
  [44, 'Ad-Dukhan', 59, 25],
  [45, 'Al-Jasiyah', 37, 25],
  [46, 'Al-Ahqaf', 35, 26],
  [47, 'Muhammad', 38, 26],
  [48, 'Al-Fath', 29, 26],
  [49, 'Al-Hujurat', 18, 26],
  [50, 'Qaf', 45, 26],
  [51, 'Az-Zariyat', 60, 26],
  [52, 'At-Tur', 49, 27],
  [53, 'An-Najm', 62, 27],
  [54, 'Al-Qamar', 55, 27],
  [55, 'Ar-Rahman', 78, 27],
  [56, "Al-Waqi'ah", 96, 27],
  [57, 'Al-Hadid', 29, 27],
  [58, 'Al-Mujadilah', 22, 28],
  [59, 'Al-Hasyr', 24, 28],
  [60, 'Al-Mumtahanah', 13, 28],
  [61, 'As-Saff', 14, 28],
  [62, "Al-Jumu'ah", 11, 28],
  [63, 'Al-Munafiqun', 11, 28],
  [64, 'At-Tagabun', 18, 28],
  [65, 'At-Talaq', 12, 28],
  [66, 'At-Tahrim', 12, 28],
  [67, 'Al-Mulk', 30, 29],
  [68, 'Al-Qalam', 52, 29],
  [69, 'Al-Haqqah', 52, 29],
  [70, "Al-Ma'arij", 44, 29],
  [71, 'Nuh', 28, 29],
  [72, 'Al-Jinn', 28, 29],
  [73, 'Al-Muzzammil', 20, 29],
  [74, 'Al-Muddassir', 56, 29],
  [75, 'Al-Qiyamah', 40, 29],
  [76, 'Al-Insan', 31, 29],
  [77, 'Al-Mursalat', 50, 29],
  [78, "An-Naba'", 40, 30],
  [79, "An-Nazi'at", 46, 30],
  [80, "'Abasa", 42, 30],
  [81, 'At-Takwir', 29, 30],
  [82, 'Al-Infitar', 19, 30],
  [83, 'Al-Mutaffifin', 36, 30],
  [84, 'Al-Insyiqaq', 25, 30],
  [85, 'Al-Buruj', 22, 30],
  [86, 'At-Tariq', 17, 30],
  [87, "Al-A'la", 19, 30],
  [88, 'Al-Gasyiyah', 26, 30],
  [89, 'Al-Fajr', 30, 30],
  [90, 'Al-Balad', 20, 30],
  [91, 'Asy-Syams', 15, 30],
  [92, 'Al-Lail', 21, 30],
  [93, 'Ad-Duha', 11, 30],
  [94, 'Asy-Syarh', 8, 30],
  [95, 'At-Tin', 8, 30],
  [96, "Al-'Alaq", 19, 30],
  [97, 'Al-Qadr', 5, 30],
  [98, 'Al-Bayyinah', 8, 30],
  [99, 'Az-Zalzalah', 8, 30],
  [100, "Al-'Adiyat", 11, 30],
  [101, "Al-Qari'ah", 11, 30],
  [102, 'At-Takasur', 8, 30],
  [103, "Al-'Asr", 3, 30],
  [104, 'Al-Humazah', 9, 30],
  [105, 'Al-Fil', 5, 30],
  [106, 'Quraisy', 4, 30],
  [107, "Al-Ma'un", 7, 30],
  [108, 'Al-Kausar', 3, 30],
  [109, 'Al-Kafirun', 6, 30],
  [110, 'An-Nasr', 3, 30],
  [111, 'Al-Lahab', 5, 30],
  [112, 'Al-Ikhlas', 4, 30],
  [113, 'Al-Falaq', 5, 30],
  [114, 'An-Nas', 6, 30]
];

/**
 * Entry point Web App Google Apps Script.
 */
function doGet(e) {
  var template = HtmlService.createTemplateFromFile('index');
  return template
    .evaluate()
    .setTitle('Rumah Tahfidz')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
}

/**
 * ============================================================================
 * 1. AUTENTIKASI & PENGAMBILAN DATA AWAL (BATCH HEMAT KUOTA)
 * ============================================================================
 */

function loginUser(payload) {
  try {
    payload = payload || {};
    var normalizedWA = normalizePhone_(payload.noWA);
    var pin = String(payload.pin || '').trim();

    if (!normalizedWA || normalizedWA.length < 10) {
      return jsonErr_('Masukkan nomor WhatsApp yang valid.');
    }
    if (!/^\d{4,6}$/.test(pin)) {
      return jsonErr_('PIN harus berupa 4 sampai 6 digit angka.');
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var matchedRow = null;

    for (var i = 0; i < usersRows.length; i++) {
      var row = usersRows[i];
      var rowWA = normalizePhone_(row[COL_USERS.NO_WA]);
      var rowPIN = String(row[COL_USERS.PIN] || '').trim();
      if (rowWA === normalizedWA && rowPIN === pin) {
        matchedRow = row;
        break;
      }
    }

    if (!matchedRow) {
      return jsonErr_('Nomor WhatsApp atau PIN tidak sesuai.');
    }

    if (String(matchedRow[COL_USERS.STATUS] || '').trim() !== 'Aktif') {
      return jsonErr_('Akun Anda berstatus Non-Aktif. Silakan hubungi Ustaz/Ustazah atau Admin.');
    }

    var userMap = buildUsersMap_(usersRows);
    var profile = serializeUserProfile_(matchedRow, userMap);

    return jsonOk_('Login berhasil.', { user: profile });
  } catch (err) {
    return jsonErr_('Gagal memproses login: ' + err.message);
  }
}

function getInitialData(payload) {
  try {
    payload = payload || {};
    var userId = String(payload.userId || '').trim();
    var limit = clampInt_(payload.limit, 1, 50, 20);

    if (!userId) {
      return jsonErr_('Sesi pengguna tidak ditemukan. Silakan login kembali.');
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var callerRow = userMap[userId];

    if (!callerRow) {
      return jsonErr_('Akun tidak ditemukan. Silakan login kembali.');
    }
    if (String(callerRow[COL_USERS.STATUS] || '').trim() !== 'Aktif') {
      return jsonErr_('Akun Anda berstatus Non-Aktif. Sesi dihentikan.');
    }

    var profile = serializeUserProfile_(callerRow, userMap);
    var role = profile.role;

    var setoranRows = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);
    var mutabaahRows = getSheetDataRows_(ss, SHEET_NAMES.MUTABAAH);
    var materiRows = getSheetDataRows_(ss, SHEET_NAMES.MATERI);

    var result = {
      user: profile,
      serverToday: Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd')
    };

    // Materi halaman 1 (umum untuk semua role)
    result.materi = paginateMateri_(materiRows, { page: 1, limit: limit, kategori: 'Semua', search: '' });

    if (role === 'santri') {
      var ownSetoran = filterSetoranBySantri_(setoranRows, userId);
      result.progress = computeSantriProgress_(ownSetoran);
      result.setoran = paginateSetoran_(ownSetoran, { page: 1, limit: limit, metode: 'Semua', status: 'Semua', search: '' }, userMap);

      var ownMutabaah = filterMutabaahBySantri_(mutabaahRows, userId);
      result.mutabaah = paginateMutabaah_(ownMutabaah, { page: 1, limit: limit });
      result.todayMutabaah = findTodayMutabaah_(ownMutabaah, result.serverToday);
    } else {
      // Role: ustadz atau admin
      result.dashboardStats = computeDashboardStats_(usersRows, setoranRows, userMap);
      result.antrean = paginateSetoran_(setoranRows, {
        page: 1,
        limit: limit,
        metode: 'Semua',
        status: 'Menunggu Konfirmasi',
        search: ''
      }, userMap);
      result.santriDirectory = paginateSantri_(usersRows, {
        page: 1,
        limit: limit,
        status: 'Semua',
        kategori: 'Semua',
        kelompok: 'Semua',
        search: ''
      }, userMap);
      result.filterMeta = extractSantriFilterMeta_(usersRows);
      result.santriOptions = buildSimpleSantriOptions_(usersRows);
    }

    return jsonOk_('Data awal berhasil dimuat.', result);
  } catch (err) {
    return jsonErr_('Gagal memuat data aplikasi: ' + err.message);
  }
}

/**
 * ============================================================================
 * 2. BACKEND SEARCH, FILTER & PAGINATION (ON-DEMAND)
 * ============================================================================
 */

function fetchSetoranPage(payload) {
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    var setoranRows = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);
    var sourceRows = setoranRows;

    if (caller.role === 'santri' || payload.mode === 'santri') {
      var targetId = caller.role === 'santri' ? caller.userId : String(payload.santriId || '').trim();
      sourceRows = filterSetoranBySantri_(setoranRows, targetId);
    }

    var paged = paginateSetoran_(sourceRows, {
      page: clampInt_(payload.page, 1, 9999, 1),
      limit: clampInt_(payload.limit, 1, 50, 20),
      metode: String(payload.metode || 'Semua'),
      status: String(payload.status || 'Semua'),
      search: String(payload.search || '')
    }, userMap);

    return jsonOk_('Daftar setoran dimuat.', paged);
  } catch (err) {
    return jsonErr_(err.message);
  }
}

function fetchMutabaahPage(payload) {
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    var targetId = caller.role === 'santri' ? caller.userId : String(payload.santriId || caller.userId);
    var mutabaahRows = getSheetDataRows_(ss, SHEET_NAMES.MUTABAAH);
    var filtered = filterMutabaahBySantri_(mutabaahRows, targetId);

    var paged = paginateMutabaah_(filtered, {
      page: clampInt_(payload.page, 1, 9999, 1),
      limit: clampInt_(payload.limit, 1, 50, 20)
    });

    return jsonOk_('Riwayat mutabaah dimuat.', paged);
  } catch (err) {
    return jsonErr_(err.message);
  }
}

function fetchMateriPage(payload) {
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    requireActiveUser_(userMap, payload.userId);

    var materiRows = getSheetDataRows_(ss, SHEET_NAMES.MATERI);
    var paged = paginateMateri_(materiRows, {
      page: clampInt_(payload.page, 1, 9999, 1),
      limit: clampInt_(payload.limit, 1, 50, 20),
      kategori: String(payload.kategori || 'Semua'),
      search: String(payload.search || '')
    });

    return jsonOk_('Materi belajar dimuat.', paged);
  } catch (err) {
    return jsonErr_(err.message);
  }
}

function fetchSantriPage(payload) {
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    if (caller.role === 'santri') {
      return jsonErr_('Akses ditolak. Fitur ini khusus Ustaz/Ustazah atau Admin.');
    }

    var paged = paginateSantri_(usersRows, {
      page: clampInt_(payload.page, 1, 9999, 1),
      limit: clampInt_(payload.limit, 1, 50, 20),
      status: String(payload.status || 'Semua'),
      kategori: String(payload.kategori || 'Semua'),
      kelompok: String(payload.kelompok || 'Semua'),
      search: String(payload.search || '')
    }, userMap);

    return jsonOk_('Direktori santri dimuat.', paged);
  } catch (err) {
    return jsonErr_(err.message);
  }
}

/**
 * ============================================================================
 * 3. TRANSAKSI SETORAN HAFALAN & VERIFIKASI
 * ============================================================================
 */

function submitSetoran(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    var isDirectRecord = Boolean(payload.isDirectRecord) && (caller.role === 'ustadz' || caller.role === 'admin');
    var santriId = isDirectRecord ? String(payload.santriId || '').trim() : caller.userId;
    var santriRow = userMap[santriId];

    if (!santriRow) {
      return jsonErr_('Data santri tidak ditemukan.');
    }

    var jenisSetoran = String(payload.jenisSetoran || '').trim();
    if (jenisSetoran !== 'Ziyadah' && jenisSetoran !== 'Murojaah') {
      return jsonErr_('Jenis setoran harus Ziyadah atau Murojaah.');
    }

    var metode = String(payload.metode || '').trim();
    if (metode !== 'Tatap Muka' && metode !== 'Video Call' && metode !== 'Rekaman Suara') {
      return jsonErr_('Metode setoran tidak valid.');
    }

    var juz = parseInt(payload.juz, 10);
    if (isNaN(juz) || juz < 1 || juz > 30) {
      return jsonErr_('Nomor Juz harus antara 1 sampai 30.');
    }

    var surahName = String(payload.surah || '').trim();
    var surahInfo = findSurahByName_(surahName);
    if (!surahInfo) {
      return jsonErr_('Nama surah tidak valid.');
    }

    var ayatAwal = parseInt(payload.ayatAwal, 10);
    var ayatAkhir = parseInt(payload.ayatAkhir, 10);
    if (isNaN(ayatAwal) || isNaN(ayatAkhir) || ayatAwal < 1 || ayatAkhir < ayatAwal || ayatAkhir > surahInfo[2]) {
      return jsonErr_('Rentang ayat tidak valid untuk surah ' + surahInfo[1] + ' (1-' + surahInfo[2] + ').');
    }

    var catatanSantri = sanitizeText_(payload.catatanSantri, 400);
    var audioUrl = '-';

    // Unggah file audio Base64 jika dilampirkan
    if (payload.audioBase64 && String(payload.audioBase64).trim() !== '') {
      audioUrl = saveBase64ToDrive_(
        ss,
        'FolderAudioID',
        'Rumah_Tahfidz_Drive',
        'Audio_Setoran',
        payload.audioBase64,
        payload.audioMimeType || 'audio/mp4',
        'setoran_' + santriId + '_' + Date.now() + '.' + guessExtension_(payload.audioMimeType, payload.audioFileName, 'm4a'),
        true
      );
    }

    var now = new Date();
    var tanggalStr = Utilities.formatDate(now, APP_TIMEZONE, 'yyyy-MM-dd HH:mm');
    var pembimbingId = String(santriRow[COL_USERS.PEMBIMBING_ID] || '-').trim();
    if (isDirectRecord && caller.role === 'ustadz' && (!pembimbingId || pembimbingId === '-')) {
      pembimbingId = caller.userId;
    }

    var statusVerifikasi = 'Menunggu Konfirmasi';
    var nilaiVal = '';
    var catatanUstadz = '';
    var waktuVerifikasi = '';

    if (isDirectRecord) {
      var directStatus = String(payload.statusVerifikasi || 'Lulus').trim();
      if (directStatus !== 'Lulus' && directStatus !== 'Perlu Perbaikan' && directStatus !== 'Ulangi') {
        directStatus = 'Lulus';
      }
      statusVerifikasi = directStatus;
      var parsedNilai = parseInt(payload.nilai, 10);
      nilaiVal = isNaN(parsedNilai) ? '' : Math.max(0, Math.min(100, parsedNilai));
      catatanUstadz = sanitizeText_(payload.catatanUstadz, 400);
      waktuVerifikasi = tanggalStr;
    }

    lock.waitLock(15000);
    var setoranSheet = ss.getSheetByName(SHEET_NAMES.SETORAN);
    var newId = generateNextId_(setoranSheet, COL_SETORAN.SETORAN_ID, 'STR');

    var newRow = [
      newId,
      tanggalStr,
      santriId,
      String(santriRow[COL_USERS.NAMA_LENGKAP] || ''),
      pembimbingId,
      jenisSetoran,
      metode,
      juz,
      surahInfo[1],
      ayatAwal,
      ayatAkhir,
      audioUrl,
      catatanSantri,
      statusVerifikasi,
      nilaiVal,
      catatanUstadz,
      waktuVerifikasi
    ];

    setoranSheet.appendRow(newRow);
    lock.releaseLock();

    var allSetoran = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);
    var ownSetoran = filterSetoranBySantri_(allSetoran, santriId);
    var updatedProgress = computeSantriProgress_(ownSetoran);
    var pembimbingRow = userMap[pembimbingId];

    var respData = {
      item: serializeSetoranRow_(newRow, userMap),
      progress: updatedProgress,
      pembimbingNoWA: pembimbingRow ? normalizePhone_(pembimbingRow[COL_USERS.NO_WA]) : '',
      pembimbingNama: pembimbingRow ? String(pembimbingRow[COL_USERS.NAMA_LENGKAP] || '') : ''
    };

    if (caller.role !== 'santri') {
      respData.dashboardStats = computeDashboardStats_(usersRows, allSetoran, userMap);
    }

    return jsonOk_(
      isDirectRecord ? 'Setoran halaqah berhasil dicatat.' : 'Laporan setoran berhasil dikirim.',
      respData
    );
  } catch (err) {
    return jsonErr_('Gagal menyimpan setoran: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function verifikasiSetoran(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Hanya Ustaz/Ustazah atau Admin yang dapat memverifikasi setoran.');
    }

    var setoranId = String(payload.setoranId || '').trim();
    var statusBaru = String(payload.statusVerifikasi || '').trim();
    if (statusBaru !== 'Lulus' && statusBaru !== 'Perlu Perbaikan' && statusBaru !== 'Ulangi') {
      return jsonErr_('Status verifikasi harus Lulus, Perlu Perbaikan, atau Ulangi.');
    }

    var nilaiRaw = payload.nilai;
    var nilai = '';
    if (nilaiRaw !== '' && nilaiRaw !== null && nilaiRaw !== undefined) {
      var parsed = parseInt(nilaiRaw, 10);
      if (isNaN(parsed) || parsed < 0 || parsed > 100) {
        return jsonErr_('Nilai kelancaran harus antara 0 sampai 100.');
      }
      nilai = parsed;
    }

    var catatanUstadz = sanitizeText_(payload.catatanUstadz, 500);
    var waktuStr = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd HH:mm');

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.SETORAN);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonErr_('Data setoran masih kosong.');
    }

    var values = sheet.getRange(2, 1, lastRow - 1, 17).getValues();
    var foundIndex = -1;
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][COL_SETORAN.SETORAN_ID] || '').trim() === setoranId) {
        foundIndex = i;
        break;
      }
    }

    if (foundIndex === -1) {
      return jsonErr_('Data setoran dengan ID ' + setoranId + ' tidak ditemukan.');
    }

    var sheetRowNum = foundIndex + 2;
    sheet.getRange(sheetRowNum, COL_SETORAN.STATUS_VERIFIKASI + 1).setValue(statusBaru);
    sheet.getRange(sheetRowNum, COL_SETORAN.NILAI + 1).setValue(nilai);
    sheet.getRange(sheetRowNum, COL_SETORAN.CATATAN_USTADZ + 1).setValue(catatanUstadz);
    sheet.getRange(sheetRowNum, COL_SETORAN.WAKTU_VERIFIKASI + 1).setValue(waktuStr);

    values[foundIndex][COL_SETORAN.STATUS_VERIFIKASI] = statusBaru;
    values[foundIndex][COL_SETORAN.NILAI] = nilai;
    values[foundIndex][COL_SETORAN.CATATAN_USTADZ] = catatanUstadz;
    values[foundIndex][COL_SETORAN.WAKTU_VERIFIKASI] = waktuStr;
    lock.releaseLock();

    var santriId = String(values[foundIndex][COL_SETORAN.SANTRI_ID] || '').trim();
    var santriSetoran = filterSetoranBySantri_(values, santriId);

    return jsonOk_('Setoran berhasil diverifikasi sebagai ' + statusBaru + '.', {
      item: serializeSetoranRow_(values[foundIndex], userMap),
      santriProgress: computeSantriProgress_(santriSetoran),
      dashboardStats: computeDashboardStats_(usersRows, values, userMap)
    });
  } catch (err) {
    return jsonErr_('Gagal memverifikasi setoran: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * ============================================================================
 * 4. MUTABAAH YAUMIYAH (UPSERT HARIAN)
 * ============================================================================
 */

function submitMutabaah(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    var tanggal = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
    var shalat5 = payload.shalat5Waktu === 'Ya' ? 'Ya' : 'Tidak';
    var dhuha = payload.shalatDhuha === 'Ya' ? 'Ya' : 'Tidak';
    var qiyam = payload.qiyamulLail === 'Ya' ? 'Ya' : 'Tidak';
    var dzikir = payload.dzikirPagiPetang === 'Ya' ? 'Ya' : 'Tidak';
    var puasa = payload.puasaSunnah === 'Ya' ? 'Ya' : 'Tidak';
    var tilawah = clampInt_(payload.tilawahHalaman, 0, 604, 0);
    var catatan = sanitizeText_(payload.catatan, 300);

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.MUTABAAH);
    var lastRow = sheet.getLastRow();
    var existingRowIndex = -1;
    var existingId = '';

    if (lastRow > 1) {
      var rows = sheet.getRange(2, 1, lastRow - 1, 11).getValues();
      for (var i = 0; i < rows.length; i++) {
        var rDate = formatCellDate_(rows[i][COL_MUTABAAH.TANGGAL], 'yyyy-MM-dd');
        var rSantri = String(rows[i][COL_MUTABAAH.SANTRI_ID] || '').trim();
        if (rDate === tanggal && rSantri === caller.userId) {
          existingRowIndex = i + 2;
          existingId = String(rows[i][COL_MUTABAAH.MUTABAAH_ID] || '').trim();
          break;
        }
      }
    }

    var recordId = existingId || generateNextId_(sheet, COL_MUTABAAH.MUTABAAH_ID, 'MTB');
    var rowData = [
      recordId,
      tanggal,
      caller.userId,
      caller.namaLengkap,
      shalat5,
      dhuha,
      qiyam,
      tilawah,
      dzikir,
      puasa,
      catatan
    ];

    if (existingRowIndex !== -1) {
      sheet.getRange(existingRowIndex, 1, 1, 11).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }
    lock.releaseLock();

    return jsonOk_(
      existingRowIndex !== -1 ? 'Mutabaah hari ini berhasil diperbarui.' : 'Mutabaah hari ini berhasil disimpan.',
      { item: serializeMutabaahRow_(rowData) }
    );
  } catch (err) {
    return jsonErr_('Gagal menyimpan mutabaah: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * ============================================================================
 * 5. MANAJEMEN MATERI PEMBELAJARAN
 * ============================================================================
 */

function saveMateri(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Hanya Ustaz/Ustazah atau Admin yang dapat menambah materi.');
    }

    var judul = sanitizeText_(payload.judul, 150);
    var kategori = String(payload.kategori || 'Tajwid').trim();
    var deskripsi = sanitizeText_(payload.deskripsi, 1500);
    var linkYouTube = sanitizeUrl_(payload.linkYouTube) || '-';
    var fileDriveUrl = '-';

    if (!judul) {
      return jsonErr_('Judul materi wajib diisi.');
    }
    if (kategori !== 'Tajwid' && kategori !== 'Tahsin' && kategori !== 'Motivasi') {
      kategori = 'Tajwid';
    }

    if (payload.fileBase64 && String(payload.fileBase64).trim() !== '') {
      fileDriveUrl = saveBase64ToDrive_(
        ss,
        'FolderMateriID',
        'Rumah_Tahfidz_Drive',
        'Materi_Belajar',
        payload.fileBase64,
        payload.fileMimeType || 'application/pdf',
        sanitizeFileName_(payload.fileName || ('materi_' + Date.now() + '.pdf')),
        false
      );
    }

    var today = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.MATERI);
    var newId = generateNextId_(sheet, COL_MATERI.MATERI_ID, 'MTR');
    var rowData = [
      newId,
      today,
      judul,
      kategori,
      deskripsi,
      linkYouTube,
      fileDriveUrl,
      caller.namaLengkap
    ];
    sheet.appendRow(rowData);
    lock.releaseLock();

    return jsonOk_('Materi pembelajaran berhasil dipublikasikan.', {
      item: serializeMateriRow_(rowData)
    });
  } catch (err) {
    return jsonErr_('Gagal menyimpan materi: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function deleteMateri(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.userId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Akses ditolak.');
    }

    var materiId = String(payload.materiId || '').trim();
    if (!materiId) {
      return jsonErr_('ID materi tidak valid.');
    }

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.MATERI);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonErr_('Data materi kosong.');
    }

    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var deleted = false;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === materiId) {
        sheet.deleteRow(i + 2);
        deleted = true;
        break;
      }
    }
    lock.releaseLock();

    if (!deleted) {
      return jsonErr_('Materi tidak ditemukan.');
    }
    return jsonOk_('Materi berhasil dihapus.', { materiId: materiId });
  } catch (err) {
    return jsonErr_('Gagal menghapus materi: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * ============================================================================
 * 6. MANAJEMEN SANTRI, STATUS & PIN
 * ============================================================================
 */

function saveSantri(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.callerId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Akses ditolak.');
    }

    var editUserId = String(payload.targetUserId || '').trim();
    var nama = sanitizeText_(payload.namaLengkap, 100);
    var noWA = normalizePhone_(payload.noWA);
    var kategori = String(payload.kategori || 'Umum').trim();
    var kelompok = sanitizeText_(payload.kelompok, 80) || '-';
    var pembimbingId = String(payload.pembimbingId || '-').trim();
    var status = String(payload.status || 'Aktif').trim() === 'Non-Aktif' ? 'Non-Aktif' : 'Aktif';
    var requestedRole = String(payload.role || 'santri').trim();
    var role = (caller.role === 'admin' && (requestedRole === 'ustadz' || requestedRole === 'santri'))
      ? requestedRole
      : 'santri';

    if (!nama) {
      return jsonErr_('Nama lengkap wajib diisi.');
    }
    if (!noWA || noWA.length < 10) {
      return jsonErr_('Nomor WhatsApp tidak valid.');
    }
    if (kategori !== 'Karyawan' && kategori !== 'Umum' && kategori !== '-') {
      kategori = 'Umum';
    }

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var latestRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);

    // Cek duplikasi nomor WhatsApp
    for (var i = 0; i < latestRows.length; i++) {
      var rowId = String(latestRows[i][COL_USERS.USER_ID] || '').trim();
      var rowWA = normalizePhone_(latestRows[i][COL_USERS.NO_WA]);
      if (rowWA === noWA && rowId !== editUserId) {
        return jsonErr_('Nomor WhatsApp ' + noWA + ' sudah terdaftar pada akun lain.');
      }
    }

    var savedRow;
    if (editUserId) {
      var foundSheetRow = -1;
      var existingRow = null;
      for (var j = 0; j < latestRows.length; j++) {
        if (String(latestRows[j][COL_USERS.USER_ID] || '').trim() === editUserId) {
          foundSheetRow = j + 2;
          existingRow = latestRows[j];
          break;
        }
      }
      if (foundSheetRow === -1) {
        return jsonErr_('Data pengguna tidak ditemukan.');
      }

      var keptRole = caller.role === 'admin' ? role : String(existingRow[COL_USERS.ROLE] || 'santri');
      var keptPin = String(existingRow[COL_USERS.PIN] || '123456');
      var keptDate = formatCellDate_(existingRow[COL_USERS.TANGGAL_DAFTAR], 'yyyy-MM-dd');

      savedRow = [
        editUserId,
        nama,
        noWA,
        keptPin,
        keptRole,
        status,
        kategori,
        kelompok,
        pembimbingId || '-',
        keptDate
      ];
      sheet.getRange(foundSheetRow, 1, 1, 10).setValues([savedRow]);
      sheet.getRange(foundSheetRow, 3, 1, 2).setNumberFormat('@');
    } else {
      var pinBaru = String(payload.pin || '123456').trim();
      if (!/^\d{4,6}$/.test(pinBaru)) {
        return jsonErr_('PIN awal harus 4 sampai 6 digit angka.');
      }
      var newId = generateNextId_(sheet, COL_USERS.USER_ID, 'USR');
      var today = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
      savedRow = [
        newId,
        nama,
        noWA,
        pinBaru,
        role,
        status,
        kategori,
        kelompok,
        pembimbingId || (caller.role === 'ustadz' ? caller.userId : '-'),
        today
      ];
      sheet.appendRow(savedRow);
      var newRowNum = sheet.getLastRow();
      sheet.getRange(newRowNum, 3, 1, 2).setNumberFormat('@');
    }
    lock.releaseLock();

    var refreshedUsers = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var refreshedMap = buildUsersMap_(refreshedUsers);
    var setoranRows = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);

    return jsonOk_(editUserId ? 'Data anggota berhasil diperbarui.' : 'Anggota baru berhasil ditambahkan.', {
      user: serializeUserProfile_(savedRow, refreshedMap),
      filterMeta: extractSantriFilterMeta_(refreshedUsers),
      santriOptions: buildSimpleSantriOptions_(refreshedUsers),
      dashboardStats: computeDashboardStats_(refreshedUsers, setoranRows, refreshedMap)
    });
  } catch (err) {
    return jsonErr_('Gagal menyimpan data santri: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function toggleStatusSantri(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.callerId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Akses ditolak.');
    }

    var targetId = String(payload.targetUserId || '').trim();
    if (!targetId) {
      return jsonErr_('ID santri tidak valid.');
    }

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var rows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var foundIndex = -1;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][COL_USERS.USER_ID] || '').trim() === targetId) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex === -1) {
      return jsonErr_('Pengguna tidak ditemukan.');
    }

    var currentStatus = String(rows[foundIndex][COL_USERS.STATUS] || 'Aktif').trim();
    var nextStatus = currentStatus === 'Aktif' ? 'Non-Aktif' : 'Aktif';
    sheet.getRange(foundIndex + 2, COL_USERS.STATUS + 1).setValue(nextStatus);
    rows[foundIndex][COL_USERS.STATUS] = nextStatus;
    lock.releaseLock();

    var refreshedMap = buildUsersMap_(rows);
    var setoranRows = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);

    return jsonOk_('Status diubah menjadi ' + nextStatus + '.', {
      userId: targetId,
      status: nextStatus,
      dashboardStats: computeDashboardStats_(rows, setoranRows, refreshedMap)
    });
  } catch (err) {
    return jsonErr_('Gagal mengubah status: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function changeOwnPin(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var userId = String(payload.userId || '').trim();
    var oldPin = String(payload.oldPin || '').trim();
    var newPin = String(payload.newPin || '').trim();

    if (!/^\d{4,6}$/.test(newPin)) {
      return jsonErr_('PIN baru harus 4 sampai 6 digit angka.');
    }

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var rows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var foundIndex = -1;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][COL_USERS.USER_ID] || '').trim() === userId) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex === -1) {
      return jsonErr_('Akun tidak ditemukan.');
    }
    if (String(rows[foundIndex][COL_USERS.PIN] || '').trim() !== oldPin) {
      return jsonErr_('PIN lama tidak sesuai.');
    }

    var cell = sheet.getRange(foundIndex + 2, COL_USERS.PIN + 1);
    cell.setNumberFormat('@');
    cell.setValue(newPin);
    lock.releaseLock();

    return jsonOk_('PIN Anda berhasil diperbarui.', {});
  } catch (err) {
    return jsonErr_('Gagal mengganti PIN: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function resetUserPin(payload) {
  var lock = LockService.getScriptLock();
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.callerId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Akses ditolak.');
    }

    var targetId = String(payload.targetUserId || '').trim();
    var newPin = String(payload.newPin || '').trim();
    if (!/^\d{4,6}$/.test(newPin)) {
      return jsonErr_('PIN baru harus 4 sampai 6 digit angka.');
    }

    lock.waitLock(15000);
    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var rows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var foundIndex = -1;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][COL_USERS.USER_ID] || '').trim() === targetId) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex === -1) {
      return jsonErr_('Pengguna target tidak ditemukan.');
    }

    var cell = sheet.getRange(foundIndex + 2, COL_USERS.PIN + 1);
    cell.setNumberFormat('@');
    cell.setValue(newPin);
    lock.releaseLock();

    return jsonOk_('PIN untuk ' + String(rows[foundIndex][COL_USERS.NAMA_LENGKAP] || '') + ' berhasil direset.', {});
  } catch (err) {
    return jsonErr_('Gagal mereset PIN: ' + err.message);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * ============================================================================
 * 7. REKAP & EKSPOR LAPORAN BULANAN SANTRI
 * ============================================================================
 */

function getRekapBulanan(payload) {
  try {
    payload = payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var usersRows = getSheetDataRows_(ss, SHEET_NAMES.USERS);
    var userMap = buildUsersMap_(usersRows);
    var caller = requireActiveUser_(userMap, payload.callerId);

    if (caller.role !== 'ustadz' && caller.role !== 'admin') {
      return jsonErr_('Akses ditolak.');
    }

    var bulan = String(payload.bulan || Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM')).trim();
    var filterKategori = String(payload.kategori || 'Semua').trim();
    var filterKelompok = String(payload.kelompok || 'Semua').trim();

    var setoranRows = getSheetDataRows_(ss, SHEET_NAMES.SETORAN);
    var mutabaahRows = getSheetDataRows_(ss, SHEET_NAMES.MUTABAAH);

    var rekapList = [];
    for (var i = 0; i < usersRows.length; i++) {
      var u = usersRows[i];
      if (String(u[COL_USERS.ROLE] || '').trim() !== 'santri') {
        continue;
      }
      var kat = String(u[COL_USERS.KATEGORI] || '-').trim();
      var kel = String(u[COL_USERS.KELOMPOK] || '-').trim();
      if (filterKategori !== 'Semua' && kat !== filterKategori) {
        continue;
      }
      if (filterKelompok !== 'Semua' && kel !== filterKelompok) {
        continue;
      }

      var sid = String(u[COL_USERS.USER_ID] || '').trim();
      var allOwnSetoran = filterSetoranBySantri_(setoranRows, sid);
      var progress = computeSantriProgress_(allOwnSetoran);

      var totalSetorBulan = 0;
      var lulusBulan = 0;
      var ziyadahBulan = 0;
      var murojaahBulan = 0;
      var nilaiSum = 0;
      var nilaiCount = 0;

      for (var s = 0; s < allOwnSetoran.length; s++) {
        var sr = allOwnSetoran[s];
        var tgl = formatCellDate_(sr[COL_SETORAN.TANGGAL], 'yyyy-MM-dd');
        if (tgl.indexOf(bulan) === 0) {
          totalSetorBulan++;
          if (String(sr[COL_SETORAN.JENIS_SETORAN]) === 'Ziyadah') {
            ziyadahBulan++;
          } else {
            murojaahBulan++;
          }
          if (String(sr[COL_SETORAN.STATUS_VERIFIKASI]) === 'Lulus') {
            lulusBulan++;
          }
          var n = Number(sr[COL_SETORAN.NILAI]);
          if (sr[COL_SETORAN.NILAI] !== '' && !isNaN(n)) {
            nilaiSum += n;
            nilaiCount++;
          }
        }
      }

      var mutabaahHari = 0;
      var totalTilawah = 0;
      for (var m = 0; m < mutabaahRows.length; m++) {
        var mr = mutabaahRows[m];
        if (String(mr[COL_MUTABAAH.SANTRI_ID] || '').trim() === sid) {
          var mDate = formatCellDate_(mr[COL_MUTABAAH.TANGGAL], 'yyyy-MM-dd');
          if (mDate.indexOf(bulan) === 0) {
            mutabaahHari++;
            totalTilawah += Number(mr[COL_MUTABAAH.TILAWAH_HALAMAN]) || 0;
          }
        }
      }

      rekapList.push({
        userId: sid,
        namaLengkap: String(u[COL_USERS.NAMA_LENGKAP] || ''),
        status: String(u[COL_USERS.STATUS] || 'Aktif'),
        kategori: kat,
        kelompok: kel,
        totalSetoran: totalSetorBulan,
        lulusCount: lulusBulan,
        ziyadahCount: ziyadahBulan,
        murojaahCount: murojaahBulan,
        rataNilai: nilaiCount > 0 ? Math.round(nilaiSum / nilaiCount) : '-',
        mutabaahHari: mutabaahHari,
        totalTilawahHalaman: totalTilawah,
        persenTotalQuran: progress.percentTotal
      });
    }

    return jsonOk_('Rekap bulanan berhasil disusun.', {
      bulan: bulan,
      rows: rekapList
    });
  } catch (err) {
    return jsonErr_('Gagal menyusun rekap bulanan: ' + err.message);
  }
}

/**
 * ============================================================================
 * HELPER INTERNAL (PEMETAAN DATA, PROGRES 30 JUZ, PAGINATION & DRIVE)
 * ============================================================================
 */

function jsonOk_(message, data) {
  return { status: 'success', message: message, data: data || {} };
}

function jsonErr_(message) {
  return { status: 'error', message: message || 'Terjadi kesalahan pada server.', data: null };
}

function getSheetDataRows_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Sheet "' + sheetName + '" tidak ditemukan. Jalankan setupDatabase() terlebih dahulu.');
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    return [];
  }
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

function buildUsersMap_(usersRows) {
  var map = {};
  for (var i = 0; i < usersRows.length; i++) {
    var uid = String(usersRows[i][COL_USERS.USER_ID] || '').trim();
    if (uid) {
      map[uid] = usersRows[i];
    }
  }
  return map;
}

function requireActiveUser_(userMap, userId) {
  var uid = String(userId || '').trim();
  var row = userMap[uid];
  if (!row) {
    throw new Error('Sesi tidak valid. Silakan login ulang.');
  }
  if (String(row[COL_USERS.STATUS] || '').trim() !== 'Aktif') {
    throw new Error('Akun Anda berstatus Non-Aktif. Silakan hubungi pembimbing atau Admin.');
  }
  return {
    userId: uid,
    namaLengkap: String(row[COL_USERS.NAMA_LENGKAP] || ''),
    role: String(row[COL_USERS.ROLE] || 'santri').trim().toLowerCase(),
    noWA: normalizePhone_(row[COL_USERS.NO_WA])
  };
}

function serializeUserProfile_(row, userMap) {
  var pembimbingId = String(row[COL_USERS.PEMBIMBING_ID] || '-').trim();
  var pembimbingRow = userMap[pembimbingId];
  return {
    userId: String(row[COL_USERS.USER_ID] || '').trim(),
    namaLengkap: String(row[COL_USERS.NAMA_LENGKAP] || ''),
    noWA: normalizePhone_(row[COL_USERS.NO_WA]),
    role: String(row[COL_USERS.ROLE] || 'santri').trim().toLowerCase(),
    status: String(row[COL_USERS.STATUS] || 'Aktif').trim(),
    kategori: String(row[COL_USERS.KATEGORI] || '-').trim(),
    kelompok: String(row[COL_USERS.KELOMPOK] || '-').trim(),
    pembimbingId: pembimbingId,
    pembimbingNama: pembimbingRow ? String(pembimbingRow[COL_USERS.NAMA_LENGKAP] || '') : '-',
    pembimbingNoWA: pembimbingRow ? normalizePhone_(pembimbingRow[COL_USERS.NO_WA]) : '',
    tanggalDaftar: formatCellDate_(row[COL_USERS.TANGGAL_DAFTAR], 'yyyy-MM-dd')
  };
}

function serializeSetoranRow_(row, userMap) {
  var santriId = String(row[COL_SETORAN.SANTRI_ID] || '').trim();
  var santriRow = userMap ? userMap[santriId] : null;
  return {
    setoranId: String(row[COL_SETORAN.SETORAN_ID] || '').trim(),
    tanggal: formatCellDate_(row[COL_SETORAN.TANGGAL], 'yyyy-MM-dd HH:mm'),
    santriId: santriId,
    namaSantri: String(row[COL_SETORAN.NAMA_SANTRI] || ''),
    santriNoWA: santriRow ? normalizePhone_(santriRow[COL_USERS.NO_WA]) : '',
    santriKelompok: santriRow ? String(santriRow[COL_USERS.KELOMPOK] || '-') : '-',
    pembimbingId: String(row[COL_SETORAN.PEMBIMBING_ID] || '-').trim(),
    jenisSetoran: String(row[COL_SETORAN.JENIS_SETORAN] || ''),
    metode: String(row[COL_SETORAN.METODE] || ''),
    juz: Number(row[COL_SETORAN.JUZ]) || 0,
    surah: String(row[COL_SETORAN.SURAH] || ''),
    ayatAwal: Number(row[COL_SETORAN.AYAT_AWAL]) || 0,
    ayatAkhir: Number(row[COL_SETORAN.AYAT_AKHIR]) || 0,
    audioUrl: String(row[COL_SETORAN.AUDIO_URL] || '-'),
    catatanSantri: String(row[COL_SETORAN.CATATAN_SANTRI] || ''),
    statusVerifikasi: String(row[COL_SETORAN.STATUS_VERIFIKASI] || 'Menunggu Konfirmasi'),
    nilai: row[COL_SETORAN.NILAI] === '' || row[COL_SETORAN.NILAI] === null ? '' : Number(row[COL_SETORAN.NILAI]),
    catatanUstadz: String(row[COL_SETORAN.CATATAN_USTADZ] || ''),
    waktuVerifikasi: formatCellDate_(row[COL_SETORAN.WAKTU_VERIFIKASI], 'yyyy-MM-dd HH:mm')
  };
}

function serializeMutabaahRow_(row) {
  return {
    mutabaahId: String(row[COL_MUTABAAH.MUTABAAH_ID] || '').trim(),
    tanggal: formatCellDate_(row[COL_MUTABAAH.TANGGAL], 'yyyy-MM-dd'),
    santriId: String(row[COL_MUTABAAH.SANTRI_ID] || '').trim(),
    namaSantri: String(row[COL_MUTABAAH.NAMA_SANTRI] || ''),
    shalat5Waktu: String(row[COL_MUTABAAH.SHALAT_5_WAKTU] || 'Tidak'),
    shalatDhuha: String(row[COL_MUTABAAH.SHALAT_DHUHA] || 'Tidak'),
    qiyamulLail: String(row[COL_MUTABAAH.QIYAMUL_LAIL] || 'Tidak'),
    tilawahHalaman: Number(row[COL_MUTABAAH.TILAWAH_HALAMAN]) || 0,
    dzikirPagiPetang: String(row[COL_MUTABAAH.DZIKIR_PAGI_PETANG] || 'Tidak'),
    puasaSunnah: String(row[COL_MUTABAAH.PUASA_SUNNAH] || 'Tidak'),
    catatan: String(row[COL_MUTABAAH.CATATAN] || '')
  };
}

function serializeMateriRow_(row) {
  return {
    materiId: String(row[COL_MATERI.MATERI_ID] || '').trim(),
    tanggal: formatCellDate_(row[COL_MATERI.TANGGAL], 'yyyy-MM-dd'),
    judul: String(row[COL_MATERI.JUDUL] || ''),
    kategori: String(row[COL_MATERI.KATEGORI] || 'Tajwid'),
    deskripsi: String(row[COL_MATERI.DESKRIPSI] || ''),
    linkYouTube: String(row[COL_MATERI.LINK_YOUTUBE] || '-'),
    fileDriveUrl: String(row[COL_MATERI.FILE_DRIVE_URL] || '-'),
    pembuatNama: String(row[COL_MATERI.PEMBUAT_NAMA] || '')
  };
}

function filterSetoranBySantri_(setoranRows, santriId) {
  var out = [];
  for (var i = 0; i < setoranRows.length; i++) {
    if (String(setoranRows[i][COL_SETORAN.SANTRI_ID] || '').trim() === santriId) {
      out.push(setoranRows[i]);
    }
  }
  return out;
}

function filterMutabaahBySantri_(mutabaahRows, santriId) {
  var out = [];
  for (var i = 0; i < mutabaahRows.length; i++) {
    if (String(mutabaahRows[i][COL_MUTABAAH.SANTRI_ID] || '').trim() === santriId) {
      out.push(mutabaahRows[i]);
    }
  }
  return out;
}

function findTodayMutabaah_(ownMutabaahRows, todayStr) {
  for (var i = ownMutabaahRows.length - 1; i >= 0; i--) {
    var d = formatCellDate_(ownMutabaahRows[i][COL_MUTABAAH.TANGGAL], 'yyyy-MM-dd');
    if (d === todayStr) {
      return serializeMutabaahRow_(ownMutabaahRows[i]);
    }
  }
  return null;
}

/**
 * Menghitung progres hafalan 30 Juz & 114 Surah dari akumulasi ayat unik berstatus Lulus.
 */
function computeSantriProgress_(santriSetoranRows) {
  var lulusIntervals = {};
  var hasActiveOrPending = {};
  var totalLulusSetoran = 0;

  for (var i = 0; i < santriSetoranRows.length; i++) {
    var r = santriSetoranRows[i];
    var sName = String(r[COL_SETORAN.SURAH] || '').trim();
    var status = String(r[COL_SETORAN.STATUS_VERIFIKASI] || '').trim();
    var info = findSurahByName_(sName);
    if (!info) {
      continue;
    }

    var surahNo = info[0];
    var maxAyah = info[2];

    if (status === 'Lulus') {
      totalLulusSetoran++;
      var a1 = Math.max(1, Math.min(maxAyah, Number(r[COL_SETORAN.AYAT_AWAL]) || 1));
      var a2 = Math.max(a1, Math.min(maxAyah, Number(r[COL_SETORAN.AYAT_AKHIR]) || a1));
      if (!lulusIntervals[surahNo]) {
        lulusIntervals[surahNo] = [];
      }
      lulusIntervals[surahNo].push([a1, a2]);
    } else if (status === 'Menunggu Konfirmasi' || status === 'Perlu Perbaikan' || status === 'Ulangi') {
      hasActiveOrPending[surahNo] = true;
    }
  }

  var totalLulusAyahs = 0;
  var countHijau = 0;
  var countKuning = 0;
  var countAbu = 0;
  var surahStates = {};

  for (var j = 0; j < SURAH_CATALOG.length; j++) {
    var cat = SURAH_CATALOG[j];
    var num = cat[0];
    var totalAyah = cat[2];
    var mergedCount = countMergedIntervalAyahs_(lulusIntervals[num] || []);
    totalLulusAyahs += mergedCount;

    var state = 'Abu-abu';
    if (mergedCount >= totalAyah) {
      state = 'Hijau';
      countHijau++;
    } else if (mergedCount > 0 || hasActiveOrPending[num]) {
      state = 'Kuning';
      countKuning++;
    } else {
      countAbu++;
    }

    surahStates[num] = {
      status: state,
      lulusAyahs: mergedCount,
      totalAyahs: totalAyah
    };
  }

  var percentTotal = Math.round((totalLulusAyahs / TOTAL_QURAN_AYAHS) * 1000) / 10;

  return {
    totalLulusAyahs: totalLulusAyahs,
    totalQuranAyahs: TOTAL_QURAN_AYAHS,
    percentTotal: percentTotal,
    totalLulusSetoran: totalLulusSetoran,
    countHijau: countHijau,
    countKuning: countKuning,
    countAbu: countAbu,
    surahStates: surahStates
  };
}

function countMergedIntervalAyahs_(intervals) {
  if (!intervals || intervals.length === 0) {
    return 0;
  }
  var sorted = intervals.slice().sort(function (a, b) {
    return a[0] - b[0];
  });
  var merged = [sorted[0].slice()];
  for (var i = 1; i < sorted.length; i++) {
    var last = merged[merged.length - 1];
    var curr = sorted[i];
    if (curr[0] <= last[1] + 1) {
      if (curr[1] > last[1]) {
        last[1] = curr[1];
      }
    } else {
      merged.push(curr.slice());
    }
  }
  var sum = 0;
  for (var k = 0; k < merged.length; k++) {
    sum += (merged[k][1] - merged[k][0] + 1);
  }
  return sum;
}

function computeDashboardStats_(usersRows, setoranRows, userMap) {
  var santriAktif = 0;
  var santriNonAktif = 0;
  var antreanVerifikasi = 0;
  var lastSetoranBySantri = {};

  for (var s = 0; s < setoranRows.length; s++) {
    var sr = setoranRows[s];
    if (String(sr[COL_SETORAN.STATUS_VERIFIKASI] || '').trim() === 'Menunggu Konfirmasi') {
      antreanVerifikasi++;
    }
    var sid = String(sr[COL_SETORAN.SANTRI_ID] || '').trim();
    var tglStr = formatCellDate_(sr[COL_SETORAN.TANGGAL], 'yyyy-MM-dd');
    if (sid && tglStr) {
      if (!lastSetoranBySantri[sid] || tglStr > lastSetoranBySantri[sid]) {
        lastSetoranBySantri[sid] = tglStr;
      }
    }
  }

  var nowMs = new Date().getTime();
  var warningList = [];

  for (var i = 0; i < usersRows.length; i++) {
    var u = usersRows[i];
    if (String(u[COL_USERS.ROLE] || '').trim().toLowerCase() !== 'santri') {
      continue;
    }
    var status = String(u[COL_USERS.STATUS] || 'Aktif').trim();
    if (status === 'Aktif') {
      santriAktif++;
      var uid = String(u[COL_USERS.USER_ID] || '').trim();
      var lastDateStr = lastSetoranBySantri[uid] || formatCellDate_(u[COL_USERS.TANGGAL_DAFTAR], 'yyyy-MM-dd');
      var daysGap = diffDaysFromToday_(lastDateStr, nowMs);
      if (daysGap > 7) {
        warningList.push({
          userId: uid,
          namaLengkap: String(u[COL_USERS.NAMA_LENGKAP] || ''),
          noWA: normalizePhone_(u[COL_USERS.NO_WA]),
          kelompok: String(u[COL_USERS.KELOMPOK] || '-'),
          lastSetoran: lastSetoranBySantri[uid] || 'Belum pernah',
          hariTidakSetor: daysGap
        });
      }
    } else {
      santriNonAktif++;
    }
  }

  warningList.sort(function (a, b) {
    return b.hariTidakSetor - a.hariTidakSetor;
  });

  return {
    santriAktif: santriAktif,
    santriNonAktif: santriNonAktif,
    antreanVerifikasi: antreanVerifikasi,
    warningCount: warningList.length,
    warningList: warningList
  };
}

function paginateSetoran_(rows, opts, userMap) {
  var q = String(opts.search || '').trim().toLowerCase();
  var filtered = [];

  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var metode = String(r[COL_SETORAN.METODE] || '');
    var status = String(r[COL_SETORAN.STATUS_VERIFIKASI] || '');

    if (opts.metode !== 'Semua' && metode !== opts.metode) {
      continue;
    }
    if (opts.status !== 'Semua' && status !== opts.status) {
      continue;
    }
    if (q) {
      var hay = (
        String(r[COL_SETORAN.SETORAN_ID] || '') + ' ' +
        String(r[COL_SETORAN.NAMA_SANTRI] || '') + ' ' +
        String(r[COL_SETORAN.SURAH] || '') + ' ' +
        String(r[COL_SETORAN.CATATAN_SANTRI] || '')
      ).toLowerCase();
      if (hay.indexOf(q) === -1) {
        continue;
      }
    }
    filtered.push(serializeSetoranRow_(r, userMap));
  }

  return buildPagedResult_(filtered, opts.page, opts.limit);
}

function paginateMutabaah_(rows, opts) {
  var ordered = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    ordered.push(serializeMutabaahRow_(rows[i]));
  }
  return buildPagedResult_(ordered, opts.page, opts.limit);
}

function paginateMateri_(rows, opts) {
  var q = String(opts.search || '').trim().toLowerCase();
  var filtered = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var kat = String(r[COL_MATERI.KATEGORI] || '');
    if (opts.kategori !== 'Semua' && kat !== opts.kategori) {
      continue;
    }
    if (q) {
      var hay = (
        String(r[COL_MATERI.JUDUL] || '') + ' ' +
        String(r[COL_MATERI.DESKRIPSI] || '') + ' ' +
        String(r[COL_MATERI.PEMBUAT_NAMA] || '')
      ).toLowerCase();
      if (hay.indexOf(q) === -1) {
        continue;
      }
    }
    filtered.push(serializeMateriRow_(r));
  }
  return buildPagedResult_(filtered, opts.page, opts.limit);
}

function paginateSantri_(usersRows, opts, userMap) {
  var q = String(opts.search || '').trim().toLowerCase();
  var filtered = [];

  for (var i = 0; i < usersRows.length; i++) {
    var u = usersRows[i];
    var role = String(u[COL_USERS.ROLE] || '').trim().toLowerCase();
    if (role !== 'santri') {
      continue;
    }

    var status = String(u[COL_USERS.STATUS] || 'Aktif').trim();
    var kategori = String(u[COL_USERS.KATEGORI] || '-').trim();
    var kelompok = String(u[COL_USERS.KELOMPOK] || '-').trim();

    if (opts.status !== 'Semua' && status !== opts.status) {
      continue;
    }
    if (opts.kategori !== 'Semua' && kategori !== opts.kategori) {
      continue;
    }
    if (opts.kelompok !== 'Semua' && kelompok !== opts.kelompok) {
      continue;
    }
    if (q) {
      var hay = (
        String(u[COL_USERS.NAMA_LENGKAP] || '') + ' ' +
        String(u[COL_USERS.NO_WA] || '') + ' ' +
        kelompok + ' ' +
        kategori
      ).toLowerCase();
      if (hay.indexOf(q) === -1) {
        continue;
      }
    }

    filtered.push(serializeUserProfile_(u, userMap));
  }

  return buildPagedResult_(filtered, opts.page, opts.limit);
}

function extractSantriFilterMeta_(usersRows) {
  var karyawanKelompok = {};
  var umumKelompok = {};
  var ustadzList = [];

  for (var i = 0; i < usersRows.length; i++) {
    var u = usersRows[i];
    var role = String(u[COL_USERS.ROLE] || '').trim().toLowerCase();
    var status = String(u[COL_USERS.STATUS] || 'Aktif').trim();

    if ((role === 'ustadz' || role === 'admin') && status === 'Aktif') {
      ustadzList.push({
        userId: String(u[COL_USERS.USER_ID] || '').trim(),
        namaLengkap: String(u[COL_USERS.NAMA_LENGKAP] || '')
      });
    }

    if (role === 'santri') {
      var kat = String(u[COL_USERS.KATEGORI] || '').trim();
      var kel = String(u[COL_USERS.KELOMPOK] || '').trim();
      if (kel && kel !== '-') {
        if (kat === 'Karyawan') {
          karyawanKelompok[kel] = true;
        } else if (kat === 'Umum') {
          umumKelompok[kel] = true;
        }
      }
    }
  }

  return {
    karyawanKelompok: Object.keys(karyawanKelompok).sort(),
    umumKelompok: Object.keys(umumKelompok).sort(),
    ustadzList: ustadzList
  };
}

function buildSimpleSantriOptions_(usersRows) {
  var list = [];
  for (var i = 0; i < usersRows.length; i++) {
    var u = usersRows[i];
    if (String(u[COL_USERS.ROLE] || '').trim().toLowerCase() === 'santri' &&
        String(u[COL_USERS.STATUS] || '').trim() === 'Aktif') {
      list.push({
        userId: String(u[COL_USERS.USER_ID] || '').trim(),
        namaLengkap: String(u[COL_USERS.NAMA_LENGKAP] || ''),
        kelompok: String(u[COL_USERS.KELOMPOK] || '-')
      });
    }
  }
  return list;
}

function buildPagedResult_(items, page, limit) {
  var total = items.length;
  var totalPages = Math.max(1, Math.ceil(total / limit));
  var safePage = Math.max(1, Math.min(page, totalPages));
  var start = (safePage - 1) * limit;
  var sliced = items.slice(start, start + limit);

  return {
    items: sliced,
    pagination: {
      page: safePage,
      limit: limit,
      total: total,
      totalPages: totalPages,
      hasMore: safePage < totalPages
    }
  };
}

function generateNextId_(sheet, colIndex, prefix) {
  var ym = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMM');
  var patternPrefix = prefix + '-' + ym + '-';
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;

  if (lastRow > 1) {
    var colValues = sheet.getRange(2, colIndex + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < colValues.length; i++) {
      var val = String(colValues[i][0] || '').trim();
      if (val.indexOf(patternPrefix) === 0) {
        var suffix = val.substring(patternPrefix.length);
        var num = parseInt(suffix, 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }
  }

  var nextNum = maxSeq + 1;
  var padded = ('000' + nextNum).slice(-3);
  if (nextNum > 999) {
    padded = String(nextNum);
  }
  return patternPrefix + padded;
}

function saveBase64ToDrive_(ss, configKey, rootName, subName, base64Input, mimeType, fileName, isAudio) {
  var rawB64 = String(base64Input || '').trim();
  var commaIdx = rawB64.indexOf(',');
  if (commaIdx !== -1) {
    var header = rawB64.substring(0, commaIdx);
    var mimeMatch = header.match(/data:([^;]+);base64/i);
    if (mimeMatch && mimeMatch[1]) {
      mimeType = mimeMatch[1];
    }
    rawB64 = rawB64.substring(commaIdx + 1);
  }

  var decodedBytes = Utilities.base64Decode(rawB64);
  if (decodedBytes.length > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 8 MB.');
  }

  var folderId = getOrEnsureConfigFolderId_(ss, configKey, rootName, subName);
  var folder = DriveApp.getFolderById(folderId);
  var blob = Utilities.newBlob(decodedBytes, mimeType || 'application/octet-stream', fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  if (isAudio) {
    return 'https://drive.google.com/uc?export=download&id=' + file.getId();
  }
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

function getOrEnsureConfigFolderId_(ss, configKey, rootName, subName) {
  var konfigSheet = ss.getSheetByName(SHEET_NAMES.KONFIG);
  if (konfigSheet && konfigSheet.getLastRow() > 1) {
    var rows = konfigSheet.getRange(2, 1, konfigSheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][COL_KONFIG.KEY] || '').trim() === configKey) {
        var candidateId = String(rows[i][COL_KONFIG.VALUE] || '').trim();
        if (candidateId) {
          try {
            var folder = DriveApp.getFolderById(candidateId);
            if (folder && !folder.isTrashed()) {
              return candidateId;
            }
          } catch (e) {}
        }
      }
    }
  }

  // Fallback jika folder belum ada di Konfigurasi
  var rootFolder;
  var rootIter = DriveApp.getFoldersByName(rootName);
  rootFolder = rootIter.hasNext() ? rootIter.next() : DriveApp.createFolder(rootName);

  var subIter = rootFolder.getFoldersByName(subName);
  var subFolder = subIter.hasNext() ? subIter.next() : rootFolder.createFolder(subName);

  if (konfigSheet) {
    konfigSheet.appendRow([configKey, subFolder.getId()]);
  }
  return subFolder.getId();
}

function findSurahByName_(name) {
  var target = String(name || '').trim().toLowerCase();
  for (var i = 0; i < SURAH_CATALOG.length; i++) {
    if (SURAH_CATALOG[i][1].toLowerCase() === target) {
      return SURAH_CATALOG[i];
    }
  }
  return null;
}

function normalizePhone_(raw) {
  var digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) {
    return '';
  }
  if (digits.indexOf('0') === 0) {
    return '62' + digits.substring(1);
  }
  if (digits.indexOf('8') === 0) {
    return '62' + digits;
  }
  return digits;
}

function sanitizeText_(val, maxLen) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (maxLen && s.length > maxLen) {
    s = s.substring(0, maxLen);
  }
  // Cegah formula injection pada cell spreadsheet
  if (s && (s.charAt(0) === '=' || s.charAt(0) === '+')) {
    s = "'" + s;
  }
  return s;
}

function sanitizeUrl_(val) {
  var s = String(val || '').trim();
  if (!s || s === '-') {
    return '';
  }
  if (/^https?:\/\//i.test(s)) {
    return s;
  }
  return '';
}

function sanitizeFileName_(name) {
  return String(name || 'dokumen.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function guessExtension_(mimeType, origName, fallback) {
  if (origName && origName.indexOf('.') !== -1) {
    var ext = origName.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ext) return ext;
  }
  var m = String(mimeType || '').toLowerCase();
  if (m.indexOf('webm') !== -1) return 'webm';
  if (m.indexOf('ogg') !== -1) return 'ogg';
  if (m.indexOf('mpeg') !== -1 || m.indexOf('mp3') !== -1) return 'mp3';
  if (m.indexOf('wav') !== -1) return 'wav';
  if (m.indexOf('mp4') !== -1 || m.indexOf('aac') !== -1) return 'm4a';
  return fallback || 'm4a';
}

function formatCellDate_(val, pattern) {
  if (val === null || val === undefined || val === '') {
    return '';
  }
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, APP_TIMEZONE, pattern);
  }
  return String(val).trim();
}

function diffDaysFromToday_(dateStr, nowMs) {
  if (!dateStr || dateStr.length < 10) {
    return 0;
  }
  var parts = dateStr.substring(0, 10).split('-');
  if (parts.length !== 3) {
    return 0;
  }
  var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(dt.getTime())) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - dt.getTime()) / (24 * 60 * 60 * 1000)));
}

function clampInt_(val, minVal, maxVal, defaultVal) {
  var n = parseInt(val, 10);
  if (isNaN(n)) {
    return defaultVal;
  }
  return Math.max(minVal, Math.min(maxVal, n));
}
