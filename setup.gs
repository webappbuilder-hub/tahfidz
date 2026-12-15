/**
 * ============================================================================
 * RUMAH TAHFIDZ - GOOGLE APPS SCRIPT DATABASE & DRIVE SETUP (setup.gs)
 * ============================================================================
 * Arsitektur: Safe Migration (Idempoten & Non-Destruktif)
 * - Tidak menghapus/membersihkan sheet yang sudah berisi data pengguna.
 * - Menambahkan kolom baru di sisi paling kanan jika skema diperbarui.
 * - Mengisi data awal (dummy) hanya jika sheet dalam kondisi kosong.
 * - Membuat struktur folder Google Drive: Rumah_Tahfidz_Drive/{Audio_Setoran, Materi_Belajar}.
 * ============================================================================
 */

var SETUP_CONFIG = {
  ROOT_FOLDER_NAME: 'Rumah_Tahfidz_Drive',
  AUDIO_FOLDER_NAME: 'Audio_Setoran',
  MATERI_FOLDER_NAME: 'Materi_Belajar',
  HEADER_BG: '#065F46',
  HEADER_FG: '#FFFFFF',
  TIMEZONE: 'Asia/Jakarta'
};

var SCHEMA_DEFINITIONS = {
  Users: [
    'UserID',
    'NamaLengkap',
    'NoWA',
    'PIN',
    'Role',
    'Status',
    'Kategori',
    'Kelompok',
    'PembimbingID',
    'TanggalDaftar'
  ],
  SetoranHafalan: [
    'SetoranID',
    'Tanggal',
    'SantriID',
    'NamaSantri',
    'PembimbingID',
    'JenisSetoran',
    'Metode',
    'Juz',
    'Surah',
    'AyatAwal',
    'AyatAkhir',
    'AudioURL',
    'CatatanSantri',
    'StatusVerifikasi',
    'Nilai',
    'CatatanUstadz',
    'WaktuVerifikasi'
  ],
  MutabaahYaumiyah: [
    'MutabaahID',
    'Tanggal',
    'SantriID',
    'NamaSantri',
    'Shalat5Waktu',
    'ShalatDhuha',
    'QiyamulLail',
    'TilawahHalaman',
    'DzikirPagiPetang',
    'PuasaSunnah',
    'Catatan'
  ],
  MateriBelajar: [
    'MateriID',
    'Tanggal',
    'Judul',
    'Kategori',
    'Deskripsi',
    'LinkYouTube',
    'FileDriveURL',
    'PembuatNama'
  ],
  Konfigurasi: [
    'Key',
    'Value'
  ]
};

/**
 * Fungsi utama yang dijalankan Admin satu kali (atau saat pembaruan skema).
 * Aman dijalankan berulang kali (Safe Migration).
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet aktif tidak ditemukan. Pastikan script terikat ke Google Sheets.');
  }

  var sheetResults = {};
  var sheetNames = Object.keys(SCHEMA_DEFINITIONS);

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = SCHEMA_DEFINITIONS[name];
    sheetResults[name] = ensureSheetSafe_(ss, name, headers);
  }

  // Format kolom NoWA & PIN sebagai teks agar angka 0 di depan tidak hilang
  formatUsersTextColumns_(sheetResults.Users.sheet);

  // Setup folder Google Drive dan simpan ID ke sheet Konfigurasi
  var folderIds = setupDriveFolders_(sheetResults.Konfigurasi.sheet);

  // Isi data awal hanya jika masing-masing sheet masih kosong (baris data = 0)
  seedInitialDataIfEmpty_(sheetResults);

  // Pastikan seluruh penulisan batch tersinkron sebelum merapikan kolom
  SpreadsheetApp.flush();

  // Rapikan lebar kolom secara batch dan aman
  autoResizeAllSheets_(sheetResults);

  var summary = {
    status: 'success',
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    folders: folderIds,
    seeded: {
      Users: sheetResults.Users.seeded,
      SetoranHafalan: sheetResults.SetoranHafalan.seeded,
      MutabaahYaumiyah: sheetResults.MutabaahYaumiyah.seeded,
      MateriBelajar: sheetResults.MateriBelajar.seeded
    }
  };

  Logger.log('Setup Rumah Tahfidz selesai: ' + JSON.stringify(summary));
  return summary;
}

/**
 * Memastikan sheet tersedia dengan header lengkap tanpa menghapus data lama.
 */
