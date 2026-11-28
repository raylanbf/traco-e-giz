import { provider, checkPassword, call, ApiError } from '../../../lib/gateway';

export const maxDuration = 300;

function mimeOf(b64) {
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return 'image/png';
}

function buildPrompt({ kind, scene, characters, age }) {
  if (kind === 'cover') {
    return `Children's book cover illustration. Bright, cheerful, saturated colors, friendly cartoon style, clean shapes. Main characters: ${characters}. Scene: ${scene}. Vertical composition; keep the top third simple (sky or plain background) because a title will be placed there later. Absolutely no text, letters, numbers or words anywhere.`;
  }
  return `Coloring book page for children aged ${age || '4 to 8'}. Pure black and white line art: thick, clean, smooth black outlines on a plain white background. No shading, no gray tones, no color, no hatching, no textures, no solid black fills. Large simple shapes that are easy to color, few small details. The scene fills the page; no border or frame. No text, letters, numbers or words. Characters (keep them consistent): ${characters}. Scene: ${scene}`;
}

export async function POST(req) {
  if (!checkPassword(req)) return Response.json({ error: 'Senha de acesso incorreta.' }, { status: 401 });
  const input = await req.json();
  if (!input.scene) return Response.json({ error: 'Falta a descrição da cena.' }, { status: 400 });
  const p = provider(req);
  const prompt = buildPrompt(input);
  let data;
  try {
    try {
      data = await call(p, '/images/generations', { model: p.imageModel, prompt, n: 1, size: '1024x1536', quality: 'medium' });
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        data = await call(p, '/images/generations', { model: p.imageModel, prompt, n: 1 });
      } else throw e;
    }
    const item = data?.data?.[0];
    let b64 = item?.b64_json;
    if (!b64 && item?.url) {
      if (item.url.startsWith('data:')) return Response.json({ image: item.url });
      const r = await fetch(item.url);
      b64 = Buffer.from(await r.arrayBuffer()).toString('base64');
    }
    if (!b64) throw new Error('O modelo não devolveu imagem. Tente gerar de novo.');
    return Response.json({ image: `data:${mimeOf(b64)};base64,${b64}` });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
