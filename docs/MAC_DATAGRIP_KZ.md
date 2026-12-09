# MacBook Air M5 және DataGrip

Нұсқаулықтағы әдепкі порттар: браузер 3000, MySQL 3307, MongoDB 27018. Порт ауыстырылса, URL мен DataGrip-тегі портты да түзетіңіз.

## 1. Terminal және Docker

Finder → Applications → Utilities → Terminal ашыңыз. **Папка** маңызды емес. Docker Desktop for Mac нұсқасынан Apple Silicon пакетін орнатып, Docker Desktop-ты ашыңыз. Сосын:

```zsh
uname -m
docker version
docker compose version
```

**Не үшін:** Mac архитектурасы, Docker daemon және Compose plugin тексеріледі. **Сәтті белгісі:** `arm64`, Docker Client және Server, одан кейін Compose нұсқасы. Docker Server шықпаса, Docker Desktop іске қосылғанын күтіңіз. Бөлек host Node.js немесе дерекқор орнатудың қажеті жоқ.

## 2. Жоба папкасы және .env

**Папка:** жүктелген архивті Finder-де ашып, Terminal-ға `course-platform` папкасын сүйреп апару арқылы нақты жолын алыңыз. Мысалы:

```zsh
cd ~/Downloads/course-platform
pwd
ls -l compose.yaml package-lock.json
cp -n .env.example .env
chmod 600 .env
for key in JWT_SECRET ADMIN_PASSWORD MYSQL_PASSWORD MYSQL_ROOT_PASSWORD MONGO_PASSWORD; do
  if grep -qx "${key}=" .env; then
    value="$(openssl rand -hex 24)"
    sed -i '' "s/^${key}=$/${key}=${value}/" .env
  fi
done
docker compose config --quiet
```

**Не үшін:** бірінші іске қосуға әр қызметтің жеке құпиясын дайындау. **Сәтті белгісі:** екі жоба файлы табылып, `config --quiet` үнсіз аяқталады. Құпиясөзді жеке қарау үшін `nano .env` ашыңыз. Mac-та Mongo URI үшін автоматты жасалған hex мәнін пайдаланыңыз. Қолмен берген URI құпиясөзіндегі `@:/?#%` таңбалары URL-кодтауды талап етеді. Алғашқы старттан кейін MySQL/Mongo құпиясын осы файлда жай ғана өзгерту бұрынғы volume ішіндегі тіркелгіні өзгертпейді.

## 3. Қызметтерді көтеру

**Папка:** `course-platform` түбірі.

```zsh
docker compose up --build -d
docker compose ps
docker compose logs --tail=60 api mysql mongo
curl -fsS http://127.0.0.1:3000/health
```

**Не үшін:** API базалардың healthcheck-і аяқталғанда іске қосылады. **Сәтті белгісі:** `api`, `mysql`, `mongo` үшеуі `healthy`, API логында «Qadam Courses дайын», health жауабы `{"success":true,"status":"ready"}`. Порт бос болмаса `.env` ішіндегі `*_PUBLISHED_PORT` мәнін өзгертіңіз, содан кейін Compose командасын қайталаңыз.

| Қызмет | API контейнерінен | Mac-тағы қосылу |
|---|---|---|
| API | `api:3000` (басқа Compose сервисі) | `127.0.0.1:3000` |
| MySQL | `mysql:3306` | `127.0.0.1:3307` |
| MongoDB | `mongo:27017` | `127.0.0.1:27018` |
| SQLite | `/data/platform.sqlite` | Төмендегі SQLite snapshot файлы |

## 4. Demo және admin

**Папка:** жоба түбірі.

```zsh
docker compose exec api npm run seed
curl -fsS http://127.0.0.1:3000/api/courses
```

**Не үшін:** бастапқы кестелерді, коллекцияларды, байланыстарды және admin-ді API старты өзі дайындайды. Команда seed-ті қайталап тексеруге арналған. **Сәтті белгісі:** `Admin дайын: #…`, каталогта `node-rest`, `python-data` және `web-ui` бар. Seed admin-нің бар құпиясөзін немесе рөлін қайта жазбайды. Алғашқы email — `admin@qadam.test`.

