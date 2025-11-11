import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import path from 'path';

// https://vitejs.dev/config
export default defineConfig({
    plugins: [
        tanstackRouter({
            target: 'react',
            autoCodeSplitting: true
        })
    ],
    css: {
        postcss: {
            plugins: [tailwindcss(), autoprefixer()]
        }
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '../src')
        }
    }
});