function ensureSheetSafe_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  var isNewlyCreated = false;

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    isNewlyCreated = true;
  }

  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();

  if (lastRow === 0 || lastCol === 0) {
    var headerRange = sheet.getRange(1, 1, 1, expectedHeaders.length);
    headerRange.setValues([expectedHeaders]);
    styleHeaderRange_(headerRange);
    sheet.setFrozenRows(1);
    return { sheet: sheet, isNewOrEmpty: true, seeded: false };
  }

  // Sheet sudah memiliki header: cek apakah ada kolom baru yang perlu ditambahkan di kanan
  var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var normalizedMap = {};
  for (var i = 0; i < existingHeaders.length; i++) {
    var key = String(existingHeaders[i] || '').trim().toLowerCase();
    if (key) {
      normalizedMap[key] = true;
    }
  }

  var missingHeaders = [];
  for (var j = 0; j < expectedHeaders.length; j++) {
    var expected = expectedHeaders[j];
    if (!normalizedMap[expected.toLowerCase()]) {
      missingHeaders.push(expected);
    }
  }

  if (missingHeaders.length > 0) {
    var startCol = lastCol + 1;
    var appendRange = sheet.getRange(1, startCol, 1, missingHeaders.length);
    appendRange.setValues([missingHeaders]);
    styleHeaderRange_(appendRange);
  }

  // Pastikan baris header utama tetap terformat rapi
  styleHeaderRange_(sheet.getRange(1, 1, 1, Math.max(lastCol, expectedHeaders.length)));
  sheet.setFrozenRows(1);

  return {
    sheet: sheet,
    isNewOrEmpty: (isNewlyCreated || sheet.getLastRow() <= 1),
    seeded: false
  };
}

/**
 * Menerapkan gaya visual header standar (#065F46 teks putih tebal).
 */
function styleHeaderRange_(range) {
  range
    .setBackground(SETUP_CONFIG.HEADER_BG)
    .setFontColor(SETUP_CONFIG.HEADER_FG)
    .setFontWeight('bold')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
}

/**
 * Mengatur kolom NoWA (C) dan PIN (D) pada Users sebagai plain text.
 */
function formatUsersTextColumns_(usersSheet) {
  var maxRows = usersSheet.getMaxRows();
  if (maxRows > 1) {
    usersSheet.getRange(2, 3, maxRows - 1, 2).setNumberFormat('@');
  }
}

/**
 * Membuat atau mengambil folder Google Drive dan menyimpannya ke Konfigurasi.
 */
function setupDriveFolders_(konfigSheet) {
  var configMap = readConfigMap_(konfigSheet);

  var rootFolder = resolveOrCreateFolder_(null, configMap.FolderRootID, SETUP_CONFIG.ROOT_FOLDER_NAME);
  var audioFolder = resolveOrCreateFolder_(rootFolder, configMap.FolderAudioID, SETUP_CONFIG.AUDIO_FOLDER_NAME);
  var materiFolder = resolveOrCreateFolder_(rootFolder, configMap.FolderMateriID, SETUP_CONFIG.MATERI_FOLDER_NAME);

  var folderIds = {
    FolderRootID: rootFolder.getId(),
    FolderAudioID: audioFolder.getId(),
    FolderMateriID: materiFolder.getId()
  };

  upsertConfigValue_(konfigSheet, 'FolderRootID', folderIds.FolderRootID);
  upsertConfigValue_(konfigSheet, 'FolderAudioID', folderIds.FolderAudioID);
  upsertConfigValue_(konfigSheet, 'FolderMateriID', folderIds.FolderMateriID);

  return folderIds;
}

