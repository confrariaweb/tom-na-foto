# Tom na Foto

App (navegador e PWA) que coloca o Tom nas fotos em que ele não saiu.

## Como funciona

1. O navegador prepara a foto e manda para o Worker.
2. O Worker junta as fotos de referência do Tom (guardadas no D1), sorteia uma pose que não saiu nas últimas 10 fotos e chama o modelo no OpenRouter.
3. O navegador compara o resultado com a original, recorta só a região do Tom e cola na foto original. O resto continua sendo a original.

As referências padrão do Tom ficam em `src/referencias/` e fazem parte do código, então **mantenha este repositório privado**. Uma foto enviada pelo app substitui a padrão.

As fotos do grupo não ficam guardadas no Worker. Só as de referência ficam.

## Publicar na Cloudflare

1. Em Workers & Pages, crie um Worker a partir deste repositório. Comando de deploy: `npx wrangler deploy`. O nome precisa ser `tom-na-foto`. O banco D1 é criado no primeiro deploy.
2. No Worker, em Settings, Variables and Secrets, cadastre como **Secret** o `OPENROUTER_API_KEY`: a chave do OpenRouter. Vale criar uma só para este app, com limite de crédito.
3. Abra o endereço do Worker e coloque a primeira foto.

## Acesso

O app não tem login: quem abre o endereço usa os créditos do OpenRouter e pode ver e trocar as fotos do Tom. A restrição de acesso é feita fora dele, na infraestrutura. Ela precisa cobrir todos os endereços do Worker, inclusive o `workers.dev` e os de preview.

## Domínio

Com `tomnafoto.com.br` registrado, adicione-o à Cloudflare e troque os servidores DNS no Registro.br pelos que ela indicar. Quando o domínio ficar ativo, abra o Worker em Settings, Domains & Routes, e adicione-o como Custom Domain.

## Ajustes (`wrangler.jsonc`)

| Variável | Para que serve |
| --- | --- |
| `MODELO` | Modelo do OpenRouter. Alternativa: `openai/gpt-image-2.6-sunburst` |
| `RESOLUCAO` | `1K` (mais barato), `2K` ou `4K` |
| `LIMITE_DIARIO` | Máximo de fotos por dia, somando todo mundo |

O texto que orienta a IA e a lista de poses ficam em `src/prompt.js`.

## Rodar no computador

```
npm install
cp .dev.vars.example .dev.vars   # preencha a chave
npm run dev
npm test
```
