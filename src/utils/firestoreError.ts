import { auth } from '../firebase.js';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  code?: string;
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface ParsedFirebaseError {
  code: string | null;
  message: string;
  operationType?: OperationType;
  path?: string | null;
}

export function parseFirebaseError(err: unknown): ParsedFirebaseError {
  if (!err) {
    return { code: null, message: 'Unknown error occurred.' };
  }

  const rawCode =
    typeof (err as { code?: unknown }).code === 'string' &&
    String((err as { code?: unknown }).code).trim().length > 0
      ? String((err as { code?: unknown }).code).trim()
      : null;

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof (err as { message?: unknown }).message === 'string'
        ? String((err as { message?: unknown }).message)
        : String(err);

  // Unwrap serialized FirestoreErrorInfo if already wrapped by handleFirestoreError
  if (rawMessage.startsWith('{') && rawMessage.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string') {
        const innerCode =
          typeof parsed.code === 'string' && parsed.code.trim().length > 0
            ? parsed.code.trim()
            : rawCode;
        return {
          code: innerCode,
          message: parsed.error,
          operationType: parsed.operationType,
          path: parsed.path ?? null,
        };
      }
    } catch {
      // Not valid JSON; keep raw message
    }
  }

  return { code: rawCode, message: rawMessage || 'Unknown error occurred.' };
}

export function formatFirebaseError(
  err: unknown,
  fallbackMessage = 'Something went wrong. Please try again.'
): string {
  const { code, message } = parseFirebaseError(err);
  const cleanMessage = (message || fallbackMessage).trim();
  if (code) {
    if (cleanMessage.toLowerCase().includes(code.toLowerCase())) {
      return `${code}: ${cleanMessage}`;
    }
    return `Error (${code}): ${cleanMessage}`;
  }
  return cleanMessage || fallbackMessage;
}

function buildErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const parsed = parseFirebaseError(error);
  return {
    code: parsed.code || undefined,
    error: parsed.message,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType: parsed.operationType || operationType,
    path: parsed.path ?? path,
  };
}

/**
 * Logs a Firestore error (via console.log and console.error) and returns a
 * readable message preserving the exact Firebase error.code and error.message.
 * Use this inside onSnapshot error callbacks instead of throwing uncaught errors.
 */
export function logAndFormatFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): string {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.log('Firestore error:', {
    code: errInfo.code || 'unknown',
    message: errInfo.error,
    operationType: errInfo.operationType,
    path: errInfo.path,
  });
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return formatFirebaseError({ code: errInfo.code, message: errInfo.error });
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.log('Firestore error:', {
    code: errInfo.code || 'unknown',
    message: errInfo.error,
    operationType: errInfo.operationType,
    path: errInfo.path,
  });
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const wrapped = new Error(JSON.stringify(errInfo)) as Error & { code?: string };
  if (errInfo.code) {
    wrapped.code = errInfo.code;
  }
  throw wrapped;
}

export function extractFriendlyError(err: unknown): string {
  return formatFirebaseError(err);
}
