import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  // 1. Default deny catch-all
  assert.ok(rules.includes('allow read, write: if false;'));
  // 2. Verified email requirement
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  // 3. Identity spoofing guard
  assert.ok(rules.includes('data.uid == request.auth.uid'));
  // 4. Shadow field guard via hasOnly
  assert.ok(rules.includes('data.keys().hasOnly('));
  // 5. Username regex & size bounds
  assert.ok(rules.includes('data.username.size() >= 2 &&'));
  assert.ok(rules.includes('data.username.size() <= 18 &&'));
  // 6. Stat bounds guard
  assert.ok(rules.includes('isBoundedStat(data.elo, 0, 50000)'));
  // 7. Temporal integrity
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  // 8. Immutable fields
  assert.ok(rules.includes('incoming().uid == existing().uid'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  // 9. PII isolation in /private/{docId}
  assert.ok(rules.includes("match /private/{docId}"));
  assert.ok(rules.includes('data.email == request.auth.token.email'));
  // 10. Atomicity / Master gate
  assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/users/$(userId))'));
  // 11. Path variable ID poisoning guard
  assert.ok(rules.includes('isValidId(userId)'));
  // 12. List scraping blocked
  assert.ok(rules.includes('allow list: if false;'));
});
