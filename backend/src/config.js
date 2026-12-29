import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataRoot = process.env.DATA_DIR || root;

export const config = {
  port: Number(process.env.PORT || 3001),
  host: process.env.HOST || '0.0.0.0',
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
  deepinfraKey: process.env.DEEPINFRA_API_KEY || '',
  deepinfraModel: process.env.DEEPINFRA_MODEL || 'deepseek-ai/DeepSeek-V4.1-Flash-1214',
  deepseekKey: process.env.DEEPSEEK_API_KEY || '',
  deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
  openaiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  playwrightHeadless: process.env.PLAYWRIGHT_HEADLESS !== 'false',
  playwrightTimeout: Number(process.env.PLAYWRIGHT_TIMEOUT_MS || 45000),
  credentialsJson: process.env.CREDENTIALS_JSON || '',
  tz: process.env.TZ || 'America/Chihuahua',
  dataRoot,
  uploadDir: path.join(dataRoot, 'uploads'),
  invoiceDir: path.join(dataRoot, 'invoices'),
  screenshotDir: path.join(dataRoot, 'screenshots')
};
