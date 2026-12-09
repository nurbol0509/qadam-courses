# Qadam Courses

СӨЖ №1-дегі онлайн курс платформасының жалғасы. Бір Express қолданбасында каталог, сабақтар, оқуға жазылу, прогресс, әкімші панелі, №7 дерекқор демонстрациялары және валюта бағамы бар.

## Жылдам іске қосу

Терминалда архивтен ашылған `course-platform` папкасына кіріңіз. Docker Desktop ашық болсын. Төмендегі командалар macOS zsh үшін:

```zsh
uname -m
docker compose version
cp -n .env.example .env
chmod 600 .env
for key in JWT_SECRET ADMIN_PASSWORD MYSQL_PASSWORD MYSQL_ROOT_PASSWORD MONGO_PASSWORD; do
  if grep -qx "${key}=" .env; then
    value="$(openssl rand -hex 24)"
    sed -i '' "s/^${key}=$/${key}=${value}/" .env
  fi
done
docker compose up --build -d
docker compose ps
docker compose logs --tail=60 api mysql mongo
curl -fsS http://127.0.0.1:3000/health
```

- Платформа — **http://127.0.0.1:3000**.
- Swagger — **http://127.0.0.1:3000/api-docs/**. OpenAPI JSON — **http://127.0.0.1:3000/api/openapi.json**.
- Admin email — `admin@qadam.test`. Құпиясөзді өз `.env` файлыңыздағы `ADMIN_PASSWORD` жолынан алыңыз. Seed алғашқы іске қосуда орындалады. Қайта шақыру: `docker compose exec api npm run seed`.
- Толық реті, Postman импорты және DataGrip — [MacBook нұсқаулығы](docs/MAC_DATAGRIP_KZ.md).
- Бұлтқа дайындау — [GitHub және Railway](docs/DEPLOYMENT_KZ.md). Бес қорғау — [жеке сценарийлер](docs/DEFENSE_KZ.md).

## Архитектура және деректер

| Бөлік | Compose ішінде | Mac / DataGrip | Қай жерде не сақталады |
|---|---|---|---|
| Express / EJS | `api:3000` | `127.0.0.1:3000` | Браузер, REST API, Swagger |
| SQLite | `/data/platform.sqlite`, `sqlite_data` | Data Source **SQLite**, `snapshots/catalog.sqlite` | Негізгі `courses`, `teachers`, `lessons`, `students`, `student_profiles`, `users`, `enrollments`, `progress` |
| MongoDB | `mongo:27017`, `mongo_data` | `127.0.0.1:27018`, `qadam_lab`, auth DB `admin` | Native `course_notes`, Mongoose `course_reviews` |
| MySQL | `mysql:3306`, `mysql_data` | `127.0.0.1:3307`, `qadam_lab` | mysql2 `workshop_sessions`, Sequelize `orm_users`, `orm_profiles`, `orm_courses`, `orm_lessons`, `orm_enrollments` |

Браузердегі **Курс қосу → SQLite → `courses`**. DataGrip-те жаңа көшірме алу үшін `docker compose exec -T api node scripts/sqlite-snapshot.cjs` ағынын файлға жазыңыз. Толық атомарлы команда нұсқаулықта. MySQL мен MongoDB-ге DataGrip тікелей қосылады. Порт немесе база атауын өзгертсеңіз, `.env` мәндерін қолданыңыз.

Алғашқы іске қосуда бастапқы SQLite схемасы мен үш курс, `users` кестесі, Mongo коллекциялары, MySQL кестелері мен байланыстары дайындалады. СӨЖ №1 архивінде дайын SQLite файлы болған жоқ. Ондағы SQL схемасы, бастапқы seed, беттер, JSON/XML, сүзгілер, ресурстарды басқару және прогресс логикасы пайдаланылды. СӨЖ №1-ден бөлек сақталған базаны көшіру жолы [MacBook нұсқаулығында](docs/MAC_DATAGRIP_KZ.md).

## Рөлдер және негізгі маршруттар

СӨЖ №2-дегі **User** рөлінің кодтағы атауы — **`customer`**. JWT жіберу пішімі — `Authorization: Bearer <token>`.

