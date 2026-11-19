import { normalizeProblemDetails } from './problem-details.model';

describe('ProblemDetails contract', () => {
  it('preserves RFC 9457 fields including errorCode, traceId, and fieldErrors', () => {
    const problem = normalizeProblemDetails({
      type: 'https://buildzync.example/problems/business-rule',
      title: 'Business rule violated',
      status: 422,
      detail: 'Complete verification checklist before approving.',
      errorCode: 'CHECKLIST_INCOMPLETE',
      traceId: 'trace-123',
      fieldErrors: [{ field: 'checklist', code: 'REQUIRED' }],
    });

    expect(problem.status).toBe(422);
    expect(problem.errorCode).toBe('CHECKLIST_INCOMPLETE');
    expect(problem.traceId).toBe('trace-123');
    expect(problem.fieldErrors?.length).toBe(1);
    expect(problem.fieldErrors?.[0].field).toBe('checklist');
  });

  it('normalizes malformed payloads with safe status defaults', () => {
    const problem = normalizeProblemDetails(null, 403);
    expect(problem.status).toBe(403);
    expect(problem.title).toBe('Access denied');
  });
});
