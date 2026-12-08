import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';

export const DEFAULT_LIVE_MODEL = 'gemini-3.8-live';
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const NEW_SESSION_WINDOW_MS = 2 * 60 * 1000; // 2 minutes

export async function POST(request: Request) {
  const byokKey = request.headers.get('X-Gemini-Key')?.trim();
  const serverKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = byokKey || serverKey;

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          'No Gemini API key configured. Add your personal key in Settings (BYOK) or configure GEMINI_API_KEY on the server.',
      },
      { status: 400 },
    );
  }

  const model = process.env.GEMINI_LIVE_MODEL?.trim() || DEFAULT_LIVE_MODEL;
  const now = Date.now();
  const expireTime = new Date(now + SESSION_TTL_MS).toISOString();
  const newSessionExpireTime = new Date(
    now + NEW_SESSION_WINDOW_MS,
  ).toISOString();

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    const authToken = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    const tokenName = authToken?.name?.trim();
    if (!tokenName) {
      return NextResponse.json(
        { error: 'Unable to mint a live voice session token right now.' },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        token: tokenName,
        model,
        expiresAt: expireTime,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to initialize Gemini Live session right now.' },
      { status: 502 },
    );
  }
}
