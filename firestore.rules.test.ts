import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('All 22 collections and Stage 1-5 Red Team security invariants are enforced in firestore.rules', () => {
  // Core zero-trust invariants
  assert.match(rules, /allow read, write: if false;/, 'Global safety net must exist');
  assert.match(rules, /allow delete: if false;/, 'Hard deletes must be denied');
  assert.match(rules, /isValidId\(/, 'Path ID hardening must exist');
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/, 'Action-based update allowlists must exist');
  assert.match(rules, /isAssignedManagerForDoc\(/, 'Hierarchy-scoped ASM/RM checks must exist');
  assert.match(rules, /request\.auth\.token\.email_verified == true/, 'Email verification must be enforced');
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/, 'Server timestamp must be enforced');
  assert.match(rules, /isNotBlocked\(getUserProfile\(\)\)/, 'Blocked users must lose operational access immediately');

  // All collections covered
  const expectedCollections = [
    'admins',
    'users',
    'directory',
    'distributors',
    'dayLogs',
    'callReports',
    'tourPlans',
    'expenseClaims',
    'leaveTypes',
    'holidays',
    'leaveRequests',
    'targets',
    'products',
    'sampleBalances',
    'sampleLedger',
    'orders',
    'collections',
    'documents',
    'notices',
    'appConfig',
    'notifications',
    'auditLogs',
  ];
  for (const col of expectedCollections) {
    assert.match(rules, new RegExp(`match \\/${col}\\/\\{`), `Collection ${col} must have explicit match block`);
  }

  // Stage 3-5 Red Team exploit protections
  assert.match(rules, /billPhotoDataUrl\.size\(\) <= 270000/, 'Compressed bill photo limit must be enforced');
  assert.match(rules, /incoming\(\)\.actorRole == userRole\(\)/, 'Non-Admin audit log role spoofing must be prevented');
  assert.match(rules, /match \/auditLogs\/\{auditId\}[\s\S]*allow update, delete: if false;/, 'Audit logs must be immutable');
  assert.match(rules, /match \/sampleLedger\/\{ledgerId\}[\s\S]*allow update, delete: if false;/, 'Sample ledger must be append-only');
  assert.match(rules, /incoming\(\)\.availableQty <= existing\(\)\.availableQty/, 'MR cannot increase own sample stock');
  assert.match(rules, /incoming\(\)\.readBy\.hasAll\(existing\(\)\.readBy\)/, 'Notice read receipts must be append-only');
  assert.match(rules, /hasGpsConsent\(\)/, 'Visit GPS coordinates must respect user GPS consent');
  assert.match(rules, /existing\(\)\.status == 'PLACED' && incoming\(\)\.status in \['CONFIRMED', 'DISPATCHED', 'DELIVERED'\]/, 'Order status must move strictly forward');
  assert.match(rules, /rolePermissions\.keys\(\)\.hasOnly\(\['MR', 'ASM', 'RM', 'ADMIN'\]\)/, 'Role permissions matrix must be strictly typed and Admin-only');
  assert.match(rules, /incoming\(\)\.rejectionReason\.size\(\) >= 3/, 'Rejections must require a non-empty reason');
  assert.match(rules, /incoming\(\)\.editReason\.size\(\) >= 3/, 'Edit requests must require a non-empty reason');
});
