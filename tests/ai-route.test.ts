import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContentMock = vi.fn();
const googleGenAiConstructorMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: generateContentMock,
    };
    constructor(options: { apiKey: string }) {
      googleGenAiConstructorMock(options);
    }
  },
}));

import { POST } from '@/app/api/ai/route';

describe('POST /api/ai', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
    if (originalModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalModel;
    }
  });

  it('validates JSON body and required content/prompt', async () => {
    const badJson = await POST(
      new Request('http://localhost/api/ai', { method: 'POST', body: '{oops' }),
    );
    expect(badJson.status).toBe(400);

    const emptyChat = await POST(
      new Request('http://localhost/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'chat', content: 'note', prompt: '   ', lang: 'en' }),
      }),
    );
    expect(emptyChat.status).toBe(400);

    const emptySummary = await POST(
      new Request('http://localhost/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'summarize', content: '   ', lang: 'ar' }),
      }),
    );
    expect(emptySummary.status).toBe(400);
  });

  it('returns 400 when neither X-Gemini-Key nor GEMINI_API_KEY is set', async () => {
    const response = await POST(
      new Request('http://localhost/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'summarize',
          content: 'IndexedDB stores structured local data.',
          lang: 'en',
        }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it('prefers BYOK X-Gemini-Key header over server GEMINI_API_KEY', async () => {
    process.env.GEMINI_API_KEY = 'server-key';
    generateContentMock.mockResolvedValueOnce({ text: '- Summary point 1' });

    const response = await POST(
      new Request('http://localhost/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gemini-Key': 'user-byok-key',
        },
        body: JSON.stringify({
          action: 'summarize',
          content: 'Long study note',
          lang: 'en',
          model: 'gemini-2.5-flash',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ reply: '- Summary point 1' });
    expect(googleGenAiConstructorMock).toHaveBeenCalledWith({
      apiKey: 'user-byok-key',
    });
    expect(generateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-2.5-flash',
      }),
    );
  });

  it('sanitizes upstream Gemini errors without leaking API keys', async () => {
    process.env.GEMINI_API_KEY = 'super-secret-server-key';
    generateContentMock.mockRejectedValueOnce(
      new Error('Failed with key super-secret-server-key'),
    );

    const response = await POST(
      new Request('http://localhost/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'explain',
          content: 'Closures in JS',
          lang: 'ar',
        }),
      }),
    );

    expect(response.status).toBe(502);
    const rawText = JSON.stringify(await response.json());
    expect(rawText).not.toContain('super-secret-server-key');
  });
});
