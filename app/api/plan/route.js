import { provider, checkPassword, chat } from '../../../lib/gateway';

export const maxDuration = 300;

const BASE = `Você é editor de livros de colorir infantis publicados na Amazon KDP.
Responda SOMENTE com um objeto JSON válido, sem nenhum texto antes ou depois.`;

const SCHEMA_PT = `Formato:
{
  "title": "título do livro",
  "subtitle": "subtítulo",
  "description": "descrição para a página da Amazon",
  "keywords": ["7 frases de busca"],
  "characters": "descrição visual dos personagens, em inglês",
  "coverScene": "cena da capa, em inglês",
  "replaced": ["nomes protegidos que foram trocados"],
  "pages": [{ "text": "texto da página", "scene": "cena do desenho, em inglês" }]
}`;

const SCHEMA_BI = `Formato:
{
  "title": "título do livro em português",
  "subtitle": "subtítulo em português",
  "description": "descrição em português para a Amazon.com.br",
  "keywords": ["7 frases de busca em português"],
  "en": {
    "title": "book title in English",
    "subtitle": "subtitle in English",
    "description": "description in English for Amazon.com",
    "keywords": ["7 search phrases in English"]
  },
  "characters": "descrição visual dos personagens, em inglês",
  "coverScene": "cena da capa, em inglês",
  "replaced": ["nomes protegidos que foram trocados"],
  "pages": [{ "text": "texto em português", "text_en": "the same text in English", "scene": "cena do desenho, em inglês" }]
}`;

const RULES = `Regras:
- "pages" deve ter exatamente o número de desenhos pedido. A história flui do começo ao fim, com início, conflito divertido e final feliz.
- "text": português do Brasil, 1 a 3 frases curtas, adequadas à faixa etária.
- "scene": em inglês, uma única cena clara com poucos elementos e formas grandes; diga a pose dos personagens e o cenário. Nunca peça texto, letras ou números na imagem.
- "characters": em inglês, descreva cada personagem recorrente (espécie, cor, formato do corpo, roupa, traços marcantes) para que todos os desenhos fiquem consistentes.
- Nunca use personagens, marcas ou franquias protegidos por direitos autorais ou marca registrada (ex.: Grinch, Disney, Pokémon, Marvel, Peppa Pig, Patrulha Canina, Mickey). Se a ideia usar algum, crie personagens originais com nomes e visuais diferentes que mantenham o espírito, e liste os nomes protegidos em "replaced". Se não houver, "replaced" é [].
- O visual dos personagens deve ser claramente diferente de personagens famosos, mesmo quando o nome é original (por exemplo, nada de criatura verde e peluda com roupa de Papai Noel).
- "title": criativo, até 60 caracteres, sem marcas.
- "subtitle": menciona que é livro de colorir e a faixa etária.
- "description": 600 a 1200 caracteres, texto corrido com quebras de linha, convidativo para pais, sem marcas.
- "keywords": exatamente 7 frases de busca com até 50 caracteres cada, sem marcas e sem repetir o título.`;

const RULES_EN = `
- Versão em inglês: "en" e "text_en" são adaptações naturais em inglês americano, no mesmo tom infantil, não traduções ao pé da letra. Mantenha os nomes dos personagens. As 7 "keywords" em inglês são frases que pais americanos digitariam na Amazon.com, com até 50 caracteres cada. O subtítulo em inglês segue o padrão "A Coloring and Activity Book for Kids Ages X-Y".`;

function extractJson(raw) {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('O roteiro veio num formato inesperado. Tente de novo.');
  return JSON.parse(raw.slice(start, end + 1));
}

export async function POST(req) {
  if (!checkPassword(req)) return Response.json({ error: 'Senha de acesso incorreta.' }, { status: 401 });
  const { idea, pages, age, bilingual } = await req.json();
  if (!idea || idea.trim().length < 10) {
    return Response.json({ error: 'Escreva a ideia ou cole a história (pelo menos uma frase).' }, { status: 400 });
  }
  const n = Math.min(40, Math.max(6, parseInt(pages, 10) || 12));
  const system = [BASE, bilingual ? SCHEMA_BI : SCHEMA_PT, RULES + (bilingual ? RULES_EN : '')].join('\n\n');
  try {
    const raw = await chat(provider(req), [
      { role: 'system', content: system },
      { role: 'user', content: `Ideia ou história:\n${idea.trim()}\n\nNúmero de desenhos: ${n}\nFaixa etária: ${age || '4 a 8 anos'}` },
    ], bilingual ? 24000 : 16000);
    const plan = extractJson(raw);
    if (!Array.isArray(plan.pages) || plan.pages.length === 0) throw new Error('O roteiro veio sem páginas. Tente de novo.');
    plan.keywords = Array.isArray(plan.keywords) ? plan.keywords.slice(0, 7) : [];
    plan.replaced = Array.isArray(plan.replaced) ? plan.replaced : [];
    if (bilingual) {
      plan.en = plan.en && typeof plan.en === 'object' ? plan.en : {};
      plan.en.keywords = Array.isArray(plan.en.keywords) ? plan.en.keywords.slice(0, 7) : [];
      plan.pages = plan.pages.map((p) => ({ ...p, text_en: p.text_en || '' }));
    } else {
      delete plan.en;
    }
    return Response.json({ plan });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
