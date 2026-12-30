// Віддає index.html і пересилає розмову до Claude. Ключ API лишається тут, на сервері.
import http from "node:http"
import { readFileSync } from "node:fs"
import { createHash, timingSafeEqual } from "node:crypto"
import Anthropic from "@anthropic-ai/sdk"

const PORT = Number(process.env.PORT) || 3000
const CODE = process.env.ACCESS_CODE || ""
const PER_MINUTE = Number(process.env.REQUESTS_PER_MINUTE) || 20
if (CODE.length < 8) {
  console.error("Задай ACCESS_CODE (щонайменше 8 символів). Без нього будь-хто з адресою сторінки витрачав би твої кошти.")
  process.exit(1)
}

const client = new Anthropic({ timeout: 50_000, maxRetries: 1 })
const source = readFileSync(new URL("./index.html", import.meta.url), "utf8")
const page = source.replace("const AI_URL = '';", "const AI_URL = 'api/ask';")
const files = Object.fromEntries([
  ["manifest.webmanifest", "application/manifest+json"], ["sw.js", "text/javascript"],
  ["icon-180.png", "image/png"], ["icon-192.png", "image/png"], ["icon-512.png", "image/png"],
].map(([name, type]) => ["/" + name, { type, data: readFileSync(new URL("./" + name, import.meta.url)) }]))
const persona = source.match(/const PERSONA = `([^`]+)`/)?.[1]
if (page === source || !persona) throw new Error("index.html не містить AI_URL або PERSONA")

const sha = (s) => createHash("sha256").update(s).digest()
const allowed = (req) => {
  try { return timingSafeEqual(sha(decodeURIComponent(req.headers["x-access-code"] || "")), sha(CODE)) } catch { return false }
}

let recent = []
const tooMany = () => {
  const now = Date.now()
  recent = recent.filter((t) => now - t < 60_000)
  return recent.length >= PER_MINUTE || !recent.push(now)
}

const json = (res, status, body) => {
  if (res.destroyed || res.headersSent) return
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(body))
}

async function readBody(req) {
  const parts = []
  let size = 0
  for await (const part of req) {
    if ((size += part.length) > 200_000) return null
    parts.push(part)
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")) } catch { return null }
}

const valid = (m) =>
  Array.isArray(m) && m.length % 2 === 1 && m.length <= 21 &&
  m.every((x, i) => x?.role === (i % 2 ? "assistant" : "user") && typeof x.content === "string" && x.content.trim() && x.content.length <= 8000)

async function ask(req, res) {
  if (!allowed(req)) return json(res, 401, { error: "Потрібен код доступу. Відкрий сторінку так: адреса, решітка, код." })
  const messages = (await readBody(req))?.messages
  if (!valid(messages)) return json(res, 400, { error: "Не вдалося прочитати запит. Скажи: забудь розмову, і спробуй ще раз." })
  if (tooMany()) return json(res, 429, { error: "Забагато запитів. Зачекай хвилинку." })

  // Людина перебила асистентку: не платимо за непотрібну відповідь
  const stop = new AbortController()
  res.on("close", () => { if (!res.writableEnded) stop.abort() })
  try {
    const answer = await client.beta.messages.create({
      model: process.env.CLAUDE_MODEL || "claude-opus-5-6",
      max_tokens: 16000,
      output_config: { effort: "low" }, // голосова розмова: важлива швидкість
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: persona,
      messages: messages.map(({ role, content }) => ({ role, content })),
    }, { signal: stop.signal })
    if (answer.stop_reason === "refusal") return json(res, 200, { reply: "На це я не можу відповісти. Спитай щось інше." })
    json(res, 200, { reply: answer.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim() })
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) return
    console.error("Claude:", e.status ?? "", e.message)
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return json(res, 502, { error: "Сервер не має доступу до Claude. Перевір ключ API." })
    if (e instanceof Anthropic.RateLimitError) return json(res, 429, { error: "Claude зараз перевантажений запитами. Зачекай хвилинку." })
    if (e instanceof Anthropic.BadRequestError) return json(res, 502, { error: "Claude відхилив запит. Подробиці в журналі сервера." })
    json(res, 502, { error: "Не вдалося зв’язатися з Claude. Спробуй трохи згодом." })
  }
}

http.createServer((req, res) => {
  const path = (req.url || "/").split("?")[0]
  if (req.method === "POST" && path === "/api/ask") {
    return ask(req, res).catch((e) => { console.error(e.message); json(res, 500, { error: "Помилка сервера." }) })
  }
  if (req.method === "GET" && (path === "/" || path === "/index.html")) {
    return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Frame-Options": "DENY" }).end(page)
  }
  if (req.method === "GET" && Object.hasOwn(files, path)) {
    return res.writeHead(200, { "Content-Type": files[path].type, "Cache-Control": "no-cache" }).end(files[path].data)
  }
  res.writeHead(404).end()
}).listen(PORT, () => console.log(`Іскра слухає порт ${PORT}`))