СӨЖ №1-ден бөлек сақталған SQLite базаңыз болса, бастапқы қолданбаны тоқтатып, таза жеке backup алыңыз. `/usr/bin/sqlite3 /ескі/жол/platform.sqlite '.backup /қауіпсіз/жол/sozh1-backup.sqlite'` сол файлды жасайды. Бұрын іске қосылмаған бөлек Compose жобасына ғана импорттаңыз:

```zsh
docker compose -p qadam-legacy-initial build api
docker compose -p qadam-legacy-initial run --rm --no-deps -T api node scripts/import-legacy.cjs < /қауіпсіз/жол/sozh1-backup.sqlite
docker compose -p qadam-legacy-initial up -d
```

Әдепкі порттары бір мезетте тек бір жобаға бос болуы керек. Импорт командасы қолданыстағы `platform.sqlite` файлын үстінен жазудан бас тартады. Сәтті болса API стартында бар кестелер мен ID-лер сақталып, `users` кестесі қосылады. Бар студент email-ін автоматты түрде ашық тіркелгіге байланыстырмайды. Сол арқылы бұрынғы жазылуды бөгде адам иелене алмайды.

## 5. Браузер

**Папка:** браузер қадамы. `http://127.0.0.1:3000` → **Кіру**. Жаңа email арқылы тіркеліңіз, сол email және құпиясөзбен кіріңіз. Каталогтан жарияланған курсты ашып **Курсқа жазылу** басыңыз. **Оқу прогресі** бетінен сабаққа белгі қойып, кейін бас тартуға болады. **Сәтті белгісі:** профильде «Тыңдаушы», жазылу тізімінде өз курсыңыз және прогресс көрінеді. Admin үшін аккаунттан шығып, `.env` мәндерімен кіріңіз. **Басқару** мәзірінде **Курс қосу**, **Өңдеу**, **Жою** көрінеді.

## 6. Postman

**Папка:** файлдар `course-platform/postman/` ішінде. Жинақ пен Environment үшін Postman Desktop-та аккаунтқа кіріңіз. **Lightweight API Client** жеке сұраныстарды жіберуге болады. Postman → **Import** арқылы `Qadam.postman_collection.json` және `Qadam.local.postman_environment.json` файлдарын ашыңыз. Жоғарғы жақтан **Qadam · Docker Compose** ортасын таңдаңыз. `adminEmail` және `adminPassword` жергілікті мәндерін `.env`-ден енгізіңіз. `baseUrl` әдепкіде `http://127.0.0.1:3000`. Web Postman қолдансаңыз, localhost үшін Desktop Agent таңдаңыз.

500/503/429 сұраныстарына екінші Terminal терезесінде жоба түбірінен уақытша сервер көтеріңіз:

```zsh
docker compose run --rm --build -p 127.0.0.1:3011:3011 tests node tests/fixture.cjs
```

`fixtureUrl=http://127.0.0.1:3011`. **Сәтті белгісі:** «№8 тест ортасы дайын». Postman **Run collection** ретін сақтаңыз: **№9 → №10 → №7 → №8 → СӨЖ №2**. Алғашқы сұраныс бірегей тест email жасайды. Login токендерді, №10 admin POST `courseId` мәнін автоматты сақтайды. Жою тек сол айналымда қосылған курсты жояды. 429 уақытша сервердің бағам маршрутына ғана әсер етеді. №8-ді қайта бастарда тест серверін Control+C арқылы тоқтатып, қайта көтеріңіз немесе бір минут күтіңіз. **Сәтті белгісі:** 59 сұраныс және 121 жасыл тексеру. №7-де DataGrip көрсету үшін Runner орнына әр сұранысты жеке **Send** басыңыз және 201/200-ден кейін кідіріңіз. Тест жинағына бастапқы мұғалім ID 1, жарияланған курс ID 1 және жабық курс ID 3 қажет. Таза тест жобасының командасы №9 бөлімде.

## 7. Swagger

**Папка:** браузер. `http://127.0.0.1:3000/api-docs/` ашыңыз. Postman-да №9 login жіберіңіз. Жауаптағы `token` мәнін көшіріңіз. Swagger-де **Authorize**, мән өрісіне JWT-тің өзін қойып, **Authorize → Close** басыңыз. **GET /api/profile → Try it out → Execute**. **Сәтті белгісі:** 200 және `user.role`. `POST /api/courses` үшін admin JWT қолданыңыз. Скриншотқа токен немесе Swagger curl пәрменіндегі Authorization тақырыбын түсірмеңіз.

