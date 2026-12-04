# InterviewTest-Amani

Dashboard lokal untuk mencocokkan mutasi bank dengan persetujuan operasional PT Nusantara Niaga Sejahtera.

## Menjalankan proyek

Gunakan Node.js 24. Letakkan dua berkas input soal di folder `internship_challenge/` dengan nama `2. Mutasi_Bank_Minggu3.csv` dan `3. Pesan_Operasional.txt`. Folder data diabaikan oleh Git.

~~~powershell
npm install
npm run dev
~~~

Buka http://127.0.0.1:3000. Dashboard memuat data soal saat pertama dibuka. Untuk dataset lain, buka formulir dan unggah atau tempel CSV serta log. Gunakan header CSV dan format blok `[MSG-01 | tanggal dan kanal]` seperti data soal.

## Pengujian dan ekspor

~~~powershell
npm test
npm run reconcile
~~~

Kedua perintah memakai Node.js dan berkas input lokal. Ekspor ditulis ke `output/reconciliation_result.json`. Ambang SOP berada di `src/config/sop_config.json`. Untuk demo perubahan aturan, ubah `transferTolerance` dari 6500 ke 6000 dan muat ulang data. TRX-004 akan menjadi ANOMALI. Kembalikan nilainya ke 6500 seusai demo.

## Interpretasi bukti

Engine membaca log berformat soal dengan aturan deterministik. Pengajuan yang meminta persetujuan baru dihitung sebagai persetujuan pengirim ketika ada pernyataan setuju yang eksplisit. MSG-10 dianggap memuat bukti Kepala Cabang dan RM karena keduanya disebut secara eksplisit oleh Kepala Cabang. Keputusan tahan atau tolak memblokir pembayaran. Bukti dengan referensi invoice atau nominal yang ambigu perlu diperiksa Finance. Kategori risiko pada laporan menunjukkan nilai mutasi yang perlu ditinjau. Selisih pembayaran di atas batas toleransi dicatat sebagai angka terpisah.

Untuk bukti persetujuan, tulis cabang setelah jabatan Kepala Cabang, misalnya `Kepcab JKT (Dian)`, dan cantumkan tanggal `YYYY-MM-DD` di header pesan. Jika cabang RM atau CFO dicantumkan, cabang tersebut harus cocok dengan transaksi. CSV hanya memuat tanggal transfer, sehingga persetujuan pada hari yang sama atau pesan tanpa tanggal yang dapat dibaca perlu ditinjau Finance bila bukti tersebut dibutuhkan untuk memenuhi SOP. Persetujuan setelah tanggal transfer tidak dihitung.
