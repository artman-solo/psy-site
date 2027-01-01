import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://natalia-silina.com',
  // Страницы собираются как /pages/about.html: адреса совпадают с нынешними
  build: { format: 'file' },
});