## 8. DataGrip

### MySQL

DataGrip → **File → New → Data Source → MySQL**, немесе **Database Explorer → + → Data Source → MySQL**. **General**:

| Өріс | Мәні |
|---|---|
| Host | `127.0.0.1` |
| Port | `MYSQL_PUBLISHED_PORT`, әдепкі `3307` |
| User | `MYSQL_USER`, әдепкі `qadam` |
| Password | `.env` ішіндегі `MYSQL_PASSWORD` |
| Database | `MYSQL_DATABASE`, әдепкі `qadam_lab` |

**Download missing driver files → Test Connection → OK**. **Schemas** қойындысынан `qadam_lab` схемасына құсбелгі қойыңыз. Explorer → `qadam_lab → tables` ашыңыз. Құрылым шықпаса **Refresh/Synchronize** басыңыз және `docker compose ps`, `docker compose logs --tail=60 api mysql` тексеріңіз. Кесте ашық тұрса, оның құрал жолағындағы **Refresh** белгісін басыңыз. SQL Console-де мына дайын сұраныстарды орындаңыз:

```sql
SELECT id, title, seats FROM workshop_sessions ORDER BY id DESC;
SELECT id, title, seats FROM workshop_sessions WHERE id = 1;
SELECT id, title, slug FROM orm_courses WHERE slug = 'orm-rest';

SELECT u.email, p.bio
FROM orm_users u JOIN orm_profiles p ON p.user_id = u.id
WHERE u.email = 'ali@orm.example';

SELECT c.slug, l.title
FROM orm_courses c JOIN orm_lessons l ON l.course_id = c.id
WHERE c.slug = 'orm-rest' ORDER BY l.id;

SELECT u.email, c.slug
FROM orm_users u
JOIN orm_enrollments e ON e.user_id = u.id
JOIN orm_courses c ON c.id = e.course_id
ORDER BY u.email, c.slug;
```

ID 1 — seed. №7 **mysql2 pool · қосу** жауабынан `id` алып, `WHERE id = 1` орнына қойыңыз. Өңдеу және жоюдан кейін сол сұранысты қайталаңыз. ORM CRUD үшін `orm_courses` кестесінде де жауаптағы ID-ді қолданыңыз. `orm_enrollments` нәтижесінде Әли екі курсқа, `orm-rest` екі тыңдаушыға байланысқанын көрсетіңіз.

### MongoDB

**Database Explorer → + → Data Source → MongoDB** таңдаңыз. **General**:

| Өріс | Мәні |
|---|---|
| Host | `127.0.0.1` |
| Port | `MONGO_PUBLISHED_PORT`, әдепкі `27018` |
| Authentication | User & Password, authentication DB `admin` |
| User | `MONGO_USER`, әдепкі `qadam` |
| Password | `.env` ішіндегі `MONGO_PASSWORD` |
| Database | `MONGO_DATABASE`, әдепкі `qadam_lab` |

URI таңдасаңыз: `mongodb://qadam:<құпиясөз>@127.0.0.1:27018/qadam_lab?authSource=admin&directConnection=true`. **Download missing driver files → Test Connection → OK**. **Schemas/Databases** ішінен `qadam_lab` таңдаңыз. Explorer-де **collections → course_notes / course_reviews** ашыңыз. База атауы ғана көрінсе DB таңдалғанын тексеріп, **Refresh/Synchronize** басыңыз. API іске қосылмаса init орындалмайды, сондықтан логтарды және health-ті тексеріңіз. DataGrip Mongo Query Console:

```javascript
db.getSiblingDB("qadam_lab").course_notes.find({ _id: ObjectId("650000000000000000000001") })
db.getSiblingDB("qadam_lab").course_reviews.find({ _id: ObjectId("650000000000000000000002") })
```

Postman-нан келген нақты `_id` мәнін осы 24 таңбаның орнына қойыңыз. PUT-тен кейін қайта орындап `title` өзгерісін, DELETE-тен кейін бос нәтижені көрсетіңіз. Ашық коллекцияның құрал жолағындағы **Refresh** батырмасы да деректі қайта оқиды.

### Негізгі платформа — SQLite және браузердегі толық цикл

