# AnatomyS

Versão 1.0 beta 2.

App de estudo de anatomia humana em 3D: mostra a estrutura, você digita o nome, e a revisão volta no dia certo. Funciona no navegador, instala na tela inicial e abre sem internet.

## Usar no computador

```bash
npm install
```

```bash
npm run dev
```

## Publicar

No GitHub Pages, este comando gera o site e coloca no ar:

```bash
npm run publicar
```

Para outra hospedagem:

```bash
npm run build
```

Isso cria a pasta `dist`, um site estático que pode ir para qualquer hospedagem com HTTPS (Netlify, Cloudflare Pages, GitHub Pages). Sem HTTPS o celular não instala o app nem abre sem internet. Os caminhos são relativos, então funciona também em subpasta.

Ao publicar uma versão nova, o app se atualiza sozinho na próxima abertura. O progresso não se perde, desde que o endereço continue o mesmo.

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `src/telas` | As telas: Estudar, Sessão, Prova, Explorar, Progresso, Sobre |
| `src/cena.ts` | O visualizador 3D (three.js) |
| `src/texto.ts` | A correção das respostas digitadas (acentos, erros pequenos, sinônimos) |
| `src/srs.ts` | A repetição espaçada (FSRS) |
| `public/atlas` | Os modelos comprimidos e a lista de estruturas |
| `tools/dicas.txt`, `tools/musculos.txt` | As dicas, notas clínicas, origem, inserção, inervação e ação |
| `tests` | Testes automáticos: `npm test` |

O progresso fica só no aparelho (localStorage). Em Progresso dá para salvar e restaurar uma cópia.

## Refazer os modelos

Só é preciso para mudar nomes, dicas ou peças. Baixe os arquivos `.fbx`, `TA2.csv` e `Translations0.txt` do [Z-Anatomy](https://github.com/LluisV/Z-Anatomy) para uma pasta e rode:

```bash
node --max-old-space-size=6000 tools/1-extrair.mjs PASTA/arquivo.fbx PASTA_CACHE
```

```bash
node --max-old-space-size=6000 tools/2-montar.mjs PASTA_CACHE PASTA
```

## Licenças dos modelos

- [Z-Anatomy](https://www.z-anatomy.com/), CC BY-SA 4.0 (Gauthier Kervyn, Marcin Zielinski, Lluis Vinent).
- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), CC BY-SA 2.1 Japão (The Database Center for Life Science).
- Algumas peças (orelha interna e rim) só permitem uso não comercial. **Não venda o app nem coloque anúncios** com elas dentro.

Os modelos foram simplificados e comprimidos. A lista completa de créditos está na tela Sobre e precisa continuar lá. Os modelos derivados seguem a mesma licença CC BY-SA.
