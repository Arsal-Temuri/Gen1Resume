import type {
  ExtractedResumeData,
  ExtractRequestPayload,
  Pass1TailorRequestPayload,
  Pass1TailorResponsePayload,
  Pass2AuditRequestPayload,
  Pass2AuditResponsePayload,
} from '../types/gemini';
import {
  validateExtractedResumeData,
  validatePass1Response,
  validatePass2Response,
} from '../utils/validators';

interface ApiErrorPayload {
  error?: string;
}

type AuthTokenProvider = () => Promise<string | null>;

let authTokenProvider: AuthTokenProvider | null = null;

export function setGeminiAuthTokenProvider(provider: AuthTokenProvider | null): void {
  authTokenProvider = provider;
}

const CLIENT_FETCH_TIMEOUT_MS = 120_000;

async function postJson<TRequest>(
  url: string,
  payload: TRequest,
  signal?: AbortSignal
): Promise<unknown> {
  if (signal?.aborted) {
    throw new Error('Operation was cancelled.');
  }

  const token = authTokenProvider ? await authTokenProvider() : null;
  if (!token) {
    throw new Error('Please sign in with Google to run AI extraction, tailoring, or auditing.');
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (signal) {
    if (signal.aborted) {
      throw new Error('Operation was cancelled.');
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLIENT_FETCH_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        throw new Error('The request timed out. Please try again.');
      }
      if (
        signal?.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        throw new Error('Operation was cancelled.');
      }
      throw new Error('Network error while contacting the AI service. Please check your connection and retry.');
    }

    let body: { data?: unknown } & ApiErrorPayload;
    try {
      body = (await response.json()) as { data?: unknown } & ApiErrorPayload;
    } catch (err) {
      if (timedOut) {
        throw new Error('The request timed out. Please try again.');
      }
      if (
        signal?.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        throw new Error('Operation was cancelled.');
      }
      throw new Error(`AI service returned an unreadable response (HTTP ${response.status}).`);
    }

    if (!response.ok) {
      throw new Error(body.error || `AI request failed with status ${response.status}.`);
    }

    return body.data;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function extractStructuredResume(
  payload: ExtractRequestPayload,
  signal?: AbortSignal
): Promise<ExtractedResumeData> {
  const raw = await postJson('/api/gemini/extract', payload, signal);
  return validateExtractedResumeData(raw);
}

export async function runPass1GroundedGeneration(
  payload: Pass1TailorRequestPayload,
  signal?: AbortSignal
): Promise<Pass1TailorResponsePayload> {
  const raw = await postJson('/api/gemini/tailor', payload, signal);
  return validatePass1Response(raw);
}

export async function runPass2IndependentAudit(
  payload: Pass2AuditRequestPayload,
  signal?: AbortSignal
): Promise<Pass2AuditResponsePayload> {
  const raw = await postJson('/api/gemini/audit', payload, signal);
  return validatePass2Response(raw);
}
