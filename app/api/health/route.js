import { provider, chat } from '../../../lib/gateway';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const p = provider(req);
  try {
    await chat(p, [{ role: 'user', content: 'Responda apenas: ok' }], 400);
    return Response.json({ ok: true, provider: p.name, textModel: p.textModel, imageModel: p.imageModel });
  } catch (e) {
    return Response.json({ ok: false, provider: p.name, error: e.message }, { status: 500 });
  }
}