/**
 * Mencari folder via ID tersimpan, lalu via nama, atau membuat baru jika belum ada.
 */
function resolveOrCreateFolder_(parentFolder, savedId, folderName) {
  if (savedId) {
    try {
      var byId = DriveApp.getFolderById(savedId);
      if (byId && !byId.isTrashed()) {
        return byId;
      }
    } catch (e) {
      // Lanjutkan pencarian berdasarkan nama
    }
  }

  var iterator = parentFolder
    ? parentFolder.getFoldersByName(folderName)
    : DriveApp.getFoldersByName(folderName);

  while (iterator.hasNext()) {
    var existing = iterator.next();
    if (!existing.isTrashed()) {
      return existing;
    }
  }

  return parentFolder
    ? parentFolder.createFolder(folderName)
    : DriveApp.createFolder(folderName);
}

/**
 * Membaca map key-value dari sheet Konfigurasi berbasis indeks kolom (0 dan 1).
 */
function readConfigMap_(konfigSheet) {
  var lastRow = konfigSheet.getLastRow();
  var map = {};
  if (lastRow <= 1) {
    return map;
  }
  var values = konfigSheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < values.length; i++) {
    var k = String(values[i][0] || '').trim();
    var v = String(values[i][1] || '').trim();
    if (k) {
      map[k] = v;
    }
  }
  return map;
}

/**
 * Memperbarui atau menambah pasangan Key-Value pada sheet Konfigurasi.
 */
function upsertConfigValue_(konfigSheet, key, value) {
  var lastRow = konfigSheet.getLastRow();
  if (lastRow > 1) {
    var values = konfigSheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === key) {
        konfigSheet.getRange(i + 2, 2).setValue(value);
        return;
      }
    }
  }
  konfigSheet.appendRow([key, value]);
}

/**
 * Mengisi data contoh awal yang realistis HANYA jika masing-masing sheet masih kosong.
 */