Қорғауда браузерден қосылған курс **SQLite `courses`** кестесінде көрсетіледі. SQLite файлдық база болғандықтан, Docker Desktop volume ішіндегі тікелей файл жолы macOS DataGrip процесіне көрінбейді. Төмендегі пәрмен консистентті read-only snapshot жасайды. Әр өзгерістен соң пәрменді қайта орындап, DataGrip қосылымын жаңартыңыз.

**Папка:** жоба түбірі. Осы функцияны Terminal-ға бір рет қойыңыз:

```zsh
snapshot() {
  umask 077
  mkdir -p snapshots
  docker compose exec -T api node scripts/sqlite-snapshot.cjs > snapshots/catalog.next.sqlite &&
    mv -f snapshots/catalog.next.sqlite snapshots/catalog.sqlite
}
snapshot
```

DataGrip → **+ → Data Source → SQLite → File** арқылы жобаның `snapshots/catalog.sqlite` файлын көрсетіңіз. Драйверді жүктеп, **Test Connection → OK**. Қолжетімді болса **Options → Read-only** қойыңыз. **Schemas** ішінен `main`, Explorer-ден **main → tables → courses** ашыңыз. SQLite snapshot файлында жүйе деректері бар. Оны жариялау немесе Git-ке қосу қажет емес.

1. Браузерде admin кіріп **Басқару → Курстар → Курс қосу** ашыңыз. Мысал: атауы «Қорғау курсы», slug `defense-browser-2026`, кемінде 10 таңбалы сипаттама, оқытушы Айдана, санат «Бағдарламалау», баға 18000, ұзақтығы 12 сағат, күйі «Жарияланған». Тізімдегі жаңа `#ID`-ді жазып алыңыз.
2. Terminal-да `snapshot`. DataGrip-та SQLite дереккөзін **Disconnect** жасап, қайта **Connect** етіңіз. Атомарлы ауыстырылған жаңа файл осы кезде ашылады. SQL Console-де `SELECT id, title, slug, price, status FROM courses WHERE id = 5;` жіберіңіз. `5` орнына жаңа ID қойыңыз.
3. Браузерде сол жазбаға **Өңдеу** басып атауын өзгертіңіз. `snapshot` → қайта қосылу → сол SELECT. **Сәтті белгісі:** ID бұрынғыдай, атауы жаңа.
4. Браузерде сабақ/жазылу қосылмаған сол демонстрациялық курсты ғана **Жою** арқылы жойыңыз. `curl -i http://127.0.0.1:3000/api/courses/5` пәрменіне нақты ID қойыңыз. Қайта snapshot алыңыз. **Сәтті белгісі:** API 404/`NOT_FOUND`, сол SELECT 0 жол.
5. Терезелерді қатар қойып, браузердің ID-і мен SQLite SELECT нәтижесін көрсетіңіз. №7 дерегі үшін жоғарыдағы MySQL/MongoDB тікелей қосылымдарын ашыңыз.

## 9. Тоқтату және таза тест

**Папка:** жоба түбірі. Қосылған, жойылмаған курс ID-ін жазып алыңыз.

```zsh
docker compose down
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:3000/api/courses/1
```

**Не үшін:** named volume ішінде үш база да сақталады. **Сәтті белгісі:** жаңадан қосылған өз ID-іңізді соңғы URL-ге қойғанда 200, бұрынғы атауы қайтады. Басқа жоба мен volume-ды жоймай таза тексеру:

```zsh
API_PUBLISHED_PORT=3100 MYSQL_PUBLISHED_PORT=3317 MONGO_PUBLISHED_PORT=27028 \
  docker compose -p qadam-clean up --build -d
API_PUBLISHED_PORT=3100 MYSQL_PUBLISHED_PORT=3317 MONGO_PUBLISHED_PORT=27028 \
  docker compose -p qadam-clean run --rm --build tests npm run test:postman
API_PUBLISHED_PORT=3100 MYSQL_PUBLISHED_PORT=3317 MONGO_PUBLISHED_PORT=27028 \
  docker compose -p qadam-clean down
```

Таза жоба үшін Postman `baseUrl` мәні 3100, DataGrip порттары 3317 және 27028 болады. `down -v` базаларды жояды. Күнделікті тоқтату үшін `down` жеткілікті.
