# Орындалған тексерулер

2026-12-04. Linux x64, Docker Compose бөлек `qadam-verify` жобасы. Бастапқы build бос volume-дардан орындалды. Cloud проксиіне арналған уақытша CA Compose override арқылы берілді. Бұл файлдар мен Cloud сертификаты тапсыру архивіне кірмейді. macOS нұсқаулығы стандартты Docker Desktop параметрлерін қолданады.

| Тексеру | Нәтиже |
|---|---|
| `docker compose run --rm --build tests` | 20 тест, 0 қате |
| `docker compose run --rm tests npm run test:postman` | 59 сұраныс, 121 ассерция, 0 қате |
| Postman Desktop | Токенсіз 401, шынайы KZT → USD 200, оқшауланған ішкі ақау 500 |
| Chromium | Admin курс №9: 201/200/200, кейін GET 404. SQLite snapshot: қосылған, жаңартылған, жойылған |
| Chromium | Customer тіркелді, курсқа жазылды, прогресс 33%, кейін бас тартты |
| Swagger UI | Authorize → GET /api/profile → 200, admin |
| Compose persistence | Курс №8, екі Mongo құжаты, MySQL workshop және ORM курсы сақталды, seed саны өзгермеді |
| Node/MySQL/Mongo клиенттері | Тура жарияланған 127.0.0.1 порттары, SELECT және ObjectId сүзгілері өтті |
| Legacy CLI | СӨЖ №1 backup импортталып, бар файлды үстінен жазу бұғатталды |
| OpenAPI | 3.0.3 экспорт пен динамикалық құжат сәйкес |
| MacBook DataGrip | GUI-ді пайдаланушы келісімі бөгеді. База сұраныстары және SQLite snapshot тексерілді |

`node-container.txt` және `newman-container.txt` — тексерудің қауіпсіз мәтін нәтижелері. `browser-results.json` және `database-results.json` — SQLite, MySQL және Mongo тексерулерінің ID-лері мен бақыланған мәндері. `frankfurter-provider.json` — провайдер жауабы, `frankfurter-compose.json` — сол бағам қолданылған Express жауабы. Скриншоттар — Chromium және Postman Desktop терезелерінің нақты түсірілімдері.