function seedInitialDataIfEmpty_(sheetResults) {
  var now = new Date();
  var ym = Utilities.formatDate(now, SETUP_CONFIG.TIMEZONE, 'yyyyMM');
  var today = Utilities.formatDate(now, SETUP_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  var dateMinus2 = formatDateOffset_(now, -2, 'yyyy-MM-dd');
  var dateMinus5 = formatDateOffset_(now, -5, 'yyyy-MM-dd');
  var dateMinus9 = formatDateOffset_(now, -9, 'yyyy-MM-dd');

  var adminId = 'USR-' + ym + '-001';
  var ustadz1Id = 'USR-' + ym + '-002';
  var ustadz2Id = 'USR-' + ym + '-003';
  var santri1Id = 'USR-' + ym + '-004';
  var santri2Id = 'USR-' + ym + '-005';
  var santri3Id = 'USR-' + ym + '-006';
  var santri4Id = 'USR-' + ym + '-007';

  // 1. Seed Users (1 Admin, 2 Ustaz/Ustazah, 4 Santri lintas Unit Kerja & Domisili)
  if (sheetResults.Users.sheet.getLastRow() <= 1) {
    var usersRows = [
      [adminId, 'Admin Rumah Tahfidz', '628111000001', '123456', 'admin', 'Aktif', '-', 'Manajemen Pusat', '-', today],
      [ustadz1Id, 'Ustadz Ahmad Fauzi', '6281234567801', '123456', 'ustadz', 'Aktif', 'Karyawan', 'Pembimbing Ikhwan', '-', today],
      [ustadz2Id, 'Ustadzah Siti Aisyah', '6281234567802', '123456', 'ustadz', 'Aktif', 'Umum', 'Pembimbing Akhwat', '-', today],
      [santri1Id, 'Muhammad Ridwan', '6285611112201', '123456', 'santri', 'Aktif', 'Karyawan', 'Unit Keperawatan', ustadz1Id, today],
      [santri2Id, 'Fatimah Az-Zahra', '6285611112202', '123456', 'santri', 'Aktif', 'Karyawan', 'Unit Administrasi', ustadz2Id, today],
      [santri3Id, 'Abdullah Pratama', '6285611112203', '123456', 'santri', 'Aktif', 'Umum', 'RT 12 Bumi Trimulyo', ustadz1Id, today],
      [santri4Id, 'Khadijah Nuraini', '6285611112204', '123456', 'santri', 'Non-Aktif', 'Umum', 'Dusun Kembangsongo', ustadz2Id, today]
    ];
    sheetResults.Users.sheet.getRange(2, 1, usersRows.length, usersRows[0].length).setValues(usersRows);
    sheetResults.Users.sheet.getRange(2, 3, usersRows.length, 2).setNumberFormat('@');
    sheetResults.Users.seeded = true;
  }

  // 2. Seed SetoranHafalan
  if (sheetResults.SetoranHafalan.sheet.getLastRow() <= 1) {
    var setoranRows = [
      [
        'STR-' + ym + '-001',
        dateMinus5 + ' 07:45',
        santri1Id,
        'Muhammad Ridwan',
        ustadz1Id,
        'Ziyadah',
        'Tatap Muka',
        1,
        'Al-Fatihah',
        1,
        7,
        '-',
        'Setoran pembuka halaqah pekan ini',
        'Lulus',
        95,
        'Makhraj jelas dan mad thabi-i terjaga.',
        dateMinus5 + ' 08:15'
      ],
      [
        'STR-' + ym + '-002',
        dateMinus2 + ' 19:30',
        santri1Id,
        'Muhammad Ridwan',
        ustadz1Id,
        'Ziyadah',
        'Video Call',
        30,
        "An-Naba'",
        1,
        20,
        '-',
        'Mohon koreksi bacaan ikhfa di ayat 14',
        'Lulus',
        90,
        'Lancar, tingkatkan kestabilan tempo ghunnah.',
        dateMinus2 + ' 20:05'
      ],
      [
        'STR-' + ym + '-003',
        today + ' 06:20',
        santri1Id,
        'Muhammad Ridwan',
        ustadz1Id,
        'Ziyadah',
        'Rekaman Suara',
        30,
        "An-Naba'",
        21,
        40,
        '-',
        'Lanjutan surah An-Naba ayat 21-40',
        'Menunggu Konfirmasi',
        '',
        '',
        ''
      ],
      [
        'STR-' + ym + '-004',
        dateMinus2 + ' 16:10',
        santri2Id,
        'Fatimah Az-Zahra',
        ustadz2Id,
        'Murojaah',
        'Tatap Muka',
        30,
        'Al-Ikhlas',
        1,
        4,
        '-',
        'Murojaah surah pendek',
        'Lulus',
        96,
        'Sangat baik dan qalqalah tepat.',
        dateMinus2 + ' 16:30'
      ],
      [
        'STR-' + ym + '-005',
        dateMinus9 + ' 20:00',
        santri3Id,
        'Abdullah Pratama',
        ustadz1Id,
        'Ziyadah',
        'Video Call',
        30,
        "An-Nazi'at",
        1,
        15,
        '-',
        'Setoran awal juz 30',
        'Perlu Perbaikan',
        78,
        'Perhatikan panjang mad wajib muttashil di ayat 11.',
        dateMinus9 + ' 20:30'
      ]
    ];
    sheetResults.SetoranHafalan.sheet.getRange(2, 1, setoranRows.length, setoranRows[0].length).setValues(setoranRows);
    sheetResults.SetoranHafalan.seeded = true;
  }

  // 3. Seed MutabaahYaumiyah
  if (sheetResults.MutabaahYaumiyah.sheet.getLastRow() <= 1) {
    var mutabaahRows = [
      ['MTB-' + ym + '-001', dateMinus2, santri1Id, 'Muhammad Ridwan', 'Ya', 'Ya', 'Tidak', 4, 'Ya', 'Tidak', 'Alhamdulillah istiqomah ba-da subuh'],
      ['MTB-' + ym + '-002', today, santri1Id, 'Muhammad Ridwan', 'Ya', 'Ya', 'Ya', 6, 'Ya', 'Tidak', 'Target 6 halaman hari ini tercapai'],
      ['MTB-' + ym + '-003', today, santri2Id, 'Fatimah Az-Zahra', 'Ya', 'Ya', 'Tidak', 5, 'Ya', 'Ya', 'Puasa sunnah Senin-Kamis'],
      ['MTB-' + ym + '-004', dateMinus5, santri3Id, 'Abdullah Pratama', 'Ya', 'Tidak', 'Tidak', 2, 'Ya', 'Tidak', 'Sibuk lembur, tetap sempatkan 2 halaman']
    ];
    sheetResults.MutabaahYaumiyah.sheet.getRange(2, 1, mutabaahRows.length, mutabaahRows[0].length).setValues(mutabaahRows);
    sheetResults.MutabaahYaumiyah.seeded = true;
  }

  // 4. Seed MateriBelajar
  if (sheetResults.MateriBelajar.sheet.getLastRow() <= 1) {
    var materiRows = [
      [
        'MTR-' + ym + '-001',
        dateMinus5,
        'Panduan Hukum Nun Sukun dan Tanwin',
        'Tajwid',
        'Ringkasan 4 hukum utama: Idzhar Halqi (jelas), Idgham (lebur), Iqlab (berubah ke mim), dan Ikhfa Haqiqi (samar disertai dengung 2 harakat). Latih perlahan pada Juz 30 sebelum setoran.',
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        '-',
        'Ustadz Ahmad Fauzi'
      ],
      [
        'MTR-' + ym + '-002',
        dateMinus2,
        'Praktek Makharijul Huruf Tenggorokan (Al-Halq)',
        'Tahsin',
        'Penjelasan letak keluarnya 6 huruf tenggorokan: Hamzah & Ha besar (pangkal), Ain & Ha kecil (tengah), Ghain & Kha (ujung tenggorokan). Hindari tertukarnya suara Ha kecil dan Ha besar saat membaca Al-Fatihah.',
        '-',
        '-',
        'Ustadzah Siti Aisyah'
      ],
      [
        'MTR-' + ym + '-003',
        today,
        'Kiat Menjaga Hafalan di Tengah Kesibukan Kerja',
        'Motivasi',
        'Gunakan prinsip 15 menit ba-da Subuh untuk Ziyadah dan 10 menit sebelum tidur untuk Murojaah. Sedikit tetapi rutin setiap hari jauh lebih kokoh daripada banyak namun terputus.',
        '-',
        '-',
        'Admin Rumah Tahfidz'
      ]
    ];
    sheetResults.MateriBelajar.sheet.getRange(2, 1, materiRows.length, materiRows[0].length).setValues(materiRows);
    sheetResults.MateriBelajar.seeded = true;
  }
}

function formatDateOffset_(baseDate, offsetDays, pattern) {
  var d = new Date(baseDate.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  return Utilities.formatDate(d, SETUP_CONFIG.TIMEZONE, pattern);
}

function autoResizeAllSheets_(sheetResults) {
  var keys = Object.keys(sheetResults);
  for (var i = 0; i < keys.length; i++) {
    try {
      var sh = sheetResults[keys[i]].sheet;
      var cols = sh.getLastColumn();
      if (cols > 0) {
        sh.autoResizeColumns(1, cols);
      }
    } catch (e) {
      Logger.log('Peringatan autoResize pada sheet ' + keys[i] + ': ' + e.message);
    }
  }
}
