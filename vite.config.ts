import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { planItineraryWithGemini, PlanItineraryPayload } from './server/planItineraryGemini';

const nodeProcess = (globalThis as any).process;

function geminiItineraryDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'squadmaps-gemini-itinerary-api',
    configureServer(server) {
      server.middlewares.use('/api/plan-itinerary', (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        const apiKey = env.GEMINI_API_KEY || nodeProcess?.env?.GEMINI_API_KEY || '';
        const model = env.GEMINI_MODEL || nodeProcess?.env?.GEMINI_MODEL || 'gemini-3.6-flash';

        if (!apiKey) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'GEMINI_API_KEY is not configured' }));
          return;
        }

        let body = '';
        req.on('data', (chunk: any) => {
          body += chunk;
        });
        req.on('end', async () => {
          try {
            const payload = JSON.parse(body) as PlanItineraryPayload;
            const result = await planItineraryWithGemini(payload, apiKey, model);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result));
          } catch (err: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Failed to plan itinerary' }));
          }
        });
      });
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const cwd = nodeProcess?.cwd ? nodeProcess.cwd() : '.';
  const env = loadEnv(mode, cwd, '');
  return {
    plugins: [react(), geminiItineraryDevPlugin(env)],
    server: {
      port: 3000,
      host: true
    }
  };
});
