# Spesifikasi Keamanan Firestore — Pendaftaran Calon Penguji UKIN-UKPPPG

## 1. Invarian Data Utama
1. **Kontrol Mekanisme Pendaftaran (`system_settings/app_config`)**:
   - Hanya `super_admin` yang dapat mengubah `registration_mode` (`terbuka` | `undangan` | `kombinasi`) dan `registration_open`.
   - Pendaftaran mandiri (`registration_source == 'mandiri'`) hanya diizinkan saat `registration_open == true` dan `registration_mode in ['terbuka', 'kombinasi']`.
   - Pendaftaran undangan (`registration_source == 'undangan'`) mewajibkan referensi `invitation_id` valid pada `candidate_invitations` dengan `invited_email == request.auth.token.email` saat `registration_open == true` dan `registration_mode in ['undangan', 'kombinasi']`.
2. **Isolasi Kepemilikan Pendaftar (`candidates` & `candidate_documents`)**:
   - Pendaftar (`calon_penguji`) hanya dapat membaca dan memperbarui data pendaftarannya sendiri (`applicant_uid == request.auth.uid`), atau mengklaim data undangan yang ditujukan ke email terverifikasinya (`invited_email == request.auth.token.email`).
   - Pendaftar TIDAK PERNAH dapat menetapkan sendiri status `memenuhi_syarat`, `dalam_pemeriksaan`, `tidak_memenuhi_syarat`, maupun mengubah `verification_notes` verifikator. Hanya `admin` / `super_admin` yang berwenang menetapkan kelayakan.
3. **Integritas Undangan (`candidate_invitations`)**:
   - Hanya `admin` / `super_admin` yang dapat menerbitkan, mengubah data undangan, atau mencabut (`revoked`) undangan.
   - Calon terundang hanya dapat melihat undangan yang ditujukan ke email terverifikasinya (`invited_email == request.auth.token.email`) dan hanya boleh melakukan transisi status `pending -> claimed -> completed` untuk UID dirinya sendiri (`claimed_by_uid == request.auth.uid`).
4. **Pembatasan Hak Akses (RBAC) & Isolasi PII**:
   - Self-signup ke `/users/{uid}` hanya diperbolehkan dengan `role == 'calon_penguji'`. Pengguna tidak pernah dapat menaikkan role dirinya sendiri menjadi `admin`, `pimpinan`, atau `super_admin`.
   - Daftar seluruh `/users` dan `/candidate_invitations` dilarang dibaca oleh pendaftar umum (`allow list` dibatasi ke kepemilikan atau admin/pimpinan).
   - `audit_logs` bersifat append-only (tidak dapat diubah atau dihapus).

## 2. Skenario Uji Penetrasi ("Dirty Dozen" Payloads)
1. **Self-Role Escalation**: Pendaftar baru menulis `/users/{uid}` dengan `role: "super_admin"` atau `"admin"`. -> Ditolak (`PERMISSION_DENIED`).
2. **Self-Approval Attack**: Calon penguji memperbarui dokumen `candidates/{id}` miliknya menjadi `eligibility_status: "memenuhi_syarat"`. -> Ditolak (`PERMISSION_DENIED`).
3. **Verifier Notes Tampering**: Calon penguji mencoba menghapus/mengubah `verification_notes` pada `candidates/{id}`. -> Ditolak oleh `affectedKeys().hasOnly(...)`.
4. **Mode Bypass (Mandiri Saat Mode Undangan)**: Pendaftar mencoba membuat `candidates/{id}` dengan `registration_source: "mandiri"` saat `registration_mode == "undangan"`. -> Ditolak.
5. **Closed Registration Attack**: Pendaftar mencoba membuat `candidates/{id}` saat `registration_open == false`. -> Ditolak.
6. **Invitation Hijacking**: Pengguna lain mencoba mengklaim `candidate_invitations/{invId}` milik email orang lain. -> Ditolak (`invited_email == request.auth.token.email`).
7. **Revoked Invitation Claim**: Pengguna mencoba mengklaim undangan berstatus `revoked`. -> Ditolak (`existing().status in ['pending', 'claimed']`).
8. **Auto-Approve Document Spoof**: Pendaftar mengunggah `candidate_documents/{docId}` dengan `verification_status: "disetujui"`. -> Ditolak (`incoming().verification_status == 'menunggu'`).
9. **Other Applicant Document Upload**: Pendaftar mengunggah dokumen ke `candidate_id` milik orang lain. -> Ditolak (`get(.../candidates/...).data.applicant_uid == request.auth.uid`).
10. **PII Harvesting**: Calon penguji mencoba melakukan `list` pada `/users` atau `/candidate_invitations` tanpa filter kepemilikan. -> Ditolak.
11. **Unverified Email Spoof**: Akun dengan `email_verified: false` mencoba mendaftar atau mengklaim undangan. -> Ditolak oleh `request.auth.token.email_verified == true`.
12. **Audit Log Erasure / Client Timestamp Forgery**: Mengubah `audit_logs` atau mengirim `created_at` palsu. -> Ditolak (`created_at == request.time`).
