'use client';

import { useEffect, useState } from 'react';
import { saveBook, listBooks, deleteBook } from '../lib/library';

const AGES = ['3 a 5 anos', '4 a 8 anos', '6 a 10 anos'];
const COUNTS = [8, 12, 16, 20, 24, 30];
const SPINE_PER_PAGE = 0.002252; // polegadas por página, papel branco (KDP)
const KINDS = [
  { id: 'miolo', label: 'Miolo' },
  { id: 'capa-completa', label: 'Capa completa' },
  { id: 'capa-frente', label: 'Só a frente' },
];
const LANGS = {
  pt: { name: 'Português', owner: 'Este livro pertence a:' },
  en: { name: 'Inglês', owner: 'This book belongs to:' },
};

function interiorPages(n) {
  let total = 2 + n * 2; // folha de rosto + verso, desenho + verso em branco
  if (total < 24) total = 24;
  if (total % 2) total += 1;
  return total;
}

function slug(s) {
  return (s || 'livro')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'livro';
}

function textsFor(plan, lang) {
  if (lang === 'en') {
    const en = plan.en || {};
    return { title: en.title || '', subtitle: en.subtitle || '', description: en.description || '', pages: plan.pages.map((p) => p.text_en || '') };
  }
  return { title: plan.title || '', subtitle: plan.subtitle || '', description: plan.description || '', pages: plan.pages.map((p) => p.text || '') };
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('imagem inválida'));
    img.src = src;
  });
}

async function toJpeg(src, aspect, scale = 1) {
  const img = await loadImg(src);
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (aspect) {
    if (sw / sh > aspect) { const nw = sh * aspect; sx = (sw - nw) / 2; sw = nw; }
    else { const nh = sw / aspect; sy = (sh - nh) / 2; sh = nh; }
  }
  const c = document.createElement('canvas');
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/jpeg', 0.92), w: c.width, h: c.height };
}

async function getJsPDF() {
  const m = await import('jspdf');
  return m.jsPDF;
}

