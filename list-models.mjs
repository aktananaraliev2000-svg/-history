import "dotenv/config";

const r = await fetch(
  "https://generativelanguage.googleapis.com/v1beta/models?key=" + process.env.GEMINI_API_KEY
);
const j = await r.json();
console.log(r.status);
console.log(
  (j.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name)
    .join("\n") || JSON.stringify(j)
);
