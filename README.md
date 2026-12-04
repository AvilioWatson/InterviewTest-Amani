# InterviewTest-Amani

Dashboard lokal untuk mencocokkan mutasi bank dengan persetujuan operasional PT Nusantara Niaga Sejahtera.

## Menjalankan proyek

Gunakan Node.js 24. Dashboard siap dijalankan dari clone baru dengan 50 transaksi dan 50 pesan dari `data_sintetis/`. Jika kedua berkas soal tersedia di folder `internship_challenge/` dengan nama `2. Mutasi_Bank_Minggu3.csv` dan `3. Pesan_Operasional.txt`, dashboard menggunakan pasangan berkas soal. Folder `internship_challenge/` diabaikan oleh Git.

~~~powershell
npm install
npm run dev
~~~

Buka http://127.0.0.1:3000. Untuk dataset lain, buka formulir dan unggah atau tempel CSV serta log. Gunakan header CSV dan format blok `[MSG-01 | tanggal dan kanal]` seperti data soal.

## Pengujian dan ekspor

~~~powershell
npm test
npm run reconcile
~~~

Tes utama berjalan dengan data sintetis. Tes khusus data soal dijalankan jika kedua berkas soal tersedia. Ekspor memakai pasangan data yang sama dengan dashboard dan ditulis ke `output/reconciliation_result.json`. Ambang SOP berada di `src/config/sop_config.json`. Untuk demo perubahan aturan, ubah `transferTolerance` dari 6500 ke 6000 dan muat ulang data. `TRX-SYN-011` pada data sintetis atau `TRX-004` pada data soal akan menjadi ANOMALI. Kembalikan nilainya ke 6500 seusai demo.

## Interpretasi bukti

Engine membaca log berformat soal dengan aturan deterministik. Pengajuan yang meminta persetujuan baru dihitung sebagai persetujuan pengirim ketika ada pernyataan setuju yang eksplisit. MSG-10 pada data soal dianggap memuat bukti Kepala Cabang dan RM karena keduanya disebut secara eksplisit oleh Kepala Cabang. Keputusan tahan atau tolak memblokir pembayaran. Jika pesan persetujuan memuat beberapa invoice, beberapa nominal, atau nominal yang tidak terbaca, transaksi terkait ditandai untuk ditinjau Finance. Hasil menyertakan ID pesan dan alasan tinjauan. Kategori risiko pada laporan menunjukkan nilai mutasi yang perlu ditinjau. Selisih pembayaran di atas batas toleransi dicatat sebagai angka terpisah.

Untuk bukti persetujuan, tulis cabang setelah jabatan Kepala Cabang, misalnya `Kepcab JKT (Dian)`, dan cantumkan tanggal `YYYY-MM-DD` di header pesan. Jika cabang RM atau CFO dicantumkan, cabang tersebut harus cocok dengan transaksi. CSV hanya memuat tanggal transfer, sehingga persetujuan pada hari yang sama atau pesan tanpa tanggal yang dapat dibaca perlu ditinjau Finance bila bukti tersebut dibutuhkan untuk memenuhi SOP. Persetujuan setelah tanggal transfer tidak dihitung.
