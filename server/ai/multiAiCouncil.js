import { generateGeminiReply, getGeminiProviderStatus } from "./geminiProvider.js";

const MAX_PROMPT = 4000;
const MAX_RESPONSE = 12000;
const DEFAULTS = {
  gemini: "gemini-3.8-flash",
  claude: "claude-3-7-sonnet-20250219",
  chatgpt: "gpt-4.1-mini"
};

export function getCouncilProviderStatus(env = process.env) {
  return [
    { id: "chatgpt", label: "ChatGPT", configured: Boolean(env.OPENAI_API_KEY), model: env.OPENAI_MODEL || DEFAULTS.chatgpt },
    { id: "claude", label: "Claude", configured: Boolean(env.ANTHROPIC_API_KEY), model: env.ANTHROPIC_MODEL || DEFAULTS.claude },
    { id: "gemini", label: "Gemini", configured: Boolean(env.GEMINI_API_KEY), model: env.GEMINI_MODEL || DEFAULTS.gemini }
  ].map(({ id, label, configured, model }) => ({
    id, label, configured, model, mode: configured ? "ready" : "not-configured",
    credentialLocation: "server-environment"
  }));
}

function validatePrompt(prompt) {
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > MAX_PROMPT) {
    const error = new Error("Enter a task between 1 and 4000 characters.");
    error.code = "INVALID_COUNCIL_REQUEST";
    throw error;
  }
  return prompt.trim();
}

async function callClaude(prompt, env, fetchImpl) {
  const model = env.ANTHROPIC_MODEL || DEFAULTS.claude;
  const response = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model, max_tokens: 1800,
      system: "You are one member of TITAN's AI Council. Analyze independently, state assumptions, risks, and a practical recommendation. Do not claim to have consulted other models.",
      messages: [{ role: "user", content: prompt }]
    }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Claude request failed (HTTP ${response.status}).`);
  const text = (data.content || []).filter(x => x.type === "text").map(x => x.text).join("\n").trim();
  if (!text) throw new Error("Claude returned an empty response.");
  return { provider: "claude", model, text: text.slice(0, MAX_RESPONSE) };
}

async function callChatGPT(prompt, env, fetchImpl) {
  const model = env.OPENAI_MODEL || DEFAULTS.chatgpt;
  const response = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model, max_tokens: 1800,
      messages: [
        { role: "system", content: "You are one member of TITAN's AI Council. Analyze independently, state assumptions, risks, and a practical recommendation. Do not claim to have consulted other models." },
        { role: "user", content: prompt }
      ]
    }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`ChatGPT API request failed (HTTP ${response.status}).`);
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("ChatGPT API returned an empty response.");
  return { provider: "chatgpt", model, text: text.slice(0, MAX_RESPONSE) };
}

async function callGemini(prompt, env, fetchImpl) {
  const result = await generateGeminiReply(
    { messages: [{ role: "user", content: prompt }] }, env, fetchImpl
  );
  return { provider: "gemini", model: result.model, text: result.text.slice(0, MAX_RESPONSE) };
}

export async function runAiCouncil(body, env = process.env, fetchImpl = fetch) {
  const prompt = validatePrompt(body?.prompt);
  const ready = getCouncilProviderStatus(env).filter(item => item.configured);
  if (ready.length < 2) {
    const error = new Error("At least two AI providers must be configured before starting a Council session.");
    error.code = "COUNCIL_NEEDS_TWO_PROVIDERS";
    error.status = 503;
    throw error;
  }

  const calls = {
    chatgpt: () => callChatGPT(prompt, env, fetchImpl),
    claude: () => callClaude(prompt, env, fetchImpl),
    gemini: () => callGemini(prompt, env, fetchImpl)
  };
  const settled = await Promise.all(ready.map(async provider => {
    try { return { status: "success", ...(await calls[provider.id]()) }; }
    catch (error) { return { status: "error", provider: provider.id, model: provider.model, error: error.message }; }
  }));
  const contributions = settled.filter(item => item.status === "success");
  if (contributions.length < 2) {
    const error = new Error("Fewer than two AI providers responded successfully. No consensus was produced.");
    error.code = "COUNCIL_INSUFFICIENT_RESPONSES";
    error.status = 502;
    error.results = settled;
    throw error;
  }

  const councilTranscript = contributions.map(item =>
    `MODEL: ${item.provider} ( ${item.model} )\n${item.text}`
  ).join("\n\n---\n\n");
  const synthesisPrompt = `User task:\n${prompt}\n\nIndependent council contributions:\n${councilTranscript}\n\nYou are the council chair. Compare the contributions, identify agreement and disagreement, challenge weak assumptions, and produce a joint decision with: Consensus, Differences, Risks, Recommended next steps. Do not invent agreement. Explicitly flag unresolved disagreements.`;
  const chair = ready.find(item => item.id === "gemini" && contributions.some(c => c.provider === "gemini"))
    || ready.find(item => item.id === "claude" && contributions.some(c => c.provider === "claude"))
    || ready.find(item => item.id === "chatgpt");
  let synthesis;
  try {
    synthesis = chair.id === "gemini"
      ? await callGemini(synthesisPrompt, env, fetchImpl)
      : chair.id === "claude"
        ? await callClaude(synthesisPrompt, env, fetchImpl)
        : await callChatGPT(synthesisPrompt, env, fetchImpl);
  } catch (error) {
    synthesis = { provider: chair.id, status: "unavailable", text: "The independent responses are available, but the synthesis round failed: " + error.message };
  }

  return {
    success: true,
    mode: "multi-provider-live",
    task: prompt,
    providersAttempted: ready.map(item => item.id),
    contributions: settled,
    synthesis: { ...synthesis, round: "cross-review-and-chair-synthesis" },
    decisionPolicy: "AI-generated recommendation only; user approval required before external actions or code changes."
  };
}
