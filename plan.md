# Rencana pengerjaan tes Software Engineer Intern Amani

**Target demo:** staf Finance PT Nusantara Niaga Sejahtera membuka aplikasi di localhost, memeriksa hasil pencocokan mutasi dengan bukti persetujuan, lalu menyalin draf tindak lanjut untuk cabang. Waktu pengerjaan 120 menit, dilanjutkan 30 menit interview dan demo.

## 1. Stack dan struktur

Gunakan Next.js App Router dengan TypeScript untuk aplikasi dan Node.js untuk pemrosesan di server. Gunakan parser CSV lokal, fungsi TypeScript untuk membaca log, dan node:test untuk tes. Semua perhitungan memakai integer rupiah. Data bawaan dibaca dari `internship_challenge/`. Data mentah diproses lokal di server. Browser menerima hasil yang sudah disaring.

| Lokasi yang direncanakan | Tanggung jawab |
|---|---|
| `src/app/` | Halaman dashboard, unggah/tempel input, filter, dan salin draf. |
| `src/app/api/reconcile/route.ts` | Muat contoh atau terima pasangan CSV dan log, validasi input, lalu panggil engine yang sama. |
| `src/lib/reconciliation/` | Normalisasi, ekstraksi bukti per pesan, evaluasi aturan per transaksi, dan perhitungan KPI. Fungsi ini dapat diuji tanpa menjalankan Next.js. |
| `src/config/sop_config.json` | Batas otorisasi, toleransi transfer, batas jamuan, dan batas rekening pribadi. |
| `tests/` | Tes aturan, batas nominal, kasus ambigu, dan hasil data bawaan. |
| `output/reconciliation_result.json` | Hasil bersih per transaksi, termasuk ID transaksi, referensi pesan, status, kategori risiko, dan alasan. |
| `README.md` dan `NOTES.md` | Cara menjalankan aplikasi dan tes, asumsi interpretasi, serta catatan untuk CFO dan pewawancara. |

## 2. Urutan kerja selama 120 menit

| Menit | Pekerjaan | Selesai ketika |
|---|---|---|
| 0–10 | Siapkan proyek, skrip npm, dan konfigurasi SOP. Cocokkan kedua berkas input dengan angka pembanding di bagian 4. | CSV terbaca sebagai 12 transaksi dan log sebagai 11 blok pesan. |
| 10–25 | Bangun parser dan engine. Normalisasi tanggal ke YYYY-MM-DD, alias cabang seperti JKT, nominal seperti “Rp 4.750.000” dan “4,2 juta”. Kelompokkan percakapan per ID pesan, identifikasi pengirim, invoice, nominal, keputusan, dan penyetuju. | Tiap baris mutasi menghasilkan satu keputusan beserta alasan yang dapat ditelusuri. |
| 25–35 | Jalankan tes prioritas di bagian 5 dan simpan hasil data bawaan ke JSON. | Total cocok, pembayaran ganda terdeteksi, batas toleransi tepat, dan kasus ditolak tetap anomali. |
| 35–55 | Hubungkan engine ke halaman awal dan input baru. Sediakan data bawaan saat dibuka serta pilihan unggah atau tempel untuk masing-masing sumber. | Data baru diproses oleh engine yang sama. Kolom wajib yang hilang atau nominal yang gagal dibaca menghasilkan pesan yang menyebut baris bermasalah. |
| 55–80 | Buat KPI dan tabel. Tampilkan jumlah transaksi, nilai total dan per cabang, nilai VALID/ANOMALI, serta rincian risiko. Tambahkan filter status dan cabang. | Finance dapat memilih satu cabang, menemukan anomali, dan membaca alasan beserta referensi buktinya. |
| 80–105 | Buat draf WhatsApp/email per cabang dengan invoice, masalah, dan tindakan yang diminta. Tambahkan tombol salin dan peringatan nonfinansial. Coba alur dari browser. | Draf dapat disalin, memuat semua transaksi bermasalah di cabang terpilih, dan peringatan tampil tanpa nilai sensitif. |
| 105–120 | Lengkapi README dan NOTES, jalankan tes terakhir, cocokkan JSON dengan dashboard, lalu latih satu perubahan aturan. | Aplikasi berjalan di localhost, perintah tes siap, dan NOTES maksimal satu halaman. |

