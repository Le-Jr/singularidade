# Arte e áudio

## Direção visual

**Pixel art moderna (32 bits):** sprites de baixa resolução combinados com efeitos que consoles antigos não tinham, como brilho aditivo, gradientes radiais, partículas às centenas, tremor de tela e inversão de cores. A referência é o "modern pixel graphics" dos indies atuais, não a limitação literal de um console.

- **Resolução interna:** 400 × 225, ampliada sem suavização.
- **Atmosfera:** madrugada numa zona de testes militar arrasada. Chão de placas de concreto chanfradas (cada placa com um tom), crateras com borda iluminada, rachaduras com tufos de mato seco, manchas de óleo, poças irradiadas fracas, marcas de queimado, entulho, sacos de areia, tambores vistos de cima, círculo de alvo pintado e faixas de alerta.
- **Luz de lanterna (20 Minutes Till Dawn):** uma máscara escura centrada em Ômega escurece o chão longe dele. Ela fica abaixo de inimigos, projéteis e perigos, então só o cenário perde brilho; tudo que pode machucar continua legível.
- **Contraste de leitura:** Ômega é a coisa mais luminosa da tela: corpo azul com núcleo branco e um halo azul-gelo grande. Os projéteis inimigos têm cores saturadas por facção, e o chão é escuro e dessaturado. Atenção: os projéteis da Égide (`#7ff0e0`) e da Sentinela (`#6bf3ff`) são da mesma família de cor; Ômega se distingue pelo tamanho, pelo branco e pelo halo. Uma facção nova não deve usar azul-claro nem branco.

## Paleta

### Interface

| Token | Cor | Uso |
|---|---|---|
| `--void` | `#0c0a12` | Fundo da página |
| `--ink` | `#f1e8d4` | Texto principal |
| `--dim` | `#8a7fa0` | Texto secundário |
| `--gold` | `#ffd25e` | Destaques, botões, marca Ω de Ômega |
| `--ember` | `#ff5a3c` | Perigo, chefes, "Novo poder" |
| `--violet` | `#9b7bff` | XP, nível das cartas |

### Facções (projéteis)

| Facção | Cor do projétil |
|---|---|
| Soldados | laranja `#ff7a3c` |
| Tanques | âmbar `#ffb23e` |
| Caças | vermelho `#ff5a3c` |
| Agentes | carmim `#ff3b5c` |
| Maçons | rosa-rubi `#ff4a6a` |
| Alienígenas | verde-menta `#9dffbf` |
| Égide | ciano-esverdeado `#7ff0e0` |
| Valquíria | lavanda `#d9c6ff` |
| Titã | laranja `#ff8a3c` e amarelo `#ffde59` |
| Sentinela | ciano `#6bf3ff` |

## Tipografia

- **Pixelify Sans** (títulos, números grandes): pixelada, mas com curvas modernas.
- **Silkscreen** (rótulos, HUD, botões): bitmap clássica, sempre em maiúsculas com espaçamento entre letras.
- Fallback: `ui-monospace, Menlo, monospace`.

## HUD

Placas com borda de pixel em 3 degraus e cantoneiras douradas (`.plate`), no molde de Soul Knight e 20 Minutes Till Dawn:

- **Status (canto superior esquerdo):** retrato de Ômega recortado do próprio sprite (fundo azul), barra de vida segmentada em 10% com rastro branco de dano que alcança a barra depois de 0,3 s, e o retrato pisca ao levar dano. Inventário logo abaixo.
- **Relógio (centro):** tempo, ameaça atual numa etiqueta brasa e 8 marcadores de nível de ameaça (o atual pisca).
- **Chefe:** retrato do herói, nome, caveira e barra segmentada com rastro de dano que brilha a cada golpe.
- **Contadores (direita):** abates e pontos; o número de abates dá um pulo quando muda.
- **Barra de poderes:** recarga circular com os segundos restantes no centro e um clarão quando o poder volta.
- **Vida baixa:** vinheta vermelha pulsando nas bordas, mais forte quanto menos vida (abaixo de 35%).
- **Avisos:** título entra com um "pop"; nova ameaça vira etiqueta brasa.
- **Entrada de herói (cut-in):** por 1,7 s uma faixa inclinada na cor do herói atravessa a arena com o retrato grande, o nome e o epíteto, enquanto o jogo roda a 30% da velocidade.
- **Durante o chefe:** o relógio encolhe para uma linha e a barra do herói ocupa o centro do topo.
- **Sequência (canto direito):** aparece a partir de 5 abates com menos de 2,2 s entre eles; muda de cor em 25, 50 e 100. É só visual, não altera a pontuação.
- **Transparência:** qualquer placa fica quase transparente quando Ômega ou o herói passa por baixo dela.
- **Cartas de evolução:** entram em sequência; poder novo tem borda brasa e fita "NOVO", último nível tem borda dourada.
- **Fim de jogo:** além do placar, mostra os **raspões** (projéteis que passaram a menos de 9 px sem acertar).

