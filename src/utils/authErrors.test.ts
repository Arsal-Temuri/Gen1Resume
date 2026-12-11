import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatFriendlyAccountError,
  formatFriendlyAuthError,
  formatFriendlyCloudError,
} from './authErrors.ts';

test('formatFriendlyAuthError returns null when user cancels or closes Google sign-in', () => {
  assert.equal(formatFriendlyAuthError({ code: 'auth/user-cancelled' }), null);
  assert.equal(formatFriendlyAuthError({ code: 'auth/popup-closed-by-user' }), null);
  assert.equal(formatFriendlyAuthError({ code: 'auth/cancelled-popup-request' }), null);
  assert.equal(
    formatFriendlyAuthError(
      new Error(
        'Firebase: IdP denied access. This usually happens when user refuses to grant permission. (auth/user-cancelled).'
      )
    ),
    null
  );
});

test('formatFriendlyAuthError hides raw Firebase strings for real failures', () => {
  const blocked = formatFriendlyAuthError({ code: 'auth/popup-blocked' });
  assert.ok(blocked && /allow popups/i.test(blocked));
  assert.doesNotMatch(blocked, /firebase|idp|auth\//i);

  const unknown = formatFriendlyAuthError(new Error('Firebase: internal failure (auth/internal-error)'));
  assert.ok(unknown);
  assert.doesNotMatch(unknown, /firebase|internal-error/i);
});

test('formatFriendlyAccountError strips raw Firestore JSON blobs', () => {
  const msg = formatFriendlyAccountError(
    new Error('{"error":"Missing or insufficient permissions","operationType":"get"}')
  );
  assert.doesNotMatch(msg, /\{|permission/i);
});

test('formatFriendlyCloudError strips raw Firestore JSON blobs and surfaces calm permission guidance', () => {
  const permMsg = formatFriendlyCloudError(
    new Error('{"error":"Missing or insufficient permissions.","operationType":"write"}')
  );
  assert.doesNotMatch(permMsg, /\{|operationType/i);
  assert.match(permMsg, /permission/i);

  const genericJsonMsg = formatFriendlyCloudError(
    new Error('{"error":"DEADLINE_EXCEEDED","operationType":"update"}'),
    'Could not save profile.'
  );
  assert.equal(genericJsonMsg, 'Could not save profile.');

  const cleanMsg = formatFriendlyCloudError(new Error('Your plan limit has been reached.'));
  assert.equal(cleanMsg, 'Your plan limit has been reached.');

  const emptyMsg = formatFriendlyCloudError(null, 'Fallback message.');
  assert.equal(emptyMsg, 'Fallback message.');
});
