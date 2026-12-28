import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/index.js';

let baseUrl = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']> | null = null;

beforeAll(async () => {
  delete process.env.GEMINI_API_KEY;
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server!.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('HTTP API endpoints', () => {
  it('GET /api/health reports status and fallback mode when no key is set', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; mode: string; geminiConfigured: boolean };
    expect(data.ok).toBe(true);
    expect(data.mode).toBe('fallback');
    expect(data.geminiConfigured).toBe(false);
  });

  it('POST /api/chat rejects empty messages with 400', async () => {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ', history: [] }),
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toBeTruthy();
  });

  it('POST /api/chat returns distress response when student is overwhelmed', async () => {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: "I'm feeling overwhelmed.", history: [] }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { distressTriggered: boolean; pauseMessage: string };
    expect(data.distressTriggered).toBe(true);
    expect(data.pauseMessage).toContain('trainer or supervisor');
  });

  it('POST /api/feedback returns Communication, Consent, Dignity, and Overall feedback', async () => {
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history: [
          {
            id: '1',
            role: 'student',
            text: 'Good morning Margaret, take your time.',
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      communication: { observation: string; suggestion: string };
      consent: { observation: string; suggestion: string };
      dignity: { observation: string; suggestion: string };
      overall: string;
    };
    expect(data.communication.observation).toBeTruthy();
    expect(data.consent.observation).toBeTruthy();
    expect(data.dignity.observation).toBeTruthy();
    expect(data.overall).toBeTruthy();
  });
});
