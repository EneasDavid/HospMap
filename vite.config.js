import { defineConfig, loadEnv } from 'vite';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
function figmaAssetResolver() {
    return {
        name: 'figma-asset-resolver',
        resolveId(id) {
            if (id.startsWith('figma:asset/')) {
                const filename = id.replace('figma:asset/', '');
                return path.resolve(__dirname, 'src/assets', filename);
            }
            return null;
        },
    };
}
function localApi() {
    return {
        name: 'local-api',
        configureServer(server) {
            const routes = {
                '/api/gpt-health': path.resolve(__dirname, 'api/gpt-health.ts'),
                '/api/health-units': path.resolve(__dirname, 'api/health-units.ts'),
                '/api/place-search': path.resolve(__dirname, 'api/place-search.ts'),
                '/api/triage': path.resolve(__dirname, 'api/triage.ts'),
            };
            Object.entries(routes).forEach(([route, file]) => {
                server.middlewares.use(route, async (req, res) => {
                    try {
                        const chunks = [];
                        for await (const chunk of req) {
                            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                        }
                        const rawBody = Buffer.concat(chunks).toString('utf8');
                        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
                        const mod = await server.ssrLoadModule(file);
                        const request = {
                            method: req.method,
                            headers: req.headers,
                            query: Object.fromEntries(url.searchParams.entries()),
                            body: rawBody ? JSON.parse(rawBody) : undefined,
                        };
                        let statusCode = 200;
                        const response = {
                            setHeader: (name, value) => res.setHeader(name, value),
                            status: (code) => {
                                statusCode = code;
                                return response;
                            },
                            json: (data) => {
                                res.statusCode = statusCode;
                                res.setHeader('Content-Type', 'application/json');
                                res.end(JSON.stringify(data));
                            },
                        };
                        await mod.default(request, response);
                    }
                    catch (error) {
                        res.statusCode = 500;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ error: 'Local API error' }));
                        server.config.logger.error(error);
                    }
                });
            });
        },
    };
}
export default defineConfig(({ mode }) => {
    Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
    return {
        plugins: [
            figmaAssetResolver(),
            localApi(),
            // The React and Tailwind plugins are both required for Make, even if
            // Tailwind is not being actively used – do not remove them
            react(),
            tailwindcss(),
        ],
        resolve: {
            alias: {
                // Alias @ to the src directory
                '@': path.resolve(__dirname, './src'),
            },
        },
        // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
        assetsInclude: ['**/*.svg', '**/*.csv'],
        build: {
            chunkSizeWarningLimit: 900,
            rollupOptions: {
                output: {
                    manualChunks: {
                        map: ['leaflet'],
                        motion: ['motion'],
                        ui: ['lucide-react', 'sonner', 'next-themes'],
                    },
                },
            },
        },
    };
});
