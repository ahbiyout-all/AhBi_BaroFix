
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
    return {
      base: mode === 'production' ? './' : '/',
      define: {
        'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
        'process.platform': '"browser"',
        'process.version': '""',
      },
      server: {
        port: parseInt(process.env.PORT || '3000', 10),
        host: '0.0.0.0',
        strictPort: true,
        allowedHosts: true,
        cors: true,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers': 'X-Requested-With, content-type, Authorization',
        },
      },
      plugins: [
        react(),
        tailwindcss(),
      ],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'),
        }
      },
      build: {
        outDir: 'dist',
        emptyOutDir: true,
        chunkSizeWarningLimit: 800,
        target: 'es2022',
        minify: 'esbuild',
        cssMinify: true,
        reportCompressedSize: false,
        rollupOptions: {
          output: {
            manualChunks: (id) => {
              const norm = id.replace(/\\/g, '/');
              if (norm.includes('/node_modules/')) {
                if (/\/node_modules\/(react|react-dom|scheduler)\//.test(norm)) {
                  return 'vendor-react';
                }
                if (norm.includes('/node_modules/lucide-react/')) {
                  return 'vendor-icons';
                }
                if (norm.includes('/node_modules/motion/') || norm.includes('/node_modules/framer-motion/')) {
                  return 'vendor-motion';
                }
                if (norm.includes('/node_modules/zustand/')) {
                  return 'vendor-state';
                }
                return 'vendor-commons';
              }
              if (norm.includes('/src/services/systemApi') || norm.includes('/src/services/systemBootstrapper') || norm.includes('/src/services/logService')) {
                return 'core-services';
              }
            },
            chunkFileNames: 'assets/js/[name]-[hash].js',
            entryFileNames: 'assets/js/[name]-[hash].js',
            assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
          },
        },
      }
    };
});
