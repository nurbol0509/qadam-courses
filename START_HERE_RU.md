# Qadam Courses — завершение СӨЖ №2

## 1. Локальная проверка (Windows PowerShell / macOS)
Установите Node.js 24 и Docker Desktop. Откройте терминал в папке course-platform.

```sh
node scripts/setup-env.cjs
docker compose up -d --build --wait api
docker compose --profile test run --rm tests npm test
docker compose --profile test run --rm tests npm run test:postman
```
Откройте http://localhost:3000 и http://localhost:3000/api-docs/. Пароль администратора находится в локальном .env; не публикуйте его. Старые доказательства в docs/evidence относятся к исходной версии, не к этому повторному запуску.

## 2. GitHub
Создайте пустой репозиторий qadam-courses на github.com/new. Выполните:
```sh
git init -b main
git add .
git status --short
git commit -m "Complete Qadam Courses SOZH2"
git remote add origin YOUR_REAL_REPOSITORY_URL
git push -u origin main
```
Замените YOUR_REAL_REPOSITORY_URL реальным адресом. Убедитесь, что .env не попал в git. GitHub Actions автоматически запустит тесты.

## 3. Railway
Создайте проект Deploy from GitHub repo. Для СӨЖ №2 достаточно одного API-сервиса с SQLite: добавьте volume /data и переменные DB_PATH=/data/platform.sqlite, JWT_SECRET (новый случайный секрет), ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD (новый пароль), RAILWAY_RUN_UID=0, TRUST_PROXY_HOPS=1, LAB_ENABLED=false, LAB_DEMO=false. Используйте только один экземпляр API. Для сохранения лабораторной №7 в облаке вместо этого следуйте полной инструкции docs/DEPLOYMENT_KZ.md (MySQL и MongoDB). Локальный Compose сохраняет все лабораторные функции.
В Settings → Networking создайте публичный домен. Дождитесь успешного healthcheck. Не добавляйте публичные маршруты для имитации 500.

## 4. Проверка опубликованного сайта
```sh
node scripts/verify-public.cjs https://YOUR_REAL_DOMAIN > public-check.json
```
Для проверки admin login задайте ADMIN_EMAIL и ADMIN_PASSWORD в окружении терминала перед запуском (не передавайте пароль аргументом). Скрипт не изменяет данные. В Postman импортируйте оба файла из postman/; полную коллекцию запускайте локально с тестовым fixture, не на публичной базе. На публичном сайте вручную проверьте регистрацию, вход, 403 и доступ к собственным ресурсам. Сохраните реальные скриншоты 403, 404, Collection Runner, GitHub и Railway.

## 5. Отчёт
Исходный PDF сохранён без изменений. После реального деплоя обновите раздел Deployment в docs/SOZH2_Report_KZ.html, добавьте реальные ссылки и скриншоты, затем распечатайте HTML в PDF. Не выдавайте подготовку за завершённую публикацию.
