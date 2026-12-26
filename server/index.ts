import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChatRequest, FeedbackRequest } from '../shared/types.js';
import {
  DISTRESS_PAUSE_MESSAGE,
  MARGARET_OPENING_LINE,
} from './prompts/margaretPrompt.js';
import { generateSessionFeedback } from './services/feedbackGenerator.js';
import {
  createInitialMemory,
  handleMargaretTurn,
  hasGeminiKeyConfigured,
} from './services/margaretAgent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const geminiConfigured = hasGeminiKeyConfigured();
    res.json({
      ok: true,
      mode: geminiConfigured ? 'gemini' : 'fallback',
      geminiConfigured,
      openingLine: MARGARET_OPENING_LINE,
      distressPauseMessage: DISTRESS_PAUSE_MESSAGE,
      initialMemory: createInitialMemory(),
    });
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as Partial<ChatRequest> | undefined;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const history = Array.isArray(body?.history) ? body.history : [];
    const result = await handleMargaretTurn(message, history, body?.memory);
    res.json(result);
  });

  app.post('/api/feedback', async (req, res) => {
    const body = req.body as Partial<FeedbackRequest> | undefined;
    const history = Array.isArray(body?.history) ? body.history : [];

    const feedback = await generateSessionFeedback(history, body?.memory);
    res.json(feedback);
  });

  // Serve built frontend in production if dist/ exists
  const distDir = path.resolve(__dirname, '../dist');
  const distAltDir = path.resolve(__dirname, '../../dist');
  const staticDir = fs.existsSync(distDir)
    ? distDir
    : fs.existsSync(distAltDir)
      ? distAltDir
      : null;

  if (staticDir) {
    app.use(express.static(staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return app;
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    const mode = hasGeminiKeyConfigured() ? 'Gemini API' : 'Rule-based fallback (demo mode)';
    console.log(`Margaret training server listening on http://localhost:${port} [${mode}]`);
  });
}
