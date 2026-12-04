# Catatan teknis dan penggunaan AI

## Ringkasan untuk CFO

Dari 12 transaksi senilai Rp59.756.500, 4 valid (Rp25.106.500) dan 8 anomali (Rp34.650.000). Temuan mencakup pembayaran duplikat Rp1.850.000, selisih lebih bayar Rp900.000, transfer Rp6.500.000 ke rekening pribadi, dan persetujuan yang kurang, ditolak, atau tidak tersedia. TRX-004 lolos dengan selisih tepat Rp6.500. MSG-11 memuat data identitas dan nomor rekening serta instruksi untuk mengubah laporan. Dashboard menampilkan jenis temuan dan ID pesan.

## Arsitektur dan keamanan produksi

Next.js menerima input dan menampilkan hasil. Fungsi TypeScript membaca, mencocokkan, dan mengevaluasi bukti di server. Keputusan dan hitungan berasal dari aturan SOP deterministik. ChatGPT/Codex membantu perencanaan, kode, dan pengujian selama pengembangan. Untuk 15 cabang, batasi akses berdasarkan peran dan cabang, enkripsi data saat dikirim dan disimpan, lalu gunakan audit log dengan nilai sensitif disamarkan.

## AI Usage Log

Instruksi kunci kepada ChatGPT/Codex mencakup membaca PDF dan membuat konteks, menyusun `plan.md` untuk Node.js dan Next.js, lalu memperbarui konteks dan mengerjakan tahapannya di clone `InterviewTest-Amani`. Versi awal parser salah membaca “saya sudah setujui” di MSG-06 sehingga menganggap Kepala Cabang belum menyetujui TRX-007. Pola diperbaiki dan tes memastikan CFO menjadi satu-satunya persetujuan yang kurang untuk transaksi tersebut.