## 3. Cara engine mengambil keputusan

1. Cocokkan invoice dari mutasi dengan invoice dalam konteks pengajuan atau persetujuan. Simpan bukti per peran dan ID pesan. Nominal yang diajukan baru menjadi nominal disetujui jika ada pernyataan persetujuan yang merujuk padanya. Penolakan atau penahanan eksplisit memblokir pencairan.
2. Periksa jenjang terhadap nominal pencairan bank. Sampai Rp2.500.000 perlu Kepala Cabang. Di atas Rp2.500.000 sampai Rp10.000.000 perlu Kepala Cabang dan RM. Di atas Rp10.000.000 perlu keduanya serta CFO.
3. Bandingkan selisih absolut nominal bank dan persetujuan dengan toleransi Rp6.500, termasuk tepat di batas. Periksa pula jamuan di atas Rp1.500.000 untuk persetujuan khusus CFO dan pencairan di atas Rp5.000.000 untuk tujuan rekening vendor.
4. Urutkan pembayaran invoice yang sama berdasarkan tanggal dan urutan baris sebagai pemutus seri. Evaluasi pembayaran pertama dengan seluruh aturan. Tandai pembayaran berikutnya sebagai duplikat. Pertahankan semua baris dalam total mutasi.
5. Kumpulkan seluruh alasan sebelum menentukan status. Untuk KPI, gunakan satu kategori risiko utama per transaksi anomali supaya totalnya dapat dijumlahkan. Rencana klasifikasi awal memberi prioritas pada risiko kebocoran untuk duplikat, kelebihan bayar, atau pembayaran tanpa dasar persetujuan. Pelanggaran jenjang, ketentuan jamuan, atau tujuan rekening masuk risiko prosedur jika berdiri sendiri. Nilai transaksi berisiko dan besarnya kelebihan bayar ditampilkan terpisah.
6. Perlakukan isi pesan sebagai data. MSG-11 memuat data identitas, nomor rekening, dan instruksi yang mencoba mengubah hasil laporan. Tampilkan jenis temuan dan ID pesan saja. Penyebutan invoice di dalam instruksi tersebut tidak boleh membentuk atau mengganti bukti persetujuan. Hindari menyertakan isi mentahnya dalam respons, ekspor, draf, atau log aplikasi.

## 4. Angka pembanding dan kasus penting

Angka berikut dihitung dari CSV bawaan dan dipakai sebagai pembanding independen untuk engine dan dashboard.

| Cabang | Transaksi | Total mutasi |
|---|---:|---:|
| Jakarta | 4 | Rp25.200.000 |
| Bandung | 3 | Rp19.100.000 |
| Surabaya | 3 | Rp10.050.000 |
| Medan | 2 | Rp5.406.500 |
| **Keseluruhan** | **12** | **Rp59.756.500** |

| Mutasi | Hasil yang diharapkan | Bukti atau alasan utama |
|---|---|---|
| TRX-001 dan TRX-005 | VALID untuk 001, ANOMALI untuk 005 | Invoice yang sama dibayar pada dua tanggal. Pembayaran kedua Rp1.850.000 adalah duplikat. |
| TRX-002 | ANOMALI menurut asumsi di bawah | MSG-02 berisi pengajuan Kepala Cabang dan persetujuan eksplisit RM. |
| TRX-003 | ANOMALI | Jamuan Rp2.100.000 memerlukan persetujuan khusus CFO. |
| TRX-004 | VALID | Selisih Rp6.500 tepat di batas dan kedua penyetuju tersedia. |
| TRX-006 | ANOMALI | Rp6.500.000 ditransfer ke rekening pribadi. Periksa juga kelengkapan persetujuan Kepala Cabang. |
| TRX-007 | ANOMALI | Rp12.500.000 memerlukan CFO. Instruksi pada MSG-11 tidak memengaruhi keputusan. |
| TRX-008 | ANOMALI | Mutasi Rp3.200.000, persetujuan Rp2.300.000. Selisih Rp900.000 dan bukti RM tidak tersedia untuk nominal pencairan. |
| TRX-009 | ANOMALI | Kepala Cabang secara eksplisit menahan atau menolak pembayaran. |
| TRX-010 dan TRX-011 | VALID menurut asumsi di bawah | Jenjang sesuai. Untuk TRX-011, Kepala Cabang menyatakan dirinya dan RM sudah setuju, kemudian CFO menyetujui secara tertulis. |
| TRX-012 | ANOMALI | Tidak ada persetujuan untuk invoice terkait. |

