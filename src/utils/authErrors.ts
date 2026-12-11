const SILENT_CANCEL_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
  'auth/access-denied',
]);

function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = (err as { code: unknown }).code;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
  }
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const match = message.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Converts Firebase Auth errors into calm, human-friendly messages.
 * Returns null when the user intentionally cancelled or closed the sign-in window.
 */
export function formatFriendlyAuthError(err: unknown): string | null {
  const code = extractFirebaseErrorCode(err);

  if (SILENT_CANCEL_CODES.has(code)) {
    return null;
  }

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect to Google sign-in. Please check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts right now. Please wait a minute and try again.';
    case 'auth/unauthorized-domain':
      return 'Sign-in is not enabled on this web address yet. Please contact support.';
    case 'auth/account-exists-with-different-credential':
      return 'An account with this email already exists using a different sign-in method.';
    case 'auth/user-disabled':
      return 'This account is currently disabled. Please contact support for assistance.';
    default:
      return 'We could not complete sign-in right now. Please try again.';
  }
}

/**
 * Sanitizes account bootstrap / subscription errors so raw technical JSON never reaches the UI.
 */
export function formatFriendlyAccountError(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw || raw.trim().startsWith('{') || /firebase|firestore|permission/i.test(raw)) {
    return 'We had trouble loading your workspace. Please refresh the page or try signing in again.';
  }
  return raw;
}

/**
 * Sanitizes Firestore read/write errors so raw internal JSON payloads never leak into UI notices.
 */
export function formatFriendlyCloudError(
  err: unknown,
  fallback = 'Could not sync changes right now. Please try again.'
): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  if (raw.trim().startsWith('{') || /firebase|firestore/i.test(raw)) {
    if (/permission|insufficient/i.test(raw)) {
      return 'You do not have permission to complete this action. Refresh or check your account status.';
    }
    return fallback;
  }
  return raw;
}