| Әрекет | Қонақ | Customer | Admin |
|---|---|---|---|
| `POST /api/register`, `POST /auth/register` және екі `login` нұсқасы | Иә | Иә | Иә |
| `GET /api/courses`, `GET /api/courses/:id`, `GET /api/teachers`, `GET /api/lessons`, XML және бағам | Иә | Иә | Иә |
| `GET /api/profile` | 401 | Өз профилі | Өз профилі |
| `POST /api/courses`, `PUT/DELETE /api/courses/:id` және оқытушы/сабақ өзгерістері | 401 | 403 | Иә |
| `/api/students` CRUD, `/api/lab/*` | 401 | 403 | Иә |
| `/api/enrollments`, `/api/progress`, `/api/enrollments/:id/summary` | 401 | Өз жазбалары | Барлық жазба |

Admin құру — сенімді seed. Ашық тіркелуде `role=admin` берілсе де, сервер `customer` тағайындайды. JWT әдепкіде 3600 секундқа беріледі. Бағам endpoint-іне бір клиентке минутына 8 сұраныс, екі тіркелу және екі login маршрутына ортақ минутына 30 сұраныс беріледі. Swagger барлық API операциясын және оның рұқсатын сипаттайды.

## Тексеру

```zsh
docker compose run --rm --build tests
docker compose run --rm --build tests npm run test:postman
docker compose exec api npm run mysql:single
```

Бірінші команда жадыдағы SQLite, жергілікті HTTP имитациясы және уақытша жаңарту файлын қолданады. Екінші команда Postman Collection-ды Newman арқылы жүгіртеді. Онда №7, №9, №10 және №8-дің қалыпты сұраныстары Compose API-ге барады. 500, 503 және 429 бөлек тест серверіне жіберіледі. СӨЖ №2 папкасы нақты Франкфуртер сервисін тексереді. Толық пакет тазадан тексерілгенде үш контейнер `healthy`, Node тесттері **20/20**, Newman **59 сұраныс / 121 тексеру** нәтижесін берді.

## Талаптардың орындалуы

