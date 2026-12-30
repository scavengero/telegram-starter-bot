# Іскра, голосовий асистент

`index.html` працює і сам, але лише з вбудованими командами. `server.js` додає розмову з Claude і тримає ключ API на сервері.

```bash
cd voice-assistant
npm install
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
ACCESS_CODE=довгий-власний-код npm start
```

На телефоні відкрий `https://адреса/#довгий-власний-код` один раз: сторінка запам'ятає код. Мікрофон працює лише через https (або на localhost).

| Змінна | Значення |
| --- | --- |
| `ANTHROPIC_API_KEY` | ключ із Claude Console; на хостингу обов'язковий |
| `ACCESS_CODE` | обов'язковий, від 8 символів; без нього сторонні витрачали б твої кошти |
| `CLAUDE_MODEL` | модель, типово `claude-opus-5-6` |
| `REQUESTS_PER_MINUTE` | обмеження запитів, типово 20 |
| `PORT` | порт, типово 3000 |

Запуск на хостингу: коренева папка `voice-assistant`, команда `npm start`. Це окремий застосунок, з ботом у корені репозиторію він не пов'язаний.

## Встановлення на телефон без сервера

Папка працює на будь-якому статичному https-хостингу, наприклад GitHub Pages: Settings, Pages, Deploy from a branch, потрібна гілка, папка `/ (root)`. Адреса буде `https://<користувач>.github.io/<репозиторій>/voice-assistant/`. Кнопка «Встановити» додає іконку на екран, а кнопка «ШІ» приймає власний ключ API, який лишається лише в браузері телефона.
