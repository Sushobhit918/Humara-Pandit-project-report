const http = require("node:http");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { URL } = require("node:url");

function loadEnvFile(file) {
  if (!fsSync.existsSync(file)) return;
  const lines = fsSync.readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(__dirname, ".env"));
loadEnvFile(path.join(__dirname, ".env.example"));

const PORT = Number(process.env.PORT || 4173);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-flash-latest"];
const ROOT = __dirname;
const DIST_DIR = path.join(ROOT, "dist");
const PUBLIC_DIR = path.join(ROOT, "public");
const STATIC_DIR = process.env.SERVE_REACT === "1" ? DIST_DIR : PUBLIC_DIR;
const DATA_DIR = path.join(ROOT, "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const SEED_PATH = path.join(DATA_DIR, "seed.json");
const TRAINING_PATH = path.join(DATA_DIR, "training.json");
let storeCache = null;
let trainingCache = null;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

async function ensureStore() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(STORE_PATH);
  } catch {
    const seed = await fs.readFile(SEED_PATH, "utf8");
    await fs.writeFile(STORE_PATH, seed, "utf8");
  }
  storeCache = await readJson(STORE_PATH);
  trainingCache = await readJson(TRAINING_PATH);
}

async function readJson(file) {
  const content = await fs.readFile(file, "utf8");
  return JSON.parse(content);
}

async function writeJson(file, data) {
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function saveStore() {
  await writeJson(STORE_PATH, storeCache);
}

async function saveTraining() {
  await writeJson(TRAINING_PATH, trainingCache);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function send(res, status, payload, headers = {}) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": typeof payload === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers
  });
  res.end(body);
}

