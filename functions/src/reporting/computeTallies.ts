import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

export const computeAndPublishTallies = onCall<{ eventId: string; publish?: boolean }>(
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
    }
    const db = admin.firestore();
    const actorSnap = await db.doc(`users/${request.auth.uid}`).get();
    const role = actorSnap.data()?.role;
    if (role !== 'super_admin' && role !== 'pimpinan') {
      throw new HttpsError('permission-denied', 'Hanya Super Admin atau Pimpinan yang berwenang.');
    }

    const { eventId, publish = false } = request.data || {};
    if (!eventId) {
      throw new HttpsError('invalid-argument', 'ID kegiatan diperlukan.');
    }

    const ballotsSnap = await db.collection('ballots').where('event_id', '==', eventId).get();
    const counts: Record<string, number> = {};
    let totalSelections = 0;

    ballotsSnap.forEach((docSnap) => {
      const selected: string[] = docSnap.data().selected_candidate_ids || [];
      selected.forEach((cid) => {
        counts[cid] = (counts[cid] || 0) + 1;
        totalSelections += 1;
      });
    });

    await db.doc(`event_tallies/${eventId}`).set({
      event_id: eventId,
      total_ballots: ballotsSnap.size,
      total_selections: totalSelections,
      candidate_counts: counts,
      is_published: Boolean(publish),
      published_at: FieldValue.serverTimestamp(),
      published_by: request.auth.uid,
    });

    return {
      eventId,
      totalBallots: ballotsSnap.size,
      totalSelections,
      candidateCounts: counts,
    };
  }
);
