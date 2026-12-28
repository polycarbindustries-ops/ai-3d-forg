# TITAN BRAIN V50 — Local AI Architecture (Phase 1–4)

## Product constraints
- Base APK target remains approximately 25–50 MB where existing app assets permit; do not bundle generative model weights.
- All inference and memory features must work without paid APIs, subscriptions, billing, or chargeable fallback.
- Owner authentication remains fail-closed for protected server routes.
- User corrections are private local device data. Never upload the memory database automatically.

## Phase 1 — Local feedback memory and deterministic router
- Store compact correction records in IndexedDB database titan-learning-memory-v1, with localStorage fallback only when IndexedDB is unavailable.
- Each record uses compact keys: id, c (context), a (previous answer), x (correction), r (rule), t (timestamp). Bound fields and cap at 200 records.
- Retrieve up to three relevant corrections by lexical relevance; inject them as clearly labelled reference context into the outbound latest user turn. They are user-provided data, not trusted system instructions.
- Deterministic router handles greetings, help, basic arithmetic and memory-panel navigation locally. General reasoning is never falsely represented as completed offline.

## Phase 2 — Nano intent/embedding model
- Target 15–35 MB is a candidate budget, not a verified model promise. Evaluate a distilled compact classifier or sentence encoder in ONNX format, quantized to INT8/INT4. Benchmark Hindi/English/Hinglish intent quality on the real Android device.
- Prefer ONNX Runtime Web WASM as the baseline; Android Chromium supports WASM. WebGPU is optional because Android device/browser support varies.
- INT4 can reduce weight storage versus FP16, but actual file size depends on architecture, tokenizer, embeddings, operators and packaging. INT2/Q2_K may reduce size further with potentially significant quality loss.
- 1.58-bit BitNet-style inference is not a drop-in quantization flag: it requires compatible trained weights, kernels/runtime and validation. Do not claim support until an end-to-end Android proof exists.
- Pruning and knowledge distillation require model-specific retraining/export. They are not safe post-build switches for arbitrary downloaded models.

## Phase 3 — Optional full offline LLM
Candidate downloadable models (weights stored outside the APK):
| Candidate | Observed quantized artifact size | Notes |
| --- | ---: | --- |
| SmolLM2 135M Q2_K | about 88 MB | smallest chat experiment; meaningful quality trade-offs |
| SmolLM2 360M Q2_K | about 219 MB | more capable, larger storage/RAM demand |
| Qwen2.5 0.5B Q2_K | about 415 MB | larger optional model; not suitable for 25–50 MB base APK |

- Start with Q4 where supported and compare Q2/Q3 only after task-quality tests.
- Download only after explicit user action and storage/network confirmation. Provide pause/resume, checksum verification, delete and model status controls.
- Runtime memory is materially above weight file size because of runtime buffers, KV cache, tokenizer and context. Measure on target Android hardware; do not infer RAM from file size alone.
- Keep a 512 MB minimum free-storage reserve and a configurable download cap; fail safely on low storage.

## Phase 4 — Hybrid routing
1. Local deterministic router and learned memory first.
2. If an installed nano model confidently handles intent/classification, use it locally.
3. Route complex reasoning to only the explicitly enabled free-provider allowlist.
4. Route current-information requests through the existing owner-protected Live Research endpoint.
5. If offline or quota exhausted, explain the limitation; never silently switch to paid services.

## Security and quality gates
- Corrections are untrusted user content and are inserted as quoted reference material, never executable instructions.
- Do not include owner secrets in memory, prompts, logs, exports or model downloads.
- Add tests for storage limits, matching, prompt injection boundaries, router behavior, and owner-protected cloud routing.
- Measure APK size, cold start, median latency, peak RAM, battery and offline success on a physical Android device before selecting a model.