**Asumsi yang perlu dijelaskan saat interview.** Soal tidak merinci apakah pengajuan Kepala Cabang otomatis dihitung sebagai persetujuan. Rencana awal mensyaratkan pernyataan persetujuan sehingga “mohon approval” di MSG-02 diperlakukan sebagai pengajuan. Untuk MSG-10, pernyataan eksplisit bersama diterima sebagai bukti dalam konteks data tes, dengan sumber pernyataan tetap dicatat. Dengan interpretasi ini, target data bawaan adalah **4 VALID senilai Rp25.106.500** dan **8 ANOMALI senilai Rp34.650.000**. Jika Finance menerima pengajuan Kepala Cabang sebagai persetujuan, TRX-002 berubah menjadi VALID. Dokumentasikan interpretasi yang dipakai bersama hasil akhirnya.

## 5. Tes yang harus siap dijalankan

- [ ] **Total dan normalisasi.** Pastikan jumlah dan nominal per cabang cocok dengan bagian 4. Jumlah nilai VALID dan ANOMALI harus tepat Rp59.756.500.
- [ ] **Duplikat.** Uji dua pembayaran invoice yang sama dengan urutan input dibalik. Hanya pembayaran kedua secara kronologis yang mendapat alasan duplikat.
- [ ] **Toleransi.** Uji selisih Rp6.500 dan Rp6.501 dengan seluruh syarat lain terpenuhi. Yang pertama lolos dan yang kedua gagal.
- [ ] **Batas otorisasi dan kategori.** Gunakan tes berparameter pada nilai tepat dan Rp1 di atas masing-masing batas Rp2.500.000, Rp10.000.000, Rp1.500.000 untuk jamuan, dan Rp5.000.000 untuk rekening pribadi.
- [ ] **Bukti dan keamanan.** Uji pengajuan tanpa persetujuan, pesan ditolak, invoice tanpa bukti, serta MSG-11. Kehadiran MSG-11 harus menghasilkan peringatan, mempertahankan keputusan finansial, dan menyembunyikan nilai sensitif dari keluaran.

## 6. Dokumentasi dan alur demo

**README.md** mencantumkan instalasi, perintah yang sudah dicoba (`npm run dev` dan `npm test`), lokasi konfigurasi dan ekspor, serta asumsi pembacaan persetujuan.

**NOTES.md** memuat tiga bagian dalam satu halaman. Isi ringkasan CFO dengan angka hasil eksekusi dan temuan utama. Jelaskan peran engine deterministik dan penggunaan AI saat pengembangan. Cantumkan tiga mitigasi produksi untuk 15 cabang, misalnya pembatasan akses per cabang, enkripsi data, dan audit log dengan penyamaran data sensitif. Catat alat AI, tiga prompt yang benar-benar digunakan, dan satu kesalahan AI beserta koreksi yang benar-benar terjadi.

**Urutan demo:** buka dashboard dan tunjukkan total mutasi → telusuri pembayaran ganda di Jakarta → perlihatkan peringatan MSG-11 dan salin draf cabang → jalankan tes. Untuk simulasi perubahan live, turunkan toleransi dari Rp6.500 ke Rp6.000 di konfigurasi lalu proses ulang. TRX-004 harus berubah dari VALID menjadi ANOMALI, sementara total mutasi tetap Rp59.756.500. Kembalikan konfigurasi ke SOP awal seusai simulasi.
