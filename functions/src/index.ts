import * as admin from 'firebase-admin';

admin.initializeApp();

export { submitRecommendationBallot } from './voting/submitBallot';
export { computeAndPublishTallies } from './reporting/computeTallies';
export { syncUserRoleClaims } from './authentication/onUserRoleSync';
export { recordAdministrativeAudit } from './administration/auditHelpers';
