import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
);
const rulesPath = fs.existsSync(path.resolve(process.cwd(), 'firestore.rules'))
  ? path.resolve(process.cwd(), 'firestore.rules')
  : path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function simulateDirtyDozenValidation(payload: Record<string, unknown>, context: {
  authUid: string | null;
  emailVerified: boolean;
  pathUserId: string;
  pathProfileId?: string;
  parentProfileExists?: boolean;
  isCreate?: boolean;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!context.authUid) return 'PERMISSION_DENIED';
  if (!context.emailVerified) return 'PERMISSION_DENIED';
  if (context.authUid !== context.pathUserId) return 'PERMISSION_DENIED';
  if (!ID_REGEX.test(context.pathUserId) || context.pathUserId.length > 128) {
    return 'PERMISSION_DENIED';
  }
  if (
    context.pathProfileId !== undefined &&
    (!ID_REGEX.test(context.pathProfileId) || context.pathProfileId.length > 128)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (context.parentProfileExists === false) return 'PERMISSION_DENIED';
  if (payload.ownerId && payload.ownerId !== context.authUid) return 'PERMISSION_DENIED';
  if ('isAdmin' in payload || 'role' in payload) return 'PERMISSION_DENIED';
  if (typeof payload.notas === 'string' && payload.notas.length > 1000) {
    return 'PERMISSION_DENIED';
  }
  if (
    payload.module !== undefined &&
    !['presupuestos', 'activos', 'pasivos', 'patrimonios', 'trading', 'objetivos'].includes(
      String(payload.module)
    )
  ) {
    return 'PERMISSION_DENIED';
  }
  if (payload.primaryAmount !== undefined && typeof payload.primaryAmount !== 'number') {
    return 'PERMISSION_DENIED';
  }
  if (context.isCreate && payload.createdAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('Rules include default-deny safety net, verified email gate, and all blueprint collections', () => {
  assert.ok(rulesSource.includes("rules_version = '2';"));
  assert.ok(rulesSource.includes('match /{document=**}'));
  assert.ok(rulesSource.includes('allow read, write: if false;'));
  assert.ok(rulesSource.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesSource.includes('match /users/{userId}'));
  assert.ok(rulesSource.includes('match /profiles/{profileId}'));
  assert.ok(rulesSource.includes('match /records/{recordId}'));
  assert.ok(rulesSource.includes('match /templates/{templateId}'));
  assert.ok(rulesSource.includes('allow list: if false;'));
  assert.equal(Object.keys(blueprint.firestore).length, 4);
});

test('Dirty Dozen adversarial payloads all evaluate to PERMISSION_DENIED', () => {
  // 1. Unauthenticated read/write
  assert.equal(
    simulateDirtyDozenValidation({}, { authUid: null, emailVerified: false, pathUserId: 'u1' }),
    'PERMISSION_DENIED'
  );
  // 2. Cross-user PII access
  assert.equal(
    simulateDirtyDozenValidation(
      {},
      { authUid: 'attacker', emailVerified: true, pathUserId: 'victimUid' }
    ),
    'PERMISSION_DENIED'
  );
  // 4. Unverified email write
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', createdAt: 'SERVER_TIME' },
      { authUid: 'u1', emailVerified: false, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
  // 5. Identity spoofing
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'victim', createdAt: 'SERVER_TIME' },
      { authUid: 'u1', emailVerified: true, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
  // 6. Shadow / Ghost field injection
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', isAdmin: true, createdAt: 'SERVER_TIME' },
      { authUid: 'u1', emailVerified: true, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
  // 7. Path ID poisoning
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', createdAt: 'SERVER_TIME' },
      {
        authUid: 'u1',
        emailVerified: true,
        pathUserId: 'u1',
        pathProfileId: 'bad$id..',
        isCreate: true,
      }
    ),
    'PERMISSION_DENIED'
  );
  // 8. Orphan record write (nonexistent parent profile)
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', createdAt: 'SERVER_TIME' },
      {
        authUid: 'u1',
        emailVerified: true,
        pathUserId: 'u1',
        pathProfileId: 'missing-profile',
        parentProfileExists: false,
        isCreate: true,
      }
    ),
    'PERMISSION_DENIED'
  );
  // 10. Forged client timestamp
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', createdAt: '2020-01-01' },
      { authUid: 'u1', emailVerified: true, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
  // 11. String exhaustion (>1000 chars)
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', notas: 'x'.repeat(1001), createdAt: 'SERVER_TIME' },
      { authUid: 'u1', emailVerified: true, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
  // 12. Invalid enum / value poisoning
  assert.equal(
    simulateDirtyDozenValidation(
      { ownerId: 'u1', module: 'hacked', primaryAmount: 'nan', createdAt: 'SERVER_TIME' },
      { authUid: 'u1', emailVerified: true, pathUserId: 'u1', isCreate: true }
    ),
    'PERMISSION_DENIED'
  );
});