### Ícones

Ícones 16 × 16 em `src/render/iconArt.ts`, um por evolução (raio, apagar, teleporte, ampulheta, clones, estrela cadente, escudo, rajadas, aura, coração dourado, cruz verde) mais coração vermelho (vida), caveira (abates) e estrela (pontos). Viram imagens no DOM via `src/ui/icons.ts`, ampliadas sem suavização. O mesmo módulo recorta retratos das figuras do jogo: `omega` e `boss0`…`boss3`.

## Sprites

Os personagens não são mais grades de texto: são **figuras posadas** (`src/render/figures.ts`) feitas de cápsulas, elipses, placas e pixels soltos, transformadas em pixel art por um rasterizador próprio (`src/render/rig.ts`). Ele aplica luz fixa vinda do alto à esquerda, rampas curtas de cor por material, contorno escuro no tom do personagem e uma máscara dos pixels emissivos. Como a figura é geometria, a mesma pose serve à arena (1×), ao título, à cutscene e ao cut-in (3× ou mais, com detalhes extras).

| Figura | Caixa | Animações |
|---|---|---|
| Ômega | 36 × 36 | Respirar (12 quadros), voar para a frente, para trás, para cima e para baixo (8 cada), raio em 7 direções × 3, apagar 7, teleporte 5, ferido 2, ascensão 8, morte 8. Dois elétrons orbitam na frente e atrás do corpo |
| Pesquisador | 26 × 26 | Andar 8, parado, bater na porta 4. Só na cutscene |
| Soldado | 26 × 24 | Andar 8, atirar 3 (clarão no cano) |
| Agente | 26 × 28 | Andar 8, atirar 3 |
| Maçom | 26 × 28 | Flutuar 8, conjurar 5 |
| Tanque | 28 × 24 | Esteiras 4; torre à parte em 24 direções, com recuo |
| Caça | 36 × 24 | 8 (pós-combustor) |
| Disco alienígena | 30 × 22 | 12 (luzes girando) |
| Míssil | 24 × 24 | 24 direções × 2 |
| Égide, Valquíria, Sentinela | 64 × 60 | Parado, ataque e especial; o escudo da Égide aponta para Ômega |
| Titã | 80 × 72 | Parado, ataque e especial |

- **Pixels emissivos:** olhos, visores, motores e núcleos viram um halo aditivo que pulsa sobre o sprite.
- **Dano:** inimigos piscam em silhueta branca por 60 ms; heróis apenas clareiam, para continuarem visíveis sob o raio contínuo.
- **Morte:** a silhueta estoura; quem é apagado sobe em fatias finas.
- **Projéteis:** cada facção tem forma e cor próprias, sempre com contorno escuro e núcleo claro.
- **Hitbox:** um ponto no peito de Ômega aparece quando há projéteis por perto.
- **Sombras:** elipses escuras sob todos; quem voa tem sombra menor e mais afastada.
- As caixas são maiores que as colisões, que não mudaram.

## Tela de título

Cena pintada em pixel art na mesma resolução do jogo (400 × 225, `src/ui/TitleScreen.ts` + `src/ui/scenery.ts`): céu com estrelas piscando e lua, serra ao fundo, a base com o domo do reator rachado e brilhando em azul, chaminé com farol vermelho, holofotes vermelho e branco varrendo o céu, soldados marchando na cerca com visores acesos, um caça cruzando a cada 9 s e Ômega flutuando sobre o domo com dois anéis de órbita e poeira subindo pela luz dele. O lado esquerdo escurece para o menu ficar legível. O logo pulsa um brilho azul; o botão em foco ganha um losango dourado.

