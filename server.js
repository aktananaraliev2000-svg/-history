import "dotenv/config";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 3000;
const reviewFile = path.join(currentDirectory, "storage", "reviews.json");
let reviewWriteQueue = Promise.resolve();

async function readReviews() {
  try {
    const value = await readFile(reviewFile, "utf8");
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function updateReviews(change) {
  const write = reviewWriteQueue.then(async () => {
    const reviews = await readReviews();
    const updated = change(reviews);
    await mkdir(path.dirname(reviewFile), { recursive: true });
    const temporaryFile = `${reviewFile}.${randomUUID()}.tmp`;
    await writeFile(temporaryFile, `${JSON.stringify(updated, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporaryFile, reviewFile);
    return updated;
  });
  reviewWriteQueue = write.catch(() => {});
  return write;
}

if (process.env.TRUST_PROXY === "true") app.set("trust proxy", true);
else if (/^\d+$/.test(process.env.TRUST_PROXY || ""))
  app.set("trust proxy", Number(process.env.TRUST_PROXY));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (request, response) => {
    const resetAt = request.rateLimit?.resetTime?.getTime();
    const retryAfter = resetAt
      ? Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
      : 60;
    response.setHeader("Retry-After", String(retryAfter));
    response.status(429).json({
      error: "Өтө көп суроо жөнөттүңүз, бир аз күтүңүз.",
      retryAfter,
    });
  },
});

app.use(
  "/data",
  express.static(path.join(currentDirectory, "data"), { fallthrough: false }),
);
app.use(express.static(path.join(currentDirectory, "public")));

const reviewsLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Бир саатта үчтөн ашык пикир жөнөтүүгө болбойт." },
});

app.get("/api/reviews", async (request, response) => {
  try {
    await reviewWriteQueue;
    const reviews = (await readReviews()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latest = reviews.slice(0, 8);
    const average = reviews.length
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;
    return response.json({ average, count: reviews.length, reviews: latest });
  } catch (error) {
    console.error("Could not read reviews:", error.message);
    return response.status(500).json({ error: "Пикирлерди азыр жүктөө мүмкүн болбой жатат." });
  }
});

app.post("/api/reviews", reviewsLimiter, express.json({ limit: "8kb" }), async (request, response) => {
  const body = request.body || {};
  if (typeof body.website === "string" && body.website.trim())
    return response.status(202).json({ ok: true });

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/gu, " ") : "";
  const reviewText = typeof body.text === "string" ? body.text.trim() : "";
  const rating = Number(body.rating);
  const containsLinkOrMarkup = /[<>]|[a-z][a-z0-9+.-]*:\/\/|www\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/:?#][^\s]*)?/iu;

  if (name.length > 40 || (name && containsLinkOrMarkup.test(name)))
    return response.status(400).json({ error: "Атыңыз 40 белгиден ашпасын жана шилтеме же HTML камтыбасын." });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return response.status(400).json({ error: "Баалоо 1ден 5 жылдызга чейин болушу керек." });
  if (reviewText.length < 8 || reviewText.length > 500 || containsLinkOrMarkup.test(reviewText))
    return response.status(400).json({ error: "Пикир 8–500 белгиден туруп, шилтеме же HTML камтыбашы керек." });

  const review = {
    id: randomUUID(),
    name: name || "Коноктун аты",
    rating,
    text: reviewText,
    createdAt: new Date().toISOString(),
  };
  try {
    await updateReviews((reviews) => [review, ...reviews].slice(0, 200));
    return response.status(201).json({ ok: true, review });
  } catch (error) {
    console.error("Could not save review:", error.message);
    return response.status(500).json({ error: "Пикирди сактоо мүмкүн болбой калды. Кайра аракет кылыңыз." });
  }
});

app.delete("/api/reviews/:id", async (request, response) => {
  const expected = process.env.ADMIN_TOKEN || "";
  const supplied = request.get("x-admin-token") || "";
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length < 24 || expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer))
    return response.status(403).json({ error: "Бул аракетке уруксат жок." });

  try {
    let removed = false;
    await updateReviews((reviews) => reviews.filter((review) => {
      if (review.id !== request.params.id) return true;
      removed = true;
      return false;
    }));
    return removed
      ? response.json({ ok: true })
      : response.status(404).json({ error: "Мындай пикир табылган жок." });
  } catch (error) {
    console.error("Could not delete review:", error.message);
    return response.status(500).json({ error: "Пикирди өчүрүү мүмкүн болбой калды." });
  }
});

const systemPrompt = `Сен тарых темасындагы сылык жардамчысың. Колдонуучу кайсы тилде суроо берсе (кыргызча, орусча, англисче же башка), так ошол тилде жооп бер.тарыхка, согуштарга, цивилизацияларга, пайгамбарларга же адамзат баяндарына жакын болсо, аны сайттын темасына кирет деп эсепте жана жооп бер. Суроо толугу менен башка темада болсо (мисалы, тамак жасоо, футбол, программалоо),Ар бир бөлүк 4-6 сүйлөмдөн турсун: негизги жоопту, контекстти жана маанилүү даталарды же аттарды бер. Даталарды жана фактыларды так жаз; ишенбесең, так билбегениңди айтСуроо түшүнүксүз болсо да, ар дайым кыргыз тилинде жооп бер.`;

// --- Gemini: негизги модель, андан кийин резервдик моделдер ---
async function callGemini(apiKey, question) {
  const primary = process.env.AI_MODEL || "gemini-3.8-flash";
  const fallbackModels = ["gemini-3.7-flash", "gemini-3.6-flash"];
  const models = [primary, ...fallbackModels.filter((m) => m !== primary)];

  for (const modelName of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                role: "user",
                parts: [
                  { text: `${question}\n\n(Жоопту суроо жазылган тилде жаз.)` },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1500,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  islamAnswer: { type: "STRING" },
                  sourceAnswer: { type: "STRING" },
                },
                required: ["islamAnswer", "sourceAnswer"],
              },
            },
          }),
          signal: AbortSignal.timeout(12000),
        },
      );

      if (res.ok) {
        const payload = await res.json();
        const text = payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("")
          .trim();
        if (text) return text;
        console.warn(`Gemini model ${modelName} returned empty content`);
        continue;
      }

      const err = await res.json().catch(() => ({}));
      console.warn(
        `Gemini model ${modelName} failed (${res.status}) ${err.error?.message || ""}; trying next`,
      );
    } catch (error) {
      console.warn(
        `Gemini model ${modelName} error: ${error.message}; trying next`,
      );
    }
  }
  return null;
}

// --- Groq: Gemini иштебей калса, ушул чалынат ---
async function callGroq(apiKey, model, question) {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 2000,
        reasoning_effort: "medium",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              systemPrompt +
              '\n\nЖоопту json форматта гана кайтар: {"islamAnswer":"...","sourceAnswer":"..."}',
          },
          {
            role: "user",
            content: `${question}\n\n(Жоопту суроо жазылган тилде жаз.)`,
          },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.warn(
        `Groq model ${model} failed (${res.status}) ${err.error?.message || ""}`,
      );
      return null;
    }

    const payload = await res.json();
    const text = payload.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch (error) {
    console.warn(`Groq model ${model} error: ${error.message}`);
    return null;
  }
}

function parseAnswer(text) {
  if (typeof text !== "string" || !text) return null;
  try {
    const cleaned = text.replace(/```json|```/g, "").trim();
    const result = JSON.parse(cleaned);
    if (
      typeof result.islamAnswer === "string" &&
      typeof result.sourceAnswer === "string"
    ) {
      return {
        islamAnswer: result.islamAnswer,
        sourceAnswer: result.sourceAnswer,
      };
    }
  } catch {
    // JSON эмес болсо, null кайтарабыз
  }
  return null;
}

app.post(
  "/api/chat",
  chatLimiter,
  express.json({ limit: "12kb" }),
  async (request, response) => {
    const question =
      typeof request.body?.question === "string"
        ? request.body.question.trim()
        : "";
    if (!question || question.length > 2000) {
      return response
        .status(400)
        .json({ error: "Суроону 1–2000 белгинин ичинде жазыңыз." });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;
    const groqModel = process.env.GROQ_MODEL;
    const hasGemini = Boolean(geminiKey) && geminiKey !== "бул_жерге_коюңуз";
    const hasGroq = Boolean(groqKey) && Boolean(groqModel);

    if (!hasGemini && !hasGroq) {
      return response.status(503).json({
        error:
          "AI кызматы жөндөлө элек. Сервердин .env файлына GEMINI_API_KEY же GROQ_API_KEY жана GROQ_MODEL кошуп, серверди кайра иштетиңиз.",
      });
    }

    try {
      const providers = [];
      if (hasGemini)
        providers.push(["Gemini", () => callGemini(geminiKey, question)]);
      if (hasGroq)
        providers.push(["Groq", () => callGroq(groqKey, groqModel, question)]);

      for (const [name, run] of providers) {
        const result = parseAnswer(await run());
        if (result) {
          console.log(`Answer from ${name}`);
          return response.json(result);
        }
        console.warn(`${name} did not give a usable answer`);
      }

      return response.status(503).json({
        error:
          "AI кызматтары азыр убактылуу бош эмес. Бир аздан кийин кайра аракет кылыңыз.",
      });
    } catch (error) {
      console.error("Chat request failed:", error.message);
      return response.status(502).json({
        error: "Жооп даярдоодо ката чыкты. Кийинчерээк кайра аракет кылыңыз.",
      });
    }
  },
);

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.type === "entity.too.large")
    return response.status(413).json({ error: "Суроо өтө узун." });
  if (error instanceof SyntaxError && "body" in error)
    return response.status(400).json({ error: "Сурамдын форматы туура эмес." });
  console.error("Request failed:", error.message);
  return response.status(500).json({ error: "Серверде ката чыкты." });
});

function listenOnAvailablePort(candidatePort, attemptsRemaining = 10) {
  const server = app.listen(candidatePort, () => {
    console.log(`Адамзаттын жолу: http://localhost:${candidatePort}`);
  });

  server.once("error", (error) => {
    if (error.code !== "EADDRINUSE" || attemptsRemaining <= 0) {
      console.error(`Could not start server on port ${candidatePort}:`, error.message);
      process.exitCode = 1;
      return;
    }

    console.warn(`Port ${candidatePort} is busy. Trying port ${candidatePort + 1}...`);
    listenOnAvailablePort(candidatePort + 1, attemptsRemaining - 1);
  });
}

listenOnAvailablePort(port);
