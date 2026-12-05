import 'dotenv/config';
import type { AppConfig } from '../shared/types.js';

export interface ServerConfig {
  geminiApiKey: string;
  geminiModel: string;
  veoModel: string;
  port: number;
}

export function getServerConfig(): ServerConfig {
  const geminiApiKey = (
    process.env.GEMINI_API_KEY ??
    process.env.GOOGLE_API_KEY ??
    ''
  ).trim();
  const geminiModel =
    (process.env.GEMINI_MODEL ?? '').trim() || 'gemini-3.5-flash-lite';
  const veoModel =
    (process.env.OMNI_MODEL ?? process.env.VEO_MODEL ?? '').trim() ||
    'gemini-omni-1.2-flash';
  const port = Number(process.env.PORT) || 3002;

  return {
    geminiApiKey,
    geminiModel,
    veoModel,
    port,
  };
}

export function toPublicAppConfig(cfg: ServerConfig): AppConfig {
  const configured = Boolean(cfg.geminiApiKey);
  return {
    geminiConfigured: configured,
    omniConfigured: configured,
    geminiModel: cfg.geminiModel,
    omniModel: cfg.veoModel,
    unavailableReason: configured
      ? undefined
      : 'GEMINI_API_KEY is not configured on the server.',
  };
}
