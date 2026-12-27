# Hitei

[English below](#english)

![O Hitei dando nota 4,0 a um post de exemplo](docs/screenshot.png)

*Hitei*: gíria do X brasileiro para "meu post fez sucesso". O contrário é *flopei*.

Cole o post que você vai publicar no X, com ou sem imagem. O Hitei dá uma nota
de 0 a 10 com os pesos que o próprio X publicou no GitHub, mostra a conta linha por
linha e sugere mudanças que servem para aquele texto.

- **Determinístico.** O mesmo post recebe sempre a mesma nota. Não usa IA.
- **Privado.** Tudo roda no navegador. A página publicada proíbe conexões para fora.
- **Atualizado.** Um robô lê o repositório do X todo dia e abre um pull request
  quando um peso muda.
- **Em português e inglês.**

## O que é real e o que é estimativa

Os pesos são do X. A chance de alguém curtir, responder ou denunciar é estimativa
nossa, porque o X calcula isso para cada leitor e não publica. Por isso a nota
serve para comparar versões do mesmo post, e não para prever alcance. A conta
inteira está em [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

## Rodar

Precisa do Node 22 ou mais novo.

```sh
npm install
npm run dev            # abre em http://localhost:5173
npm test
npm run build          # gera dist/, um site estático
npm run sync:weights   # relê os pesos do repositório do X
```

## Publicar

`dist/` funciona em qualquer hospedagem de arquivos estáticos. No GitHub, o
workflow `ci` publica no Pages a cada push. Ligue antes duas opções em Settings:

- Pages > Source: **GitHub Actions**
- Actions > General: **Allow GitHub Actions to create and approve pull requests**,
  para o robô dos pesos

Em outra hospedagem, defina no build `VITE_REPO_URL` (mostra os links para o seu
repositório) e `VITE_SITE_URL` (endereço do site com barra no final, usado na
imagem de compartilhamento).

## Contribuir

A nota errou um post? Abra uma issue com o texto e a nota que você esperava.

| Arquivo | O que tem |
| --- | --- |
| `src/engine/features.ts` | O que lemos do texto e da imagem |
| `src/engine/score.ts` | Quanto cada coisa muda a chance, e a soma |
| `src/engine/suggest.ts` | As sugestões e como cada uma reescreve o post |
| `src/engine/engine.test.ts` | Os posts usados como teste |
| `src/copy.ts` | Todos os textos, nos dois idiomas |

## English

*Hitei* is Brazilian X slang for "my post was a hit".

Paste the post you are about to publish on X, with or without an image. Hitei
grades it from 0 to 10 using the ranking weights X published on GitHub, prints the
math line by line, and suggests changes that fit that text.

It is deterministic and uses no AI. It runs in your browser, and the published page
blocks outgoing connections. The weights are X's. The chance of each action is our
estimate, because X predicts it per reader and does not publish it. Use the grade to
compare versions of a post, not to predict reach.
[Read the methodology](docs/METHODOLOGY.md).

```sh
npm install
npm run dev
```

## Licença / License

[MIT](LICENSE). Character counting is ported from X's repository, under
[Apache 2.0](LICENSES/x-algorithm-Apache-2.0.txt). Independent project, not
affiliated with X Corp.