function createId(prefix) {
  return `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function geminiModels() {
  return [MODEL, ...FALLBACK_MODELS].filter((model, index, models) => model && models.indexOf(model) === index);
}

function computeStats(store) {
  const revenue = store.consultations.reduce((sum, item) => sum + Number(item.fee || 0), 0);
  const activeClients = store.clients.filter((client) => client.status !== "Archived").length;
  const pendingTasks = store.tasks.filter((task) => !task.done).length;
  const aiReady = Boolean(GEMINI_API_KEY);
  return {
    revenue,
    activeClients,
    pendingTasks,
    aiReady,
    conversion: 68,
    satisfaction: 94
  };
}

function clientContext(store, clientId) {
  const client = store.clients.find((item) => item.id === clientId) || store.clients[0];
  const consultations = store.consultations.filter((item) => item.clientId === client?.id);
  return { client, consultations };
}

function localInsight({ client, consultations }, training, question) {
  const concern = client?.concern || question || "general life guidance";
  const nextConsultation = consultations[0];
  const trainingLine = training.map((item) => item.title).slice(0, 3).join(", ");
  return [
    `AI guidance for ${client?.name || "the client"}: focus the consultation on ${concern.toLowerCase()}.`,
    `Recommended CRM action: confirm birth details, prepare a concise chart summary, and schedule a follow-up within 48 hours.`,
    nextConsultation ? `Upcoming service: ${nextConsultation.type} with ${nextConsultation.pandit} on ${nextConsultation.date} at ${nextConsultation.time}.` : "Upcoming service: create a discovery consultation before offering remedies.",
    `Training applied: ${trainingLine || "default Humara Pandit consultation policy"}.`
  ].join("\n\n");
}

async function geminiInsight(context, training, question) {
  if (!GEMINI_API_KEY) {
    return { source: "local", text: localInsight(context, training, question) };
  }

  const systemText = [
    "You are Humara Pandit AI, an enterprise astrology CRM assistant.",
    "Help pandits and CRM operators prepare ethical, respectful, practical consultation notes.",
    "Do not make medical, legal, financial, or guaranteed claims.",
    "Return concise sections: Reading focus, Client risk, Recommended remedy, CRM next action."
  ].join(" ");

  const knowledge = training.map((item) => `- ${item.category}: ${item.title}: ${item.content}`).join("\n");
  const prompt = [
    `Client JSON: ${JSON.stringify(context.client, null, 2)}`,
    `Consultation JSON: ${JSON.stringify(context.consultations, null, 2)}`,
    `Training knowledge:\n${knowledge}`,
    `Operator question: ${question || "Prepare the best consultation plan."}`
  ].join("\n\n");

  const data = await callGemini({
    system_instruction: {
      parts: [{ text: systemText }]
    },
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ]
  });
  const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n") || "";
  return { source: "gemini", text: text || localInsight(context, training, question) };
}

async function callGemini(payload) {
  if (!GEMINI_API_KEY) {
    throw new Error("Gemini API key is not configured");
  }

  let lastError = null;
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 5000);
  const attemptsPerModel = Number(process.env.GEMINI_ATTEMPTS || 1);

  for (const model of geminiModels()) {
    for (let attempt = 1; attempt <= attemptsPerModel; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_API_KEY
          },
          body: JSON.stringify(payload)
        });

        if (response.ok) return response.json();

        const errorText = await response.text();
        lastError = new Error(`Gemini ${model} failed: ${response.status} ${errorText.slice(0, 160)}`);

        if (![429, 500, 502, 503, 504].includes(response.status)) {
          break;
        }
      } catch (error) {
        lastError = error.name === "AbortError" ? new Error(`Gemini ${model} timed out`) : error;
      } finally {
        clearTimeout(timeout);
      }

      await delay(350 * attempt);
    }
  }

  throw lastError || new Error("Gemini request failed");
}

function localPrediction(profile, training) {
  const focus = profile.question || "overall life direction";
  const firstTraining = training[0]?.title || "Humara Pandit guidance policy";
  return [
    `Future guidance for ${profile.name || "the seeker"}: the next phase should be approached with patience, disciplined planning, and clear communication around ${focus.toLowerCase()}.`,
    "Near-term outlook: prioritize decisions that reduce confusion, strengthen family support, and create steady routines. Avoid rushed commitments when details are incomplete.",
    "Suggested spiritual practice: begin with a simple daily prayer or mantra, charity according to capacity, and a follow-up consultation with complete birth details.",
    `Knowledge applied: ${firstTraining}.`
  ].join("\n\n");
}

async function geminiPrediction(profile, training) {
  if (!GEMINI_API_KEY) {
    return { source: "local", text: localPrediction(profile, training) };
  }

  const systemText = [
    "You are Humara Pandit AI for customer-facing astrology guidance.",
    "Write future predictions as spiritual guidance, not certainty.",
    "Avoid fear, fatalism, medical advice, legal advice, financial guarantees, or harmful claims.",
    "Use concise sections: Overall energy, Next 3 months, Opportunities, Cautions, Suggested remedy, Next consultation question."
  ].join(" ");

  const knowledge = training.map((item) => `- ${item.category}: ${item.title}: ${item.content}`).join("\n");
  const prompt = [
    `Customer details: ${JSON.stringify(profile, null, 2)}`,
    `Training knowledge:\n${knowledge}`,
    "Generate a respectful future prediction using Vedic astrology style. Keep it practical, premium, and reassuring."
  ].join("\n\n");

  const data = await callGemini({
    system_instruction: {
      parts: [{ text: systemText }]
    },
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ]
  });
  const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n") || "";
  return { source: "gemini", text: text || localPrediction(profile, training) };
}

async function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const staticDir = await fs.access(STATIC_DIR).then(() => STATIC_DIR).catch(() => PUBLIC_DIR);
  let resolved = path.normalize(path.join(staticDir, safePath));
  if (!resolved.startsWith(staticDir)) {
    send(res, 403, "Forbidden");
    return;
  }

  try {
    const content = await fs.readFile(resolved);
    const ext = path.extname(resolved);
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(content);
  } catch {
    if (process.env.SERVE_REACT === "1" && staticDir === DIST_DIR) {
      resolved = path.join(DIST_DIR, "index.html");
      const content = await fs.readFile(resolved);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache"
      });
      res.end(content);
      return;
    }
    send(res, 404, "Not found");
  }
}

async function handleApi(req, res, pathname) {
  const store = storeCache;
  const training = trainingCache;

  if (req.method === "GET" && pathname === "/api/bootstrap") {
    send(res, 200, { ...store, training, stats: computeStats(store) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/clients") {
    const body = await readBody(req);
    const client = {
      id: createId("CL"),
      score: 72,
      status: "New",
      lastContact: new Date().toISOString().slice(0, 10),
      ...body
    };
    store.clients.unshift(client);
    await saveStore();
    send(res, 201, client);
    return;
  }

  if (req.method === "PATCH" && pathname.startsWith("/api/tasks/")) {
    const taskId = decodeURIComponent(pathname.split("/").pop());
    const body = await readBody(req);
    const task = store.tasks.find((item) => item.id === taskId);
    if (!task) {
      send(res, 404, { error: "Task not found" });
      return;
    }
    Object.assign(task, body);
    await saveStore();
    send(res, 200, task);
    return;
  }

  if (req.method === "POST" && pathname === "/api/consultations") {
    const body = await readBody(req);
    const consultation = {
      id: createId("CS"),
      status: "Proposal",
      fee: 0,
      ...body
    };
    store.consultations.unshift(consultation);
    await saveStore();
    send(res, 201, consultation);
    return;
  }

  if (req.method === "POST" && pathname === "/api/training") {
    const body = await readBody(req);
    const item = {
      id: createId("TR"),
      title: body.title || "Untitled training",
      category: body.category || "General",
      content: body.content || ""
    };
    training.unshift(item);
    await saveTraining();
    send(res, 201, item);
    return;
  }

  if (req.method === "POST" && pathname === "/api/ai/insight") {
    const body = await readBody(req);
    const context = clientContext(store, body.clientId);
    try {
      const result = await geminiInsight(context, training, body.question);
      send(res, 200, result);
    } catch (error) {
      send(res, 200, {
        source: "local",
        warning: error.message,
        text: localInsight(context, training, body.question)
      });
    }
    return;
  }

  if (req.method === "POST" && pathname === "/api/ai/prediction") {
    const body = await readBody(req);
    try {
      const result = await geminiPrediction(body, training);
      send(res, 200, result);
    } catch (error) {
      send(res, 200, {
        source: "local",
        warning: error.message,
        text: localPrediction(body, training)
      });
    }
    return;
  }

  send(res, 404, { error: "API route not found" });
}

async function main() {
  await ensureStore();
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (url.pathname.startsWith("/api/")) {
        await handleApi(req, res, url.pathname);
      } else {
        await serveStatic(req, res, url.pathname);
      }
    } catch (error) {
      send(res, 500, { error: error.message || "Internal server error" });
    }
  });

  server.listen(PORT, () => {
    console.log(`Humara Pandit CRM running at http://localhost:${PORT}`);
    console.log(GEMINI_API_KEY ? "Gemini AI: configured" : "Gemini AI: using local fallback until GEMINI_API_KEY is set");
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