| Жұмыс | PDF-тегі нақты талап | Іске асырылған файл/функция | Қалай тексеремін | Күтілетін нәтиже | Тексерілген нәтиже |
|---|---|---|---|---|---|
| №7 · MongoDB | Қосылу, қосу, оқу, жаңарту, жою, Express | `src/lab/mongo.js` → `MongoClient`, `notes`, `src/lab/index.js` | Admin, Postman №7 **Native MongoDB** және DataGrip `course_notes` | 201 → 200 → 200 → 204 → 404 | Newman барлық бес статус пен өрістерді растады |
| №7 · Mongoose | Қосылу, Schema, CRUD және Express | `src/lab/mongo.js` → `createConnection`, `CourseReview`, `reviews` | Admin, Postman №7 **Mongoose** және `course_reviews` | 201 → 200 → 200 → 204 → 404 | Newman барлық бес статус пен өрістерді растады |
| №7 · mysql2 | Жеке connection, query, close, Promise API | `scripts/mysql-single.cjs` → `createConnection`, `execute`, `end` | `docker compose exec api npm run mysql:single` | 12 → 18 орын, жойылған 1, қалған 0 | Скрипт және MySQL контейнері арқылы тексерілді |
| №7 · mysql2 | Негізгі CRUD, параметрлер, pool және Express | `src/lab/mysql.js` → `createPool`, `execute(sql, values)` | Postman №7 **mysql2 pool**, `workshop_sessions` | 201 → 200 → 200 → 204 → 404 | Newman арқылы расталды |
| №7 · Sequelize | Қосылу, модельдер, сұраныстар, CRUD және Express | `src/lab/sequelize.js` → `authenticate`, `sync`, `courses` | Postman №7 **Sequelize** және `orm_courses` | 201 → 200 → 200 → 204 → 404 | Newman арқылы расталды |
| №7 · Sequelize | 1:1, 1:N және N:M | `src/lab/sequelize.js` → `hasOne`, `hasMany`, `belongsToMany`, `include` | **Sequelize · үш байланыс**, нұсқаулықтағы үш SELECT | Әлиде профиль және ≥2 курс, REST курсында ≥2 сабақ пен ≥2 тыңдаушы | Бірге оқылған өрістер Newman арқылы расталды |
| №8 | Модель валидациясы және үш қабат | `public/app.js`, `views/account.ejs`, `src/auth.js`, `src/service.js`, `src/lab/index.js`, DB шектеулері | Браузердегі required, email және баға, Node тесттеріндегі тип/аралық/SQL | Клиентте кері байланыс, серверде 400, DB-де CHECK/FK/UNIQUE | Node және браузер тексерулері өтті |
| №8 | 400, 401, 403, 404, 409, 422, 429, 500, 503 | `src/errors.js`, `routes/api.js`, `tests/fixture.cjs` | Postman №8, Node тесттері | Тиісті HTTP және `success:false`, `code`, `message` | Тоғыз статус расталды, 500/503 имитацияда |
| №9 | Тіркелу, login, міндетті өрістер, email бірегейлігі, bcrypt, JWT | `src/auth.js`, `src/app.js`, `db/schema.sql` | 1–5 тест, Postman №9, браузердің /account беті | 201, 400, 200+JWT, 401, 401 | 1–5 өтті, екі alias тексерілді |
| №9 | Bearer тақырыбы, JWT қолтаңбасы, мерзімі, `req.user` | `src/auth.js` → `authenticate` | Токенсіз, жалған және мерзімі өткен JWT, жұмыс істейтін профиль | 401/401/401 және 200 | Node тесттері өтті |
| №10 | Ашық ресурс, профиль, admin POST/PUT/DELETE және рөлдер | `routes/api.js`, `requireRole`, `views/manage.ejs` | 6–10, браузерде add → edit → delete | 200, 403, 201, 200, 401 | 6–10 өтті. Браузердегі жоюдан соң API 404 және SQLite жолы жоқ |
| №10 | Customer өз дерегін ғана басқарады | `routes/api.js` → `owns`, `accountRows` | Екі customer арқылы тізім, PUT/DELETE және progress | Өзінікі 200, бөтен жазбаға 403 | Node және Postman арқылы расталды |
| СӨЖ №2 | `/auth/*`, JWT, RBAC және сыртқы HTTP сервисі | `src/auth.js`, `routes/api.js`, `src/integration.js` | Login, профиль, KZT бағамы, таймаут имитациясы | 200 нақты бағам; 503 имитация | Frankfurter KZT → USD қайтарды; таймаут тесті өтті |
| СӨЖ №2 | Swagger/OpenAPI және Postman | `src/openapi.js`, `docs/openapi.json`, `postman/*.json` | Swagger Authorize → профиль, Postman жинағы | 200, қойылған тексерулер өтеді | Swagger Bearer 200; Newman 59/59, 121/121 |
| СӨЖ №2 | GitHub, орналастыру, env, сыртқы тексеру | `railway.toml`, `docs/DEPLOYMENT_KZ.md`, `Dockerfile` | GitHub → Railway → /health, каталог, login, профиль, Swagger | Қоғамдық URL және сыртқы тест нәтижелері | Жариялау үшін жарамды GitHub/Railway аккаунты қажет |
| СӨЖ №2 | README, PDF есеп, қорғау | `README.md`, `docs/SOZH2_Report_KZ.pdf`, `docs/DEFENSE_KZ.md` | Файлдарды ашу | Қазақша есеп және бес қорғау сценарийі | PDF беттері, қаріптер, суреттер және кестелер тексерілді |

№7 PDF-інің екі беті көрініс бойынша тексерілді. Тарау сілтемелері MongoDB, mysql2 және Sequelize болып бөлінеді. №8 кестесі және №9–10 біріктірілген PDF-тегі он сценарий жеке тексерілді. Үш дәрістегі драйвер мен ORM, үш қабатты валидация және JWT/RBAC түсіндірмелері код пен қорғау материалдарында қолданылды.

## Final submission / Windows

See [START_HERE_RU.md](START_HERE_RU.md) for the local checks, GitHub CI, Railway deployment and public verification.