## Cutscene da história

`src/ui/Cutscene.ts`, desenhada em canvas 400 × 225 com faixas pretas de cinema, legenda em máquina de escrever e fade entre cenas (cerca de 59 s):

| # | Id | Duração | Cena | Legenda |
|---|---|---|---|---|
| 1 | `base` | 5,5 s | A base à noite, holofotes e patrulhas | Zona de Teste 7. 03:14 da manhã. |
| 2 | `camara` | 6 s | O pesquisador anda até a câmara do reator | Um teste de rotina. Você entrou na câmara do reator para um último ajuste. |
| 3 | `falha` | 6 s | Alarme, raios, "FALHA" no monitor; ele bate na porta | Então o reator falhou. E a porta trancou com você lá dentro. |
| 4 | `desfeito` | 5,5 s | Clarão; o corpo se desfaz pixel a pixel | Por um instante, você deixou de existir. |
| 5 | `reforma` | 6,5 s | As partículas voltam e formam Ômega | Átomo por átomo, você aprendeu a existir de novo. |
| 6 | `olhos` | 4,5 s | Close: os olhos se acendem | Quando abriu os olhos, já não era humano. |
| 7 | `medo` | 7 s | Soldados atiram; as balas param no ar | Atiraram. Nada chegou até você. Deram um nome ao medo: ÔMEGA. |
| 8 | `exercitos` | 6,5 s | Exército, agentes, maçons, caças e o disco avançam | Agora exércitos, agentes, sociedades secretas e até alienígenas querem te parar. |
| 9 | `herois` | 6,5 s | Quatro painéis diagonais, um por herói | E os maiores heróis do mundo também. |
| 10 | `titulo` | 5 s | Ômega sobre a base e o logo | Sobreviva o máximo que puder. |

## Efeitos

| Efeito | Onde |
|---|---|
| Brilho radial pulsante | Ômega, clones, chefes |
| Anel de aura e partículas em órbita | Ômega |
| Raio em 3 camadas (halo, corpo, núcleo branco) | Raio Cósmico |
| Explosões de partículas por facção | Mortes |
| Poeira branca que sobe | Inimigos apagados |
| Inversão de cores da tela | Apagar da existência |
| Rastro fantasma | Teleporte |
| Mundo cinza azulado | Parar o Tempo |
| Linha piscante e relâmpago serrilhado | Valquíria Volt |
| Anel laranja expandindo | Titã Carmesim |
| Bloom (brilho que vaza dos pontos claros) | Sempre |
| Congelamento curto (hit-stop) | Apagar (0,07 s) e dano em Ômega (0,035 s) |
| Câmera lenta | Entrada de herói (1,5 s a 30%), herói derrotado (1,1 s a 35%) e morte de Ômega (1,1 s a 40%) |
| Zoom rápido da câmera | Apagar, teleporte, herói derrotado e morte |
| Círculo rúnico atrás do herói e cor do ar | Luta contra chefe |
| Vinheta escura nas bordas | Sempre |
| Luz de lanterna sobre o chão | Sempre, centrada em Ômega |
| Marcas de queimado com brasas que esfriam (7 s; 20 s para heróis) | Mortes normais (apagados não deixam rastro) |
| Poeira flutuando, mais visível perto de Ômega | Sempre (para no tempo parado) |
| Tela avermelhada | Ômega ferido |

## Áudio

Todos os sons são sintetizados em tempo real, sem arquivos (`src/audio/Synth.ts` e `src/audio/Music.ts`).

### Mixagem

- Barramento de efeitos e de música → master → compressor (cola a mixagem, evita estouro em explosões).
- **Reverb** de bunker de concreto (impulso de ruído gerado, 1,6 s) com envio por som.
- **Panorama estéreo:** sons com posição (rajadas, mortes, dano, relâmpagos) saem do lado da arena onde aconteceram.
- **Variação:** pequenas variações de afinação e de trecho do ruído a cada disparo, para sons repetidos não soarem robóticos.
- Sons repetidos têm limite de frequência para não saturar quando muitos inimigos morrem juntos.

### Efeitos

