# Сайт-визитка психолога

Многостраничный сайт с адаптивной версткой, каруселью отзывов, озвучкой статей и формой EmailJS.

## Структура
* `index.html` — главная (Hero + тизеры разделов)
* `pages/` — about, methods, services, reviews, articles, contacts
* `css/style.css` — кастомные стили (Tailwind подключается через CDN)
* `js/scripts.js` — общая логика (пути к ассетам через `data-base`)

## Технологии
* HTML5 / CSS3 (Tailwind CSS CDN)
* JavaScript (Vanilla JS)
* EmailJS API для формы обратной связи

## Как запустить локально
Откройте проект через **Live Server** в VS Code (нужен локальный сервер из‑за `fetch` статей).