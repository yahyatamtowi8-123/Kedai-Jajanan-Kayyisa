# Security Specification — Kedai Jajanan Kayyisa

## 1. Data Invariants
1. **Produk (`/products/{productId}`)**: Wajib memiliki struktur field valid (`hasAll` + `hasOnly`), ID alfanumerik aman (`isValidId`), harga & HPP non-negatif, serta `createdAt` immutable pada pembaruan.
2. **Pesanan (`/orders/{orderId}`)**: Wajib memenuhi enum status, tipe pesanan, metode pembayaran, minimal 1 item, nominal non-negatif, dan `createdAt` immutable.
3. **Pelanggan (`/customers/{customerId}`)**: Wajib memvalidasi nama, alamat, panjang nomor HP, serta batasan panjang string dan ukuran avatar maksimal 150KB untuk sinkronisasi otomatis lintas perangkat dan Netlify tanpa harus login Google ulang.
4. **Pengeluaran (`/expenses/{expenseId}`)**: Nominal non-negatif, format tanggal `YYYY-MM-DD`, dan daftar key terkunci.
5. **Klaim Reward (`/reward_claims/{claimId}`)**: Wajib menyertakan kode voucher, bulan `YYYY-MM`, peringkat, dan data pemenang yang valid.
6. **Peringkat Publik (`/leaderboard/{entryId}`)**: Hanya menyimpan ringkasan peringkat dan judul hadiah bebas alamat/nomor HP.
7. **Penanda Hapus (`/tombstones/{entityId}`)**: Menyimpan ID terhapus beserta timestamp agar data yang sudah dihapus tidak kembali muncul dari cache perangkat lain.
8. **Utas Chat (`/chat_threads/{threadId}`) & Pesan (`/chat_threads/{threadId}/messages/{messageId}`)**: Setiap pesan wajib terikat ke parent thread yang ada (`exists()`), memenuhi panjang teks 1–1000 karakter, enum `senderRole in ['customer', 'admin']`, opsi `messageType in ['text', 'voice']` beserta `audioDataUrl` bertipe `data:audio/...` maksimal 450KB & durasi 0–120 detik untuk voice note, serta field `id`, `threadId`, `senderRole`, dan `createdAt` bersifat immutable saat pembaruan (edit teks hanya diperbolehkan untuk pesan teks, bukan voice note; penghapusan utas oleh admin menghapus subkoleksi pesan dan dokumen induk).
9. **Pengaturan Nada Notifikasi (`/settings/store`)**: Map `notificationSettings` hanya mengizinkan field `orderToneEnabled`, `customerOrderToneEnabled`, `chatToneEnabled`, `toneVolume` (0.25–1), dan `defaultToneMode in ['default_mp3', 'gojek_synth']`.

## 2. Dirty Dozen Payloads (Must Be Rejected)
1. Shadow field injection on product create (`{ ..., isAdmin: true }`) -> rejected by `keys().hasOnly(...)`.
2. Oversized document ID (`id` > 128 chars or invalid chars) -> rejected by `isValidId()`.
3. Negative product price (`price: -5000`) -> rejected by `price >= 0`.
4. Order with empty `items: []` -> rejected by `items.size() >= 1`.
5. Order with invalid `status: "Free"` -> rejected by enum check.
6. Changing immutable `createdAt` during product/order/customer/chat_thread/message update -> rejected by `incoming().createdAt == existing().createdAt`.
7. Oversized avatar/logo base64 (> 150000 chars) -> rejected by `.size() <= 150000`.
8. Chat message created under non-existent parent `/chat_threads/{threadId}` -> rejected by `exists(...)`.
9. Chat message update mutating `senderRole`, `threadId`, `audioDataUrl`, empty `text: ""`, or text-editing a voice note -> rejected by immutability, `messageType == 'text'`, & size checks.
10. Voice note payload without `data:audio/` prefix or exceeding 450000 chars / 120 seconds -> rejected by `isValidChatMessage()`.
11. Invalid `notificationSettings.defaultToneMode: "unknown"` or `toneVolume: 5` -> rejected by `isValidStoreSettings()`.
12. Unrecognized category on product (`category: "Elektronik"`) -> rejected by enum check.
13. Tombstone document with extra field -> rejected by `isValidTombstone()`.
