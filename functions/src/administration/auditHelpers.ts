import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

export const recordAdministrativeAudit = onCall<{
  action: string;
  targetType: string;
  targetId: string;
  description: string;
}>(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
  }
  const db = admin.firestore();
  const logId = db.collection('audit_logs').doc().id;
  await db.doc(`audit_logs/${logId}`).set({
    log_id: logId,
    actor_uid: request.auth.uid,
    action: request.data.action,
    target_type: request.data.targetType,
    target_id: request.data.targetId,
    timestamp: FieldValue.serverTimestamp(),
    description: request.data.description,
  });
  return { logId };
});
