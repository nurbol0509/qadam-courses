# GitHub және Railway

Бұл жоба бір API контейнерінде жұмыс істейді. SQLite үшін тұрақты volume, №7 маршруттары үшін тұрақты MySQL және MongoDB қажет. Тексеру кезінде GitHub CLI-ге берілген токен жарамсыз болды және Railway аккаунты қосылмаған. Төмендегі экрандар жариялау үшін дайындалған. Қоғамдық URL Railway домені жасалып, сырттан тексерілгеннен кейін есепке енгізіледі.

## 1. GitHub репозиторийін дайындау

GitHub → **New repository** → атау `qadam-courses`. Қолжетімділікті оқытушыға қалай бересіз, соған қарай таңдаңыз. Бос репозиторий жасаңыз, README немесе .gitignore-ды GitHub-та алдын ала қоспаңыз. Жоба түбірінде:

```zsh
git init -b main
git add .
git status --short
git commit -m "Extend Qadam Courses with labs 7–10 and SOZH 2"
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

`YOUR_GITHUB_REPOSITORY_URL` орнына GitHub **Quick setup** берген нақты URL-ді қойыңыз. `git status` ішінде `.env`, `snapshots/`, `data/` және `node_modules/` жоқ екенін қарап алыңыз. Қосылған репозиторийге оқытушыға керек рұқсатты беріңіз.

## 2. Railway жобасы

1. Railway → **New Project → Deploy from GitHub repo**. `qadam-courses` репозиторийін таңдаңыз. Service атауын `api` деп қойыңыз. Railway түбірдегі `Dockerfile` және `railway.toml` файлдарын табады.
2. Жобаға **New → Docker Image → mysql:8.4** қосыңыз. Атауы `mysql`. **Volumes → Add Volume**, mount path `/var/lib/mysql`. **Variables** ішіне `MYSQL_DATABASE=qadam_lab`, `MYSQL_USER=qadam`, бөлек `MYSQL_PASSWORD` және `MYSQL_ROOT_PASSWORD` қойыңыз. TCP Proxy қажет емес.
3. **New → Docker Image → mongo:8.0**, атауы `mongo`. Volume mount path `/data/db`. Variables ішіне `MONGO_INITDB_ROOT_USERNAME=qadam`, `MONGO_INITDB_ROOT_PASSWORD` қойыңыз. Құпиясөзді hex түрде жасаңыз. Егер Atlas қолдансаңыз, соған тағайындалған DB user және `mongodb+srv://…` URI қолданыңыз.
4. **api → Volumes → Add Volume**. Mount path `/data`. API реплика саны бір болсын. SQLite әр репликаға бөлек бөлінбеуі және volume бір контейнерге тіркелуі үшін бұл маңызды.
5. **api → Variables** ішіне төмендегі кестені енгізіңіз. MySQL және MongoDB қызметтерінің **Settings → Networking → Private Networking** бөлімінен нақты private host атауларын көшіріңіз. Қызметтер бір Railway project және environment ішінде болсын. Қажет болса DB қызметтерін бірінші Deploy етіп, логтарында қосылуға дайын болғанын күтіңіз, содан кейін API-ді redeploy етіңіз.

| Айнымалы | Railway API қызметіндегі мән | Docker Compose айырмасы |
|---|---|---|
| `PORT` | `3000` немесе Railway тағайындаған порт | Compose контейнер ішінде 3000 |
| `DB_PATH` | `/data/platform.sqlite` | Railway volume mount, Compose named volume |
| `JWT_SECRET` | жаңа `openssl rand -hex 32` нәтижесі | Mac демо құпиясынан бөлек |
| `JWT_TTL_SECONDS` | `3600` | Кодтың әдепкі мәні де 3600 |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Таңдалған email, аты және жаңа ұзын құпиясөз | Compose `.env` мәндерін береді |
| `LAB_ENABLED`, `LAB_DEMO` | `true`, `true` | Compose автоматты береді |
| `MYSQL_HOST`, `MYSQL_PORT` | MySQL private hostname, `3306` | Compose `mysql:3306` |
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | MySQL service Variables мәндері | Compose сол `.env`-ден береді |
| `MONGO_DATABASE` | `qadam_lab` | Compose сол `.env`-ден алады |
| `MONGO_URI` | `mongodb://qadam:<кілт>@<mongo-private-host>:27017/qadam_lab?authSource=admin` | Compose `mongo:27017` атауын қолданып жинайды |
| `RAILWAY_RUN_UID` | `0` — volume иесін іске қосу скрипті дайындайды, Express UID 1000 арқылы жүреді | Compose Dockerfile-дегі `USER node` қолданады |
| `TRUST_PROXY_HOPS` | `1`, API-ге кіретін жалғыз hop Railway public proxy болғанда | Compose-де әдепкі 0 |

Егер Railway Mongo private желісі IPv6 ғана берсе, контейнердің **Start Command** өрісіне `mongod --bind_ip_all --ipv6 --auth` қойып, private ішкі қосылымды қайта тексеріңіз. Railway-дің volume режимінде `railway.toml` іске қосатын `deploy/railway-start.sh` скрипті `/data` иесін UID:GID **1000:1000** қылып, Express-ті сол пайдаланушымен бастайды. Локал Docker-де `/data` каталогының иесін Dockerfile орнатады. Базаларға қоғамдық TCP порт шығарылмайды. Қорғаудағы DataGrip локал Compose-қа қосылады.

6. **api → Settings → Networking → Generate Domain**, target port 3000 (өз `PORT` мәніңізбен сәйкес). **Deployments** бетінде healthcheck жасыл болған соң домен URL-ін көшіріңіз.

## 3. Доменді сырттан тексеру

Mac Terminal-да, кез келген папкада `base` мәніне Railway көрсеткен нақты HTTPS URL-ді қойыңыз:

```zsh
base='PASTE_RAILWAY_HTTPS_URL'
curl -fsS "$base/health"
curl -fsS "$base/api/courses"
curl -fsS "$base/api-docs/" -o /dev/null -w '%{http_code}\n'
```

Postman Environment-тің жеке көшірмесіне `baseUrl` пен admin мәндерін енгізіңіз. `POST /auth/login` → 200 және JWT, `GET /api/profile` → 200 әрі өз рөлі, Bearer тақырыбын алып қайталасаңыз → 401. Қонақ каталогы → 200 және JSON массиві. Swagger интерактивті беті → 200, Authorize → профиль. `GET /api/courses/1/price/USD` нақты бағамды тексереді. Қажет болса №7 **Sequelize · үш байланыс** және MySQL/Mongo оқу сұраныстарын admin токенімен тексеріңіз. Ағымдағы Mac Postman-дағы 500/503/429 тек жергілікті fixture арқылы көрсетіледі.

Провайдер әр деплойдан соң SQLite volume-ды қайта тіркегенін тексеру үшін бір сынақ курс жасаңыз, ID-ін жазыңыз, redeploy етіңіз, сосын сол ID-ді GET арқылы оқыңыз. Репозиторий, қызмет және Swagger үшін есепке тек нақты ашылған URL-ді енгізіңіз.

Railway ресми нұсқаулығы: [Volumes](https://docs.railway.com/volumes) және [Private Networking](https://docs.railway.com/reference/private-networking).
