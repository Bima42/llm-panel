import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { tanstackRouter } from '@tanstack/router-plugin/vite';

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
    }
});
