import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Standard sensitive parameter and object keys to redact everywhere in logs.
 */
const SENSITIVE_KEY_PATTERNS = [
  'password',
  'token',
  'access_token',
  'accesstoken',
  'refresh_token',
  'refreshtoken',
  'authorization',
  'secret',
  'client_secret',
  'clientsecret',
  'api_key',
  'apikey',
  'jwt',
  'db_password',
];

const SENSITIVE_KEY_SET = new Set(SENSITIVE_KEY_PATTERNS.map((k) => k.toLowerCase()));

/**
 * Checks if a key name matches any known sensitive variation.
 */
function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[-_]/g, '');
  if (SENSITIVE_KEY_SET.has(key.toLowerCase())) return true;
  for (const pattern of SENSITIVE_KEY_PATTERNS) {
    const normPattern = pattern.replace(/[-_]/g, '');
    if (normalized.includes(normPattern)) return true;
  }
  return false;
}

/**
 * Scans a string for embedded credentials or tokens (e.g. Bearer tokens, passwords, database URLs)
 * and redacts them.
 */
export function sanitizeString(text: string): string {
  if (!text || typeof text !== 'string') return text;

  let result = text;

  // Redact Bearer tokens
  result = result.replace(/Bearer\s+[A-Za-z0-9_\-.]+/gi, 'Bearer [REDACTED]');

  // Redact key=value or key:value patterns where key is sensitive
  result = result.replace(
    /([?&]?(?:password|token|secret|api[_-]?key|jwt|authorization|client[_-]?secret)[=:][\s"']*)([^\s&"',]+)/gi,
    '$1[REDACTED]',
  );

  // Redact database URIs: postgres://user:password@host
  result = result.replace(
    /(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/gi,
    '$1[REDACTED]$3',
  );

  return result;
}

/**
 * Deep sanitization for objects, handling nested objects, arrays, and avoiding circular references.
 */
export function sanitizeLogData(data: unknown, seen = new WeakSet<object>()): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data === 'string') return sanitizeString(data);
  if (typeof data !== 'object') return data;

  if (seen.has(data as object)) {
    return '[CIRCULAR]';
  }
  seen.add(data as object);

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeLogData(item, seen));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (isSensitiveKey(key)) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeLogData(value, seen);
    } else if (typeof value === 'string') {
      sanitized[key] = sanitizeString(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Redacts sensitive query parameters from URL strings while preserving safe query parameters.
 */
export function sanitizeUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;

  try {
    const dummyBase = 'http://localhost';
    const parsed = new URL(rawUrl, dummyBase);

    let modified = false;
    const entries = Array.from(parsed.searchParams.entries());
    for (const [key] of entries) {
      if (isSensitiveKey(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
        modified = true;
      }
    }

    if (!modified) return sanitizeString(rawUrl);

    const searchDecoded = decodeURIComponent(parsed.search);
    return `${parsed.pathname}${searchDecoded}${parsed.hash}`;
  } catch {
    const queryIndex = rawUrl.indexOf('?');
    return queryIndex !== -1 ? rawUrl.slice(0, queryIndex) : rawUrl;
  }
}

/**
 * Validates and normalizes request ID from client headers.
 * Accepts safe trace identifiers (alphanumeric, dashes, underscores, max length 128).
 * Disallows control characters, spaces, and CR/LF injection.
 */
const SAFE_REQUEST_ID_REGEX = /^[A-Za-z0-9_\-:.]{1,128}$/;

export function normalizeRequestId(incomingId: unknown): string {
  if (typeof incomingId === 'string') {
    const trimmed = incomingId.trim();
    if (SAFE_REQUEST_ID_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return randomUUID();
}

/**
 * Sanitizes and bounds the User-Agent header value to avoid logging arbitrary client payloads or secrets.
 */
export function sanitizeUserAgent(rawAgent: unknown): string | undefined {
  if (!rawAgent || typeof rawAgent !== 'string') return undefined;
  const trimmed = rawAgent.trim();
  if (trimmed.length === 0) return undefined;
  // Bounded to 128 characters, sanitized against control chars and sensitive patterns
  const bounded = trimmed.slice(0, 128);
  return sanitizeString(bounded);
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  requestId?: string;
  message: string;
  context?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

class Logger {
  private levelWeights: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
  };

  private currentLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) || 'info';

  private shouldLog(level: LogLevel): boolean {
    if (process.env.NODE_ENV === 'test' && !process.env.ENABLE_TEST_LOGS) {
      return false;
    }
    return this.levelWeights[level] >= this.levelWeights[this.currentLevel];
  }

  private write(level: LogLevel, message: string, context?: Record<string, unknown>, error?: Error): void {
    if (!this.shouldLog(level)) return;

    const safeMessage = sanitizeString(message);

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message: safeMessage,
      ...(context ? { context: sanitizeLogData(context) as Record<string, unknown> } : {}),
      ...(error
        ? {
            error: {
              name: error.name,
              message: sanitizeString(error.message),
              ...(process.env.NODE_ENV !== 'production' && error.stack
                ? { stack: sanitizeString(error.stack) }
                : {}),
            },
          }
        : {}),
    };

    const formatted = JSON.stringify(entry);
    if (level === 'error') {
      console.error(formatted);
    } else if (level === 'warn') {
      console.warn(formatted);
    } else {
      console.log(formatted);
    }
  }

  debug(message: string, context?: Record<string, unknown>): void {
    this.write('debug', message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.write('info', message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.write('warn', message, context);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.write('error', message, context, error);
  }
}

export const logger = new Logger();

export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  const incomingId = req.header('x-request-id');
  const requestId = normalizeRequestId(incomingId);
  req.id = requestId;
  res.setHeader('x-request-id', requestId);

  const startHrTime = process.hrtime();

  res.on('finish', () => {
    const elapsedHrTime = process.hrtime(startHrTime);
    const durationMs = (elapsedHrTime[0] * 1000 + elapsedHrTime[1] / 1e6).toFixed(2);
    const rawUrl = req.originalUrl || req.url;
    const safeUrl = sanitizeUrl(rawUrl);
    const safeAgent = sanitizeUserAgent(req.get('user-agent'));

    const logPayload = {
      requestId,
      method: req.method,
      url: safeUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs),
      ip: req.ip,
      ...(safeAgent ? { userAgent: safeAgent } : {}),
    };

    const logMsg = `HTTP ${req.method} ${safeUrl} ${res.statusCode}`;

    if (res.statusCode >= 500) {
      logger.error(logMsg, undefined, logPayload);
    } else if (res.statusCode >= 400) {
      logger.warn(logMsg, logPayload);
    } else {
      logger.info(logMsg, logPayload);
    }
  });

  next();
};
