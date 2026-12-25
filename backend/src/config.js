import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-cambiar',
  appKey: process.env.APP_KEY || 'dev-app-key-cambiar-32-bytes-min!!',
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'factubro',
  geminiKey: process.env.GEMINI_API_KEY || '',
  openaiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  playwrightHeadless: process.env.PLAYWRIGHT_HEADLESS !== 'false',
  playwrightTimeout: Number(process.env.PLAYWRIGHT_TIMEOUT_MS || 45000),
  credentialsJson: process.env.CREDENTIALS_JSON || '',
  tz: process.env.TZ || 'America/Chihuahua',
  uploadDir: path.join(root, 'uploads'),
  invoiceDir: path.join(root, 'invoices'),
  screenshotDir: path.join(root, 'screenshots')
};
