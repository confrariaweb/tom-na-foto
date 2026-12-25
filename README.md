# Tom na Foto

App (navegador e PWA) que coloca o Tom nas fotos em que ele não saiu.

## Como funciona

1. O navegador prepara a foto e manda para o Worker.
2. O Worker junta a referência do Tom, sorteia uma pose que não saiu nas últimas 10 fotos e chama o modelo no OpenRouter.
3. O navegador compara o resultado com a original, recorta o Tom e quem precisou se ajustar para ele caber, e cola na foto original. O resto continua sendo a original.

A única referência do Tom é `src/referencias/tom-original.jpg`. O arquivo `tom.txt` ao lado é a mesma imagem em base64, inteira, no formato que vai para a IA. O app não aceita outras referências.

Nenhuma foto é guardada: a pessoa gera, baixa e pronto. O banco D1 só tem números e as últimas poses.

## Quantas fotos já foram geradas

Abra `/api/contagem` no endereço do app: total, hoje e por dia.

## Publicar na Cloudflare

1. Em Workers & Pages, crie um Worker a partir deste repositório. Comando de deploy: `npx wrangler deploy`. O nome precisa ser `tom-na-foto`. O banco D1 é criado no primeiro deploy.
2. No Worker, em Settings, Variables and Secrets, cadastre como **Secret** o `OPENROUTER_API_KEY`: a chave do OpenRouter. Vale criar uma só para este app, com limite de crédito.
3. Abra o endereço do Worker e escolha uma foto.

## Acesso

O app não tem login: quem abre o endereço usa os créditos do OpenRouter. A restrição de acesso é feita fora dele, na infraestrutura. Ela precisa cobrir todos os endereços do Worker, inclusive o `workers.dev` e os de preview.

Para a imagem aparecer ao compartilhar o link, a página inicial (`/`) e `/compartilhar.jpg` precisam abrir sem login. O que gasta créditos é só `/api/`.

## Domínio

O endereço é `https://tomnafoto.app`. Se um dia mudar, troque também em `public/index.html`, nas linhas da prévia de compartilhamento.

## Ajustes

No Worker, em Settings, Variables and Secrets, como **Text**. O deploy não apaga o que estiver lá.

| Variável | Padrão | Opções |
| --- | --- | --- |
| `MODELO` | `google/gemini-nano-banana-3` | `google/gemini-3.1-flash-lite-image`, `meta/muse-image-2`, `bytedance-seed/seedream-5-5`, `openai/gpt-image-2.6-sunburst` |
| `RESOLUCAO` | `2K` | `1K` ou `4K`, se o modelo aceitar |
| `LIMITE_DIARIO` | `30` | Máximo de fotos por dia, somando todo mundo |

O texto que orienta a IA e a lista de poses ficam em `src/prompt.js`.

## Rodar no computador

```
npm install
cp .dev.vars.example .dev.vars   # preencha a chave
npm run dev
npm test
```
