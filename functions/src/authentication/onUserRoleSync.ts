import * as admin from 'firebase-admin';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

export const syncUserRoleClaims = onDocumentWritten('users/{uid}', async (event) => {
  const uid = event.params.uid;
  const afterData = event.data?.after?.data();
  if (!afterData) {
    await admin.auth().setCustomUserClaims(uid, { role: null, active: false });
    return;
  }
  await admin.auth().setCustomUserClaims(uid, {
    role: afterData.role || 'pemilih',
    active: Boolean(afterData.is_active),
  });
});