| Som | Construção |
|---|---|
| Rajada | Quadrada 1700 → 620 Hz + triângulo, bem baixas |
| Acerto em inimigo | Triângulo de 35 ms 1100 → 420 Hz |
| Morte de inimigo pequeno | Ruído varrendo para baixo + baque triangular + estalo agudo |
| Explosão (inimigo grande, Titã) | Estalo + ruído varrendo 1400 → 140 Hz + sub + detritos caindo |
| Explosão grande (chefe) | Como a anterior, mais longa, com reverb; abaixa a música por 1,6 s |
| Raio Cósmico | Zumbido contínuo (serras 82 e 124 Hz + quadrada 164 Hz) num filtro ressonante com LFO de 7 Hz |
| Apagar | Serra caindo 1800 → 45 Hz + ruído + sub + sinos FM no reverb; abaixa a música |
| Inimigo apagado | Brilho senoidal curto 2,4 → 3,6 kHz |
| Teleporte | Triângulo 260 → 1500 Hz + faísca aguda + sopro de ruído |
| Dano em Ômega | Quadrada 260 → 48 Hz + sub + ruído passa-faixa |
| Escudo de Fase | Sino FM (1175 e 1760 Hz) |
| Ascensão | Arpejo de 4 notas + brilho de ruído subindo |
| Evolução oferecida | Brilho de 4 senos no reverb |
| Evolução escolhida | Fanfarra de 4 notas (quadrada + triângulo) |
| Chegada de chefe | Sirene + metais graves desafinados + sub |
| Herói derrotado | Arpejo maior de 5 notas |
| Aviso de laser (Valquíria) | Dois bipes quadrados |
| Relâmpago | Ruído agudo + estalo + quadrada descendo |
| Parar o Tempo | "Fita parando" 1400 → 120 Hz + gongo grave longo; ao voltar, a fita sobe |
| Chuva de Estrelas | Impacto com sino 1760 → 880 Hz |
| Fim de jogo | Ruído varrendo para baixo + duas serras caindo + sub |
| Início | Subida filtrada + arpejo |
| Interface | Clique curto ao passar sobre cartas e botões; duas notas ao apertar |
| Alarme (cutscene) | Quatro buzinas quadradas alternando 660/520 Hz |
| Estrondo (cutscene) | Ruído grave longo + sub de 48 Hz |
| Reconstrução (cutscene) | Subida senoidal 110 → 880 Hz com ataque lento + arpejo agudo |
| Raspão | Senoide que sobe uma escala pentatônica a cada raspão seguido |
| Disparos inimigos | Fuzil, canhão, sino FM (maçons) e rajada de herói, sempre baixos |
| Entrada de herói (cutscene) | Serras desafinadas + sub + ruído |
| Carga, despertar, caças e disco (cutscene) | Subida filtrada; sub com sinos FM; ruído passando; senoides alternadas |

### Trilha procedural

Sequenciador de músicas escritas como dados (`src/audio/Music.ts`): andamento, escala, 8 acordes, melodia e padrões de bateria. O bumbo abaixa levemente o resto da mixagem (sidechain) e cada frase de 8 compassos termina numa virada com prato.

| Situação | Música |
|---|---|
| Título e pausa | Tema principal em sinos FM, na metade da velocidade, sobre pad |
| Cutscene | Trilha própria guiada pela tensão da cena: drone e notas soltas, depois pulso, tambores e melodia |
| Ameaça 0 (até 20 s) | Pad, chimbal e arpejo esparso (136 BPM, lá menor) |
| Ameaça 1 (20–60 s) | + bumbo e baixo; a melodia aparece nos compassos 9 a 16 |
| Ameaça 2 (60–135 s) | + caixa, chimbal em semicolcheias e arpejo com eco |
| Ameaça 3 (135 s+) | + melodia dobrada uma oitava acima |
| Capitão Égide | Marcha militar, 146 BPM |
| Valquíria Volt | Rápida e elétrica, 164 BPM |
| Titã Carmesim | Pesada, meio tempo, 124 BPM em modo frígio |
| Sentinela Estelar | Sincopada e mecânica, 150 BPM em modo dórico |
| Vida abaixo de 15% | Batimento cardíaco e mixagem abafada |
| Tempo parado | Mixagem bem abafada (420 Hz) |
| Fim de jogo | A música some em ~1 s |

A tecla M desliga efeitos e música juntos; no menu, **Efeitos** e **Música** ligam e desligam cada um (salvo no navegador). O áudio acorda no primeiro clique, toque ou tecla na tela de título.
