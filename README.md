# InterviewTest-Amani

Dashboard lokal untuk membantu Finance PT Nusantara Niaga Sejahtera mencocokkan mutasi bank dengan bukti persetujuan dari WhatsApp dan email. Engine TypeScript menilai transaksi berdasarkan SOP-FIN-04 dan mencatat alasan untuk setiap anomali.

## Menjalankan aplikasi

Gunakan Node.js 24. Dari folder proyek, jalankan:

```powershell
npm ci
npm run dev
```

Buka [http://127.0.0.1:3000](http://127.0.0.1:3000). Saat kedua berkas soal tersedia, aplikasi memakai data soal. Paket submission dapat langsung dijalankan dengan pasangan data sintetis bawaan.

| Sumber | Lokasi | Hasil pada konfigurasi bawaan |
|---|---|---|
| Data soal | `internship_challenge/2. Mutasi_Bank_Minggu3.csv` dan `internship_challenge/3. Pesan_Operasional.txt` | 12 mutasi, Rp59.756.500, 4 valid dan 8 anomali |
| Data sintetis | `data_sintetis/` | 50 mutasi, Rp207.660.008, 35 valid dan 15 anomali |

Untuk memakai data lain, pilih **Unggah atau tempel data** dan masukkan kedua input. CSV memakai header berikut:

```csv
trx_id,tanggal,cabang,no_invoice,penerima,kategori,nominal,tipe_rekening
```

Log memakai blok seperti `[MSG-01 | 2026-11-15 14:10 | Email Internal]`. Untuk bukti Kepala Cabang, cantumkan cabang setelah jabatan, misalnya `Kepcab JKT (Dian)`.

## Alur demo

1. Tunjukkan total mutasi dan rincian per cabang. Filter **Anomali** untuk memeriksa transaksi bermasalah.
2. Klik baris anomali. Detail menampilkan alasan, pesan yang menyebut invoice, dan draf tindak lanjut untuk WhatsApp atau email. Isi pesan yang memicu peringatan keamanan disembunyikan.
3. Ubah `transferTolerance` di `src/config/sop_config.json` dari `6500` ke `6000`. Saat menjalankan `npm run dev`, tunggu kompilasi lalu klik **Data contoh** untuk memproses ulang.
4. Periksa `TRX-004` pada data soal atau `TRX-SYN-011` pada data sintetis. Selisih Rp6.500 berubah status dari `VALID` menjadi `ANOMALI`, sementara total mutasi tetap sama. Kembalikan nilai konfigurasi ke `6500` setelah demo.

## Tes, ekspor, dan struktur

```powershell
npm test
npm run build
npm run reconcile
```

Tes utama dapat berjalan tanpa data soal. Tes khusus data soal dijalankan jika kedua berkasnya tersedia. `npm run reconcile` memproses dataset bawaan yang sama dengan dashboard dan menulis hasil terbaru ke `output/reconciliation_result.json`. Paket submission menyertakan hasil rekonsiliasi data soal yang sudah dibersihkan.

| Lokasi | Isi |
|---|---|
| `src/app/` | Dashboard dan API rekonsiliasi |
| `src/lib/reconciliation/` | Parser, engine deterministik, pemilihan dataset, dan ekspor |
| `src/config/sop_config.json` | Ambang otorisasi, selisih transfer, jamuan, dan rekening tujuan |
| `tests/` | Tes engine dan API |
| `output/` | Hasil rekonsiliasi JSON |
| `data_sintetis/` | Pasangan input untuk menjalankan demo tanpa berkas soal |
| `NOTES.md` | Ringkasan CFO, keamanan produksi, dan catatan penggunaan AI |

## Interpretasi bukti

Pengajuan membutuhkan persetujuan eksplisit dari penyetuju yang relevan. Pada data soal, `MSG-10` dihitung sebagai bukti Kepala Cabang dan RM karena Kepala Cabang menyebut keduanya sudah setuju. Keputusan tahan atau tolak memblokir pembayaran. Pesan dengan beberapa invoice, beberapa nominal, atau nominal yang tidak terbaca ditandai untuk tinjauan Finance. Hasil menyertakan ID pesan dan alasan tinjauan.

Jika cabang RM atau CFO dicantumkan, cabangnya harus cocok dengan transaksi. CSV hanya memuat tanggal transfer, sehingga persetujuan pada hari yang sama atau tanpa tanggal yang dapat dibaca perlu ditinjau Finance jika bukti itu dibutuhkan untuk memenuhi SOP. Persetujuan setelah tanggal transfer tidak dihitung.
