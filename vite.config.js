import {defineConfig} from 'vite';

// base relativa: la carpeta dist funciona en cualquier ruta, también en usuario.github.io/repositorio/
export default defineConfig({base: './', build: {chunkSizeWarningLimit: 900}});
