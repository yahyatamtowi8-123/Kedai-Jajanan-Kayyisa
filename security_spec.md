# Security Specification — Kedai Jajanan Kayyisa

## 1. Data Invariants
1. **Produk (`/products/{productId}`)**: Hanya Admin terverifikasi yang dapat membuat, mengubah, atau menghapus produk. Harga dan HPP tidak boleh negatif.
2. **Pesanan (`/orders/{orderId}`)**: Pelanggan hanya dapat melihat daftar/dokumen pesanan miliknya sendiri (`customerUid == request.auth.uid`), tidak pernah membaca data alamat/WhatsApp pelanggan lain. Pelanggan tidak dapat membuat pesanan langsung berstatus `Selesai`.
3. **Pelanggan (`/customers/{customerId}`)**: Data PII (`phone`, `address`, `password`) hanya dapat dibaca/diubah oleh pemilik akun (`uid == request.auth.uid`) atau Admin. Pengguna biasa tidak dapat melakukan query massal seluruh akun pelanggan.
4. **Pengeluaran (`/expenses/{expenseId}`)**: Data internal keuangan hanya dapat diakses Admin.
5. **Klaim Reward (`/reward_claims/{claimId}`)**: Hanya Admin atau pemenang yang terverifikasi (`customerUid == request.auth.uid`) yang dapat membaca atau mencatat klaim; klaim wajib menyertakan kode voucher dan bulan yang valid.
6. **Peringkat Publik (`/leaderboard/{entryId}`)**: Hanya menyimpan nama pelanggan, jumlah order, total belanja, dan judul hadiah (tanpa nomor HP maupun alamat) agar aman dibaca publik di etalase.

## 2. Dirty Dozen Payloads (Must Be Rejected)
1. Shadow field injection on product create (`{ ..., isAdmin: true }`) -> rejected by `keys().hasOnly(...)`.
2. Unauthenticated write to `/products/prod-1` -> rejected by `isAdmin()`.
3. Non-admin reading `/customers` collection (`list`) -> rejected unless `resource.data.uid == request.auth.uid`.
4. Customer creating an order with `status: "Selesai"` -> rejected by status check on customer create.
5. Customer spoofing `customerUid` of another user on order create -> rejected by `incoming().customerUid == request.auth.uid`.
6. Oversized document ID (`id` > 128 chars or invalid chars) -> rejected by `isValidId()`.
7. Negative product price (`price: -5000`) -> rejected by `price >= 0`.
8. Unverified email claiming admin access (`email_verified: false`) -> rejected by `request.auth.token.email_verified == true`.
9. Non-admin deleting an order -> rejected by `isAdmin()`.
10. Non-admin reading `/expenses` -> rejected by `isAdmin()`.
11. Customer updating order status to `Selesai` -> rejected by `isAdmin()`.
12. Shadow field or missing required field on `/reward_claims` -> rejected by `isValidRewardClaim()`.
