import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

interface SubmitBallotPayload {
  eventId: string;
  selectedCandidateIds: string[];
}

/**
 * Cloud Function atomik untuk pengiriman rekomendasi calon penguji UKIN UKPPPG.
 * Memisahkan identitas pemilih (voter_participation) dari surat suara anonim (ballots).
 */
export const submitRecommendationBallot = onCall<SubmitBallotPayload>(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Autentikasi diperlukan untuk memberikan rekomendasi.');
  }

  const uid = request.auth.uid;
  const { eventId, selectedCandidateIds } = request.data || {};

  if (!eventId || !Array.isArray(selectedCandidateIds) || selectedCandidateIds.length === 0) {
    throw new HttpsError('invalid-argument', 'Pilihan calon penguji tidak boleh kosong.');
  }

  const uniqueIds = Array.from(new Set(selectedCandidateIds));
  const db = admin.firestore();
  const participationId = `${eventId}_${uid}`;
  const ballotId = db.collection('ballots').doc().id;
  const receiptId = `REC-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  await db.runTransaction(async (tx) => {
    const userSnap = await tx.get(db.doc(`users/${uid}`));
    if (!userSnap.exists || !userSnap.data()?.is_active) {
      throw new HttpsError('permission-denied', 'Akun pengguna tidak aktif.');
    }

    const eventSnap = await tx.get(db.doc(`voting_events/${eventId}`));
    if (!eventSnap.exists) {
      throw new HttpsError('not-found', 'Kegiatan voting tidak ditemukan.');
    }
    const eventData = eventSnap.data()!;
    if (eventData.status !== 'sedang_berlangsung') {
      throw new HttpsError('failed-precondition', 'Kegiatan voting tidak sedang berlangsung.');
    }
    if (uniqueIds.length > Number(eventData.max_selections || 1)) {
      throw new HttpsError('invalid-argument', 'Jumlah pilihan melebihi batas maksimal kegiatan.');
    }

    const voterRef = db.doc(`event_voters/${participationId}`);
    const voterSnap = await tx.get(voterRef);
    if (!voterSnap.exists || voterSnap.data()?.eligibility_status !== 'eligible') {
      throw new HttpsError('permission-denied', 'Pemilih tidak terdaftar dalam kegiatan ini.');
    }
    if (voterSnap.data()?.participation_status === 'sudah') {
      throw new HttpsError('already-exists', 'Anda sudah mengirimkan rekomendasi pada kegiatan ini.');
    }

    const partRef = db.doc(`voter_participation/${participationId}`);
    const partSnap = await tx.get(partRef);
    if (partSnap.exists) {
      throw new HttpsError('already-exists', 'Partisipasi telah tercatat sebelumnya.');
    }

    // Validasi setiap calon memenuhi syarat dan terdaftar dalam kegiatan
    for (const cid of uniqueIds) {
      const linkSnap = await tx.get(db.doc(`event_candidates/${eventId}_${cid}`));
      const candSnap = await tx.get(db.doc(`candidates/${cid}`));
      if (!linkSnap.exists || candSnap.data()?.eligibility_status !== 'memenuhi_syarat') {
        throw new HttpsError('invalid-argument', `Calon ${cid} tidak memenuhi syarat dalam kegiatan ini.`);
      }
    }

    tx.update(voterRef, { participation_status: 'sudah' });
    tx.set(partRef, {
      participation_id: participationId,
      event_id: eventId,
      voter_uid: uid,
      status: 'submitted',
      submitted_at: FieldValue.serverTimestamp(),
      receipt_id: receiptId,
    });

    // Koleksi ballots murni anonim tanpa identitas pemilih
    tx.set(db.doc(`ballots/${ballotId}`), {
      ballot_id: ballotId,
      event_id: eventId,
      selected_candidate_ids: uniqueIds,
      submitted_at: FieldValue.serverTimestamp(),
    });
  });

  // Catat audit log tanpa isi suara
  const logId = db.collection('audit_logs').doc().id;
  await db.doc(`audit_logs/${logId}`).set({
    log_id: logId,
    actor_uid: uid,
    action: 'KIRIM_PARTISIPASI',
    target_type: 'voter_participation',
    target_id: eventId,
    timestamp: FieldValue.serverTimestamp(),
    description: 'Pemilih menyelesaikan pengiriman rekomendasi (tanpa mencatat pilihan suara).',
  });

  return { receiptId, status: 'submitted' };
});
