const GATEWAY = 'https://ai-gateway.vercel.sh/v1';
const OPENAI = 'https://api.openai.com/v1';

export function provider(req) {
  const userKey = (req.headers.get('x-openai-key') || '').trim();
  const key = userKey || process.env.OPENAI_API_KEY;
  if (key) {
    return {
      name: 'openai',
      base: OPENAI,
      token: key,
      textModel: process.env.OPENAI_TEXT_MODEL || 'gpt-5-mini',
      imageModel: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2',
    };
  }
  return {
    name: 'gateway',
    base: GATEWAY,
    token: process.env.AI_GATEWAY_API_KEY || req.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN,
    textModel: 'anthropic/claude-sonnet-5',
    imageModel: 'openai/gpt-image-2',
  };
}

export function checkPassword(req) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return true;
  return req.headers.get('x-app-password') === expected;
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function friendly(p, status, msg, code) {
  if (p.name === 'openai') {
    if (status === 401) return 'A OpenAI recusou a chave. Confira se colou a chave inteira no campo "Chave da OpenAI".';
    if (code === 'insufficient_quota') return 'A conta da OpenAI está sem créditos. Adicione créditos em platform.openai.com, na área de faturamento.';
    if (status === 429) return 'A OpenAI pediu para esperar um pouco (limite de uso). Tente de novo em alguns segundos.';
    if (status === 403 && /verif/i.test(msg)) return 'A OpenAI exige verificar a organização para usar o modelo de imagem. Faça a verificação em platform.openai.com, nas configurações da organização.';
    return `OpenAI ${status}: ${msg}`;
  }
  if (status === 403 && /credit card/i.test(msg)) return 'Cole sua chave da OpenAI no campo "Chave da OpenAI", no topo da página.';
  return `AI Gateway ${status}: ${msg}`;
}

export async function call(p, path, body) {
  if (!p.token) throw new ApiError(500, 'Cole sua chave da OpenAI no campo "Chave da OpenAI", no topo da página.');
  const res = await fetch(p.base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!res.ok) {
    const err = data && data.error;
    const msg = (err && (err.message || (typeof err === 'string' ? err : ''))) || text.slice(0, 300);
    const code = err && err.code;
    throw new ApiError(res.status, friendly(p, res.status, typeof msg === 'string' ? msg : JSON.stringify(msg), code));
  }
  return data;
}

export async function chat(p, messages, maxTokens) {
  const body = { model: p.textModel, messages };
  if (p.name === 'openai') {
    body.max_completion_tokens = maxTokens;
    body.reasoning_effort = 'low';
  } else {
    body.max_tokens = maxTokens;
  }
  const d = await call(p, '/chat/completions', body);
  return d.choices?.[0]?.message?.content || '';
}
