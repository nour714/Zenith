import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';
import { z } from 'zod';

const MAX_CONTENT_LENGTH = 16000;
const MAX_PROMPT_LENGTH = 2000;
const DEFAULT_MODEL = 'gemini-2.5-flash';

const AiRequestSchema = z.object({
  action: z.enum(['summarize', 'explain', 'quiz', 'chat']),
  content: z.string().max(MAX_CONTENT_LENGTH).default(''),
  prompt: z.string().trim().max(MAX_PROMPT_LENGTH).optional(),
  lang: z.enum(['ar', 'en']).default('ar'),
  model: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{3,64}$/)
    .optional(),
});

function buildSystemInstruction(lang: 'ar' | 'en'): string {
  if (lang === 'ar') {
    return 'أنت مساعد دراسي ذكي في تطبيق مسار (Masar). أجب باللغة العربية بأسلوب واضح ومنظم بصيغة Markdown، وركّز على الدقة والفهم العملي.';
  }
  return 'You are a smart study assistant in Masar. Respond clearly in English using clean Markdown formatting, focusing on clarity and practical comprehension.';
}

function buildUserPrompt(
  action: 'summarize' | 'explain' | 'quiz' | 'chat',
  content: string,
  prompt: string | undefined,
  lang: 'ar' | 'en',
): string {
  const safeContent = content.trim();

  if (action === 'summarize') {
    return lang === 'ar'
      ? `لخّص الملاحظة التالية في نقاط مركّزة وواضحة:\n\n${safeContent}`
      : `Summarize the following study note into clear, concise bullet points:\n\n${safeContent}`;
  }

  if (action === 'explain') {
    return lang === 'ar'
      ? `اشرح وبسّط المفاهيم الواردة في هذه الملاحظة مع أمثلة عملية:\n\n${safeContent}`
      : `Explain and simplify the concepts in this study note with practical examples:\n\n${safeContent}`;
  }

  if (action === 'quiz') {
    return lang === 'ar'
      ? `أنشئ اختباراً قصيراً (3 إلى 5 أسئلة اختيار من متعدد أو أسئلة قصيرة) مع الإجابات الصحيحة بناءً على الملاحظة التالية:\n\n${safeContent}`
      : `Generate a short study quiz (3 to 5 questions with answers) based on the following note:\n\n${safeContent}`;
  }

  const question = prompt?.trim() || '';
  if (!safeContent) {
    return question;
  }
  return lang === 'ar'
    ? `سؤال المستخدم: ${question}\n\nسياق الملاحظة الحالية:\n${safeContent}`
    : `User question: ${question}\n\nCurrent note context:\n${safeContent}`;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  const parsed = AiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid AI request payload.' },
      { status: 400 },
    );
  }

  const { action, content, prompt, lang, model } = parsed.data;

  if (action === 'chat' && !prompt?.trim()) {
    return NextResponse.json(
      { error: 'Please enter a prompt for chat.' },
      { status: 400 },
    );
  }

  if (action !== 'chat' && !content.trim()) {
    return NextResponse.json(
      { error: 'Please write some note content first.' },
      { status: 400 },
    );
  }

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

  const resolvedModel =
    model || process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: resolvedModel,
      contents: buildUserPrompt(action, content, prompt, lang),
      config: {
        systemInstruction: buildSystemInstruction(lang),
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      return NextResponse.json(
        { error: 'The AI model returned an empty response.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ reply }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: 'Unable to reach Gemini AI right now.' },
      { status: 502 },
    );
  }
}