function drawTitleBox(doc, fx, panelW, top, title, subtitle) {
  const innerW = panelW - 2.0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(38);
  const tl = doc.splitTextToSize(title || '', innerW);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(16);
  const sl = subtitle ? doc.splitTextToSize(subtitle, innerW) : [];
  const titleY = top + 0.72;
  const titleEnd = titleY + (tl.length - 1) * (38 / 72) * 1.15;
  let subY = titleEnd, subEnd = titleEnd;
  if (sl.length) { subY = titleEnd + 0.45; subEnd = subY + (sl.length - 1) * (16 / 72) * 1.15; }
  const boxH = subEnd + 0.3 - top;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(29, 27, 25);
  doc.setLineWidth(0.05);
  doc.roundedRect(fx + 0.7, top, panelW - 1.4, boxH, 0.15, 0.15, 'FD');
  doc.setTextColor(29, 27, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(38);
  doc.text(tl, fx + panelW / 2, titleY, { align: 'center' });
  if (sl.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(16);
    doc.text(sl, fx + panelW / 2, subY, { align: 'center' });
  }
}

async function buildInterior(plan, imgs, lang) {
  const jsPDF = await getJsPDF();
  const t = textsFor(plan, lang);
  const doc = new jsPDF({ unit: 'in', format: [8.5, 11], compress: true });
  const total = interiorPages(plan.pages.length);

  doc.setTextColor(29, 27, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  const tl = doc.splitTextToSize(t.title, 6.5);
  doc.text(tl, 4.25, 3.3, { align: 'center' });
  const afterTitle = 3.3 + (tl.length - 1) * (30 / 72) * 1.15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(15);
  doc.text(doc.splitTextToSize(t.subtitle, 6.5), 4.25, afterTitle + 0.6, { align: 'center' });
  doc.setFontSize(16);
  doc.text(LANGS[lang].owner, 4.25, 7.2, { align: 'center' });
  doc.setLineWidth(0.02);
  doc.line(1.75, 8.1, 6.75, 8.1);
  doc.addPage(); // verso em branco
  let used = 2;

  for (let i = 0; i < plan.pages.length; i++) {
    doc.addPage();
    used++;
    const im = imgs[i];
    if (im?.src) {
      const j = await toJpeg(im.src, null, 2);
      const boxW = 7.3, boxH = 8.4;
      let w = boxW, h = (w * j.h) / j.w;
      if (h > boxH) { h = boxH; w = (h * j.w) / j.h; }
      doc.addImage(j.data, 'JPEG', (8.5 - w) / 2, 0.6, w, h);
    }
    const text = t.pages[i] || '';
    if (text) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(14);
      doc.text(doc.splitTextToSize(text, 7.0), 4.25, 9.55, { align: 'center' });
    }
    doc.addPage(); // verso em branco, para a tinta não vazar
    used++;
  }
  while (used < total) { doc.addPage(); used++; }
  return doc.output('blob');
}

async function buildCover(plan, imgs, lang, mode) {
  const jsPDF = await getJsPDF();
  const t = textsFor(plan, lang);

  if (mode === 'front') {
    const W = 8.5, H = 11;
    const doc = new jsPDF({ unit: 'in', format: [W, H], compress: true });
    const j = await toJpeg(imgs.cover.src, W / H, 1.5);
    doc.addImage(j.data, 'JPEG', 0, 0, W, H);
    drawTitleBox(doc, 0, W, 0.675, t.title, t.subtitle);
    return doc.output('blob');
  }

  const pages = interiorPages(plan.pages.length);
  const spine = pages * SPINE_PER_PAGE;
  const panel = 8.625; // 8,5 pol. + 0,125 de sangria externa
  const W = panel * 2 + spine;
  const H = 11.25;
  const doc = new jsPDF({ unit: 'in', format: [W, H], orientation: 'landscape', compress: true });
  const fx = panel + spine;

  doc.setFillColor(255, 210, 63);
  doc.rect(0, 0, panel + spine, H, 'F');

  const j = await toJpeg(imgs.cover.src, panel / H, 1.5);
  doc.addImage(j.data, 'JPEG', fx, 0, panel, H);
  drawTitleBox(doc, fx, panel, 0.8, t.title, t.subtitle);

  doc.setTextColor(29, 27, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  const bt = doc.splitTextToSize(t.title, panel - 1.5);
  doc.text(bt, 0.75, 1.2);
  const y = 1.2 + bt.length * (20 / 72) * 1.15 + 0.3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  const lh = (13 / 72) * 1.15;
  let dl = doc.splitTextToSize(t.description, panel - 1.5);
  const maxLines = Math.floor((H - 2.4 - y) / lh); // área do código de barras fica livre
  if (dl.length > maxLines) dl = dl.slice(0, maxLines);
  doc.text(dl, 0.75, y);

  if (pages >= 79) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const tw = doc.getTextWidth(t.title);
    doc.text(t.title, panel + spine / 2 - 0.06, H / 2 - tw / 2, { angle: 270 });
  }
  return doc.output('blob');
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function newId() {
  try { return crypto.randomUUID(); } catch { return String(Date.now()) + Math.random().toString(16).slice(2); }
}

function fmtDate(ts) {
  try { return new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; }
}

export default function Studio() {
  const [pass, setPass] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [idea, setIdea] = useState('');
  const [count, setCount] = useState(12);
  const [age, setAge] = useState(AGES[1]);
  const [bilingual, setBilingual] = useState(true);
  const [plan, setPlan] = useState(null);
  const [imgs, setImgs] = useState({});
  const [bookId, setBookId] = useState(null);
  const [createdAt, setCreatedAt] = useState(null);
  const [books, setBooks] = useState([]);
  const [planning, setPlanning] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  async function refreshLibrary() {
    try { setBooks(await listBooks()); } catch {}
  }

  useEffect(() => {
    try {
      setPass(localStorage.getItem('tg-pass') || '');
      setApiKey(localStorage.getItem('tg-openai') || '');
    } catch {}
    refreshLibrary();
  }, []);

  // Salva o livro aberto na biblioteca sempre que o roteiro ou os desenhos mudam
  useEffect(() => {
    if (!bookId || !plan) return;
    const t = setTimeout(async () => {
      const done = {};
      for (const k of Object.keys(imgs)) if (imgs[k]?.status === 'done') done[k] = imgs[k].src;
      try {
        await saveBook({ id: bookId, createdAt: createdAt || Date.now(), updatedAt: Date.now(), plan, imgs: done, age });
        refreshLibrary();
      } catch (e) {
        setError('Não foi possível salvar o livro na lista: ' + e.message);
      }
    }, 700);
    return () => clearTimeout(t);
  }, [plan, imgs, bookId]);

  function savePass(v) {
    setPass(v);
    try { localStorage.setItem('tg-pass', v); } catch {}
  }

  function saveKey(v) {
    const k = v.trim();
    setApiKey(k);
    try { localStorage.setItem('tg-openai', k); } catch {}
  }

  async function api(path, body) {
    if (!apiKey) throw new Error('Cole sua chave da OpenAI no campo "Chave da OpenAI", no topo da página.');
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-password': pass, 'x-openai-key': apiKey },
      body: JSON.stringify(body),
    });
    let d = {};
    try { d = await r.json(); } catch {}
    if (!r.ok) throw new Error(d.error || `Erro ${r.status} no servidor.`);
    return d;
  }

  async function makePlan() {
    setError('');
    setPlanning(true);
    try {
      const d = await api('/api/plan', { idea, pages: count, age, bilingual });
      setPlan(d.plan);
      setImgs({});
      setBookId(newId());
      setCreatedAt(Date.now());
    } catch (e) {
      setError(e.message);
    } finally {
      setPlanning(false);
    }
  }

  function openBook(b) {
    if (drawing || exporting) return;
    const restored = {};
    for (const k of Object.keys(b.imgs || {})) restored[k] = { status: 'done', src: b.imgs[k] };
    setPlan(b.plan);
    setImgs(restored);
    setBookId(b.id);
    setCreatedAt(b.createdAt);
    if (b.age) setAge(b.age);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function removeBook(b) {
    const title = b.plan?.title || 'este livro';
    if (!window.confirm(`Excluir "${title}" da lista? O roteiro e os desenhos salvos neste navegador serão apagados e não dá para desfazer.`)) return;
    try {
      await deleteBook(b.id);
      if (b.id === bookId) newBook();
      refreshLibrary();
    } catch (e) {
      setError('Não foi possível excluir: ' + e.message);
    }
  }

  function newBook() {
    setPlan(null);
    setImgs({});
    setBookId(null);
    setCreatedAt(null);
    setIdea('');
    setError('');
  }

  function editPlan(field, value) {
    setPlan((p) => ({ ...p, [field]: value }));
  }

  function editEn(field, value) {
    setPlan((p) => ({ ...p, en: { ...(p.en || {}), [field]: value } }));
  }

  function editPage(i, field, value) {
    setPlan((p) => ({ ...p, pages: p.pages.map((pg, j) => (j === i ? { ...pg, [field]: value } : pg)) }));
  }

  async function genOne(key, currentPlan = plan) {
    setImgs((s) => ({ ...s, [key]: { status: 'loading' } }));
    try {
      const scene = key === 'cover' ? currentPlan.coverScene : currentPlan.pages[key].scene;
      const d = await api('/api/image', {
        scene,
        characters: currentPlan.characters,
        kind: key === 'cover' ? 'cover' : 'page',
        age,
      });
      setImgs((s) => ({ ...s, [key]: { status: 'done', src: d.image } }));
    } catch (e) {
      setImgs((s) => ({ ...s, [key]: { status: 'error', msg: e.message } }));
    }
  }

  async function genAll() {
    setError('');
    setDrawing(true);
    const keys = ['cover', ...plan.pages.map((_, i) => i)].filter((k) => imgs[k]?.status !== 'done');
    let next = 0;
    const worker = async () => {
      while (next < keys.length) {
        const k = keys[next++];
        await genOne(k, plan);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setDrawing(false);
  }

  async function copy(label, text) {
    try {
      await navigator.clipboard.writeText(text || '');
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    } catch {}
  }

  function fileName(lang, kind) {
    return `${slug(textsFor(plan, lang).title || plan.title)}-${lang}-${kind}.pdf`;
  }

  function build(lang, kind) {
    if (kind === 'miolo') return buildInterior(plan, imgs, lang);
    return buildCover(plan, imgs, lang, kind === 'capa-frente' ? 'front' : 'wrap');
  }

  async function downloadOne(lang, kind) {
    setExporting(`${lang}-${kind}`);
    setError('');
    try {
      download(await build(lang, kind), fileName(lang, kind));
    } catch (e) {
      setError('Não foi possível montar o arquivo: ' + e.message);
    } finally {
      setExporting('');
    }
  }

  async function downloadAll() {
    setExporting('zip');
    setError('');
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      for (const lang of langs) {
        const folder = zip.folder(LANGS[lang].name.toLowerCase());
        for (const k of KINDS) folder.file(fileName(lang, k.id), await build(lang, k.id));
      }
      const out = await zip.generateAsync({ type: 'blob' });
      download(out, `${slug(plan.title)}-kdp.zip`);
    } catch (e) {
      setError('Não foi possível montar o pacote: ' + e.message);
    } finally {
      setExporting('');
    }
  }

  const hasEn = !!(plan && plan.en);
  const langs = hasEn ? ['pt', 'en'] : ['pt'];
  const keys = plan ? ['cover', ...plan.pages.map((_, i) => i)] : [];
  const doneCount = keys.filter((k) => imgs[k]?.status === 'done').length;
  const allDone = plan && doneCount === keys.length;
  const totalPages = plan ? interiorPages(plan.pages.length) : 0;
  const spineIn = totalPages * SPINE_PER_PAGE;

  function metaBlock(lang) {
    const isEn = lang === 'en';
    const src = isEn ? plan.en || {} : plan;
    const set = isEn ? editEn : editPlan;
    const kw = (src.keywords || []).join('\n');
    const id = (f) => `${lang}-${f}`;
    return (
      <div className="meta" key={lang}>
        <h3>{isEn ? 'Versão em inglês' : 'Versão em português'}</h3>
        <div className="copyrow">
          <label><span>{isEn ? 'Title' : 'Título'}</span><input value={src.title || ''} onChange={(e) => set('title', e.target.value)} /></label>
          <button className="alt" onClick={() => copy(id('title'), src.title)}>{copied === id('title') ? 'Copiado' : 'Copiar'}</button>
        </div>
        <div className="copyrow">
          <label><span>{isEn ? 'Subtitle' : 'Subtítulo'}</span><input value={src.subtitle || ''} onChange={(e) => set('subtitle', e.target.value)} /></label>
          <button className="alt" onClick={() => copy(id('sub'), src.subtitle)}>{copied === id('sub') ? 'Copiado' : 'Copiar'}</button>
        </div>
        <div className="copyrow">
          <label><span>{isEn ? 'Description (Amazon.com)' : 'Descrição (Amazon.com.br)'}</span><textarea rows={7} value={src.description || ''} onChange={(e) => set('description', e.target.value)} /></label>
          <button className="alt" onClick={() => copy(id('desc'), src.description)}>{copied === id('desc') ? 'Copiado' : 'Copiar'}</button>
        </div>
        <div className="copyrow">
          <label><span>{isEn ? 'Keywords (one per line)' : 'Palavras-chave (uma por linha)'}</span><textarea rows={7} value={kw} onChange={(e) => set('keywords', e.target.value.split('\n'))} /></label>
          <button className="alt" onClick={() => copy(id('kw'), kw)}>{copied === id('kw') ? 'Copiado' : 'Copiar'}</button>
        </div>
      </div>
    );
  }

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <h1>Traço & Giz</h1>
          <p className="tagline">Da ideia ao livro de colorir pronto para enviar ao KDP.</p>
        </div>
        <div className="creds">
          <label className="pass key">
            <span>Chave da OpenAI</span>
            <input type="password" value={apiKey} onChange={(e) => saveKey(e.target.value)} placeholder="sk-..." autoComplete="off" spellCheck={false} />
            <small>{apiKey ? 'Salva só neste navegador.' : 'Cole aqui a chave criada em platform.openai.com.'}</small>
          </label>
          <label className="pass">
            <span>Senha de acesso</span>
            <input type="password" value={pass} onChange={(e) => savePass(e.target.value)} autoComplete="current-password" />
            <small>&nbsp;</small>
          </label>
        </div>
      </header>

      {error && <div className="error" role="alert">{error}</div>}

      {books.length > 0 && (
        <section className="step" style={{ '--c': 'var(--grape)' }}>
          <h2>Meus livros<span className="spacer" /><button className="alt" onClick={newBook} disabled={!plan}>Novo livro</button></h2>
          <p className="hint">Cada livro é salvo automaticamente com o roteiro e os desenhos, neste navegador. Abra um livro para editar ou baixar os arquivos de novo.</p>
          <div className="library">
            {books.map((b) => {
              const total = (b.plan?.pages?.length || 0) + 1;
              const done = Object.keys(b.imgs || {}).length;
              return (
                <div className={`book${b.id === bookId ? ' current' : ''}`} key={b.id}>
                  <div className="thumb">
                    {b.imgs?.cover ? <img src={b.imgs.cover} alt="" /> : <span>Capa ainda não gerada</span>}
                  </div>
                  <h3>{b.plan?.title || 'Sem título'}</h3>
                  <small>{b.plan?.en ? 'PT e EN' : 'PT'} · {done} de {total} desenhos<br />{fmtDate(b.updatedAt)}</small>
                  <div className="btns">
                    <button className="alt" onClick={() => openBook(b)} disabled={b.id === bookId || drawing || !!exporting}>{b.id === bookId ? 'Aberto' : 'Abrir'}</button>
                    <button className="danger" onClick={() => removeBook(b)} disabled={drawing || !!exporting}>Excluir</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="step" style={{ '--c': 'var(--sun)' }}>
        <h2><span className="num">1</span>A ideia</h2>
        <p className="hint">Descreva o tema em uma frase ou cole uma história pronta. Personagens de marcas conhecidas são trocados por originais, para o livro não ser barrado na Amazon.</p>
        <label>
          <span>Ideia ou história</span>
          <textarea rows={6} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Ex.: um ouriço resmungão que odeia o barulho do Natal e acaba virando o mascote da festa da vila" />
        </label>
        <div className="row">
          <label>
            <span>Número de desenhos</span>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {COUNTS.map((c) => <option key={c} value={c}>{c} desenhos</option>)}
            </select>
          </label>
          <label>
            <span>Faixa etária</span>
            <select value={age} onChange={(e) => setAge(e.target.value)}>
              {AGES.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={bilingual} onChange={(e) => setBilingual(e.target.checked)} />
          <span>Gerar também a versão em inglês (textos, título, descrição e palavras-chave)</span>
        </label>
        <div className="actions">
          <button onClick={makePlan} disabled={planning || idea.trim().length < 10}>
            {planning ? 'Escrevendo o roteiro…' : 'Criar roteiro'}
          </button>
          {planning && <span className="status">Leva cerca de um minuto.</span>}
          {plan && !planning && <span className="status">Criar um roteiro novo começa outro livro; o atual continua salvo na lista.</span>}
        </div>
      </section>

      {plan && (
        <section className="step" style={{ '--c': 'var(--sky)' }}>
          <h2><span className="num">2</span>O roteiro</h2>
          <p className="hint">Ajuste o que quiser antes de desenhar. Os textos aparecem embaixo de cada desenho; a cena é o pedido enviado ao gerador de imagens, em inglês, e vale para as duas versões.</p>
          {plan.replaced?.length > 0 && (
            <div className="notice">Trocamos {plan.replaced.join(', ')} por personagens originais, para o livro poder ser vendido no KDP.</div>
          )}
          <div className={`metas${hasEn ? '' : ' single'}`}>
            {langs.map((l) => metaBlock(l))}
          </div>
          <div className="shared">
            <h3>Desenhos</h3>
            <label><span>Personagens (descrição visual, em inglês)</span><textarea rows={3} value={plan.characters || ''} onChange={(e) => editPlan('characters', e.target.value)} /></label>
            <label><span>Cena da capa (em inglês)</span><textarea rows={2} value={plan.coverScene || ''} onChange={(e) => editPlan('coverScene', e.target.value)} /></label>
          </div>
          <div className="pages">
            {plan.pages.map((pg, i) => (
              <div className={`pageedit${hasEn ? ' bi' : ''}`} key={i}>
                <div className="pn">{i + 1}</div>
                <label><span>Texto em português</span><textarea rows={3} value={pg.text || ''} onChange={(e) => editPage(i, 'text', e.target.value)} /></label>
                {hasEn && <label><span>Text in English</span><textarea rows={3} value={pg.text_en || ''} onChange={(e) => editPage(i, 'text_en', e.target.value)} /></label>}
                <label><span>Cena do desenho</span><textarea rows={3} value={pg.scene || ''} onChange={(e) => editPage(i, 'scene', e.target.value)} /></label>
              </div>
            ))}
          </div>
        </section>
      )}

      {plan && (
        <section className="step" style={{ '--c': 'var(--leaf)' }}>
          <h2><span className="num">3</span>Os desenhos</h2>
          <p className="hint">A capa sai colorida e as páginas em contorno preto, sem texto, servindo para as duas versões. Se um desenho não ficar bom, ajuste a cena no roteiro e gere só ele de novo.</p>
          <div className="actions" style={{ marginTop: 0, marginBottom: 22 }}>
            <button onClick={genAll} disabled={drawing || allDone}>
              {drawing ? 'Desenhando…' : doneCount > 0 ? 'Gerar os que faltam' : 'Gerar todos os desenhos'}
            </button>
            <span className="status">{doneCount} de {keys.length} prontos</span>
          </div>
          <div className="grid">
            {keys.map((k) => {
              const im = imgs[k];
              return (
                <div className="cell" key={k}>
                  <div className={`sheet${k === 'cover' ? ' cover' : ''}`}>
                    <span className="tag">{k === 'cover' ? 'Capa' : `Pág. ${k + 1}`}</span>
                    {im?.status === 'done' && <img src={im.src} alt={k === 'cover' ? 'Capa' : `Desenho da página ${k + 1}`} />}
                    {im?.status === 'loading' && <span className="msg drawing">Desenhando…</span>}
                    {im?.status === 'error' && <span className="msg bad">{im.msg}</span>}
                    {!im && <span className="msg">Ainda não gerado</span>}
                  </div>
                  <button className="alt" onClick={() => genOne(k)} disabled={im?.status === 'loading'}>
                    {im?.status === 'done' ? 'Gerar de novo' : 'Gerar este'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {plan && (
        <section className="step" style={{ '--c': 'var(--berry)' }}>
          <h2><span className="num">4</span>Os arquivos para o KDP</h2>
          <p className="hint">No KDP, escolha brochura, 8,5 × 11 polegadas, miolo em preto e branco, papel branco, sem sangria no miolo e capa brilhante ou fosca. Envie a capa completa; a frente sozinha serve para divulgação e para o eBook.</p>
          <ul className="specs">
            <li><b>Miolo:</b> {totalPages} páginas (cada desenho tem o verso em branco)</li>
            <li><b>Lombada:</b> {spineIn.toFixed(3)} pol. ({(spineIn * 25.4).toFixed(1)} mm){totalPages < 79 ? ', sem texto, como o KDP exige abaixo de 79 páginas' : ''}</li>
            <li><b>Capa completa:</b> {(17.25 + spineIn).toFixed(3)} × 11,25 pol., com contracapa, lombada e sangria</li>
            <li><b>Só a frente:</b> 8,5 × 11 pol.</li>
          </ul>
          <div className="actions" style={{ marginTop: 0 }}>
            <button onClick={downloadAll} disabled={!allDone || !!exporting}>
              {exporting === 'zip' ? 'Montando o pacote…' : hasEn ? 'Baixar tudo, PT e EN (.zip)' : 'Baixar tudo (.zip)'}
            </button>
            {!allDone && <span className="status">Gere todos os desenhos para liberar os arquivos.</span>}
          </div>
          <div className="dl">
            {langs.map((lang) => (
              <div className="dlrow" key={lang}>
                <b>{LANGS[lang].name}</b>
                {KINDS.map((k) => (
                  <button key={k.id} className="alt" onClick={() => downloadOne(lang, k.id)} disabled={!allDone || !!exporting}>
                    {exporting === `${lang}-${k.id}` ? 'Montando…' : k.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      <footer>Os desenhos são gerados com IA. Confira cada página antes de publicar.</footer>
    </main>
  );
}
