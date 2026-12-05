import { createApp } from './app.js';
import { getServerConfig } from './config.js';

const cfg = getServerConfig();
const app = createApp();

app.listen(cfg.port, () => {
  console.log(
    `[oyster-server] Listening on http://localhost:${cfg.port} (credentials: ${
      cfg.geminiApiKey ? 'configured' : 'MISSING GEMINI_API_KEY'
    }, gemini: ${cfg.geminiModel}, veo: ${cfg.veoModel})`,
  );
});
