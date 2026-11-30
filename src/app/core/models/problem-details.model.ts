/**
 * RFC 9457 / RFC 7807 ProblemDetails contract shared across BuildZync clients
 * (Dev3 Contractor Angular, Dev5 Owner Flutter, Dev7 Admin Angular).
 */
export interface FieldError {
  readonly field: string;
  readonly code: string;
  readonly message?: string;
}

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance?: string;
  readonly errorCode?: string;
  readonly traceId?: string;
  readonly fieldErrors?: readonly FieldError[];
}

export class ApiProblemError extends Error {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title || `HTTP ${problem.status}`);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

/**
 * Normalizes any unknown HTTP error payload into an RFC 9457 ProblemDetails object.
 */
export function normalizeProblemDetails(raw: unknown, fallbackStatus = 500): ProblemDetails {
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    const status = typeof record['status'] === 'number' ? record['status'] : fallbackStatus;
    const title =
      typeof record['title'] === 'string' && record['title'].trim().length > 0
        ? record['title']
        : defaultTitleForStatus(status);
    const detail =
      typeof record['detail'] === 'string' && record['detail'].trim().length > 0
        ? record['detail']
        : typeof record['message'] === 'string' && record['message'].trim().length > 0
          ? record['message']
          : 'An unexpected error occurred while processing the request.';

    return {
      type: typeof record['type'] === 'string' ? record['type'] : 'about:blank',
      title,
      status,
      detail,
      instance: typeof record['instance'] === 'string' ? record['instance'] : undefined,
      errorCode:
        typeof record['errorCode'] === 'string'
          ? record['errorCode']
          : typeof record['code'] === 'string'
            ? record['code']
            : undefined,
      traceId: typeof record['traceId'] === 'string' ? record['traceId'] : undefined,
      fieldErrors: Array.isArray(record['fieldErrors'])
        ? (record['fieldErrors'] as FieldError[]).filter(
            (fe) => fe && typeof fe.field === 'string' && typeof fe.code === 'string',
          )
        : undefined,
    };
  }

  return {
    type: 'about:blank',
    title: defaultTitleForStatus(fallbackStatus),
    status: fallbackStatus,
    detail: 'Unable to reach the BuildZync service. Verify network connectivity and retry.',
  };
}

function defaultTitleForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Invalid request';
    case 401:
      return 'Authentication required';
    case 403:
      return 'Access denied';
    case 404:
      return 'Resource not found';
    case 409:
      return 'Concurrency or state conflict';
    case 412:
      return 'Precondition failed';
    case 422:
      return 'Business rule validation failed';
    case 429:
      return 'Too many requests';
    default:
      return status >= 500 ? 'Server error' : 'Request error';
  }
}
