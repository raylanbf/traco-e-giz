# Traço & Giz

App para criar livros de colorir infantis prontos para a Amazon KDP, em português e inglês.

## Como funciona

1. **A ideia:** descreva o tema ou cole uma história, escolha o número de desenhos e a faixa etária.
2. **O roteiro:** a IA gera título, subtítulo, descrição, 7 palavras-chave e o texto de cada página, em português e (opcional) em inglês. Tudo é editável.
3. **Os desenhos:** capa colorida e páginas em contorno preto, gerados com o GPT Image 2.
4. **Os arquivos:** miolo, capa completa (com contracapa e lombada) e só a frente, em PDF, para cada idioma, ou tudo num ZIP.

Os livros ficam salvos automaticamente no navegador (IndexedDB), na seção "Meus livros".

## Configuração

- A chave da OpenAI é colada no campo do topo da página e fica salva só no navegador.
- Opcionalmente, defina `OPENAI_API_KEY` nas variáveis de ambiente da Vercel.
- `APP_PASSWORD` (variável de ambiente) protege as rotas da API com uma senha.
- `OPENAI_TEXT_MODEL` e `OPENAI_IMAGE_MODEL` trocam os modelos (padrão: `gpt-5-mini` e `gpt-image-2`).

## Desenvolvimento

```bash
npm install
npm run dev
```

Formato do KDP: brochura 8,5 × 11 polegadas, miolo preto e branco, papel branco. A lombada é calculada com 0,002252 pol. por página.
