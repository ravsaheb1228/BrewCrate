import { redactSecrets } from './audit-log.interceptor';

describe('AuditLog Secret Redaction', () => {
  it('recursively redacts passwords, tokens, and sensitive keys', () => {
    const input = {
      name: 'Test Customer',
      password: 'SuperSecretPassword123!',
      passwordHash: '$2b$12$e0NR...hash',
      token: 'jwt.token.string',
      refreshToken: 'raw_refresh_token',
      nested: {
        authorization: 'Bearer 123456',
        creditCard: '4111222233334444',
        safeField: 'This is public',
      },
      tags: ['coffee', 'roaster'],
    };

    const redacted = redactSecrets(input);

    expect(redacted.name).toBe('Test Customer');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.passwordHash).toBe('[REDACTED]');
    expect(redacted.token).toBe('[REDACTED]');
    expect(redacted.refreshToken).toBe('[REDACTED]');
    expect(redacted.nested.authorization).toBe('[REDACTED]');
    expect(redacted.nested.creditCard).toBe('[REDACTED]');
    expect(redacted.nested.safeField).toBe('This is public');
    expect(redacted.tags).toEqual(['coffee', 'roaster']);
  });
});
