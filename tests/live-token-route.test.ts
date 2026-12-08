import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAuthTokenMock = vi.fn();
const googleGenAiConstructorMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    authTokens = {
      create: createAuthTokenMock,
    };
    constructor(options: Record<string, unknown>) {
      googleGenAiConstructorMock(options);
    }
  },
}));

import { DEFAULT_LIVE_MODEL, POST } from '@/app/api/ai/live-token/route';

describe('POST /api/ai/live-token', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalLiveModel = process.env.GEMINI_LIVE_MODEL;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_LIVE_MODEL;
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
    if (originalLiveModel === undefined) {
      delete process.env.GEMINI_LIVE_MODEL;
    } else {
      process.env.GEMINI_LIVE_MODEL = originalLiveModel;
    }
  });

  it('returns 400 when neither X-Gemini-Key nor GEMINI_API_KEY is configured', async () => {
    const response = await POST(
      new Request('http://localhost/api/ai/live-token', { method: 'POST' }),
    );
    expect(response.status).toBe(400);
    expect(createAuthTokenMock).not.toHaveBeenCalled();
  });

  it('prefers BYOK X-Gemini-Key over server GEMINI_API_KEY and mints an ephemeral token', async () => {
    process.env.GEMINI_API_KEY = 'server-secret-key';
    createAuthTokenMock.mockResolvedValueOnce({
      name: 'auth_tokens/ephemeral-abc-123',
    });

    const response = await POST(
      new Request('http://localhost/api/ai/live-token', {
        method: 'POST',
        headers: { 'X-Gemini-Key': 'user-byok-key' },
      }),
    );

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.token).toBe('auth_tokens/ephemeral-abc-123');
    expect(data.model).toBe(DEFAULT_LIVE_MODEL);
    expect(typeof data.expiresAt).toBe('string');
    expect(JSON.stringify(data)).not.toContain('user-byok-key');
    expect(JSON.stringify(data)).not.toContain('server-secret-key');

    expect(googleGenAiConstructorMock).toHaveBeenCalledWith({
      apiKey: 'user-byok-key',
      httpOptions: { apiVersion: 'v1alpha' },
    });
    expect(createAuthTokenMock).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          uses: 1,
        }),
      }),
    );
  });

  it('returns 502 without leaking secrets if Gemini authTokens.create fails', async () => {
    process.env.GEMINI_API_KEY = 'super-secret-live-key';
    createAuthTokenMock.mockRejectedValueOnce(
      new Error('Auth failed for super-secret-live-key'),
    );

    const response = await POST(
      new Request('http://localhost/api/ai/live-token', { method: 'POST' }),
    );

    expect(response.status).toBe(502);
    const body = JSON.stringify(await response.json());
    expect(body).not.toContain('super-secret-live-key');
  });
});
