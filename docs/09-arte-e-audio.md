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
- **Avisos:** título entra com um "pop"; nova ameaça vira etiqueta brasa; chegada de chefe ganha faixas de alerta animadas e o rótulo "Alerta · super-herói".
- **Cartas de evolução:** entram em sequência; poder novo tem borda brasa e fita "NOVO", último nível tem borda dourada.
- **Menu:** desfile com todos os inimigos e os quatro heróis balançando.

### Ícones

Ícones 8 × 8 em `ICON_ART` (`src/render/art.ts`), um por evolução (raio, apagar, teleporte, ampulheta, clones, estrela cadente, escudo, rajadas, aura, coração dourado, cruz verde) mais coração vermelho (vida), caveira (abates) e estrela (pontos). Viram imagens no DOM via `src/ui/icons.ts`, ampliadas sem suavização. O mesmo módulo recorta retratos dos sprites do jogo: `omega`, `boss0`…`boss3` e `spr:<inimigo>`.

## Sprites

| Sprite | Tamanho | Descrição |
|---|---|---|
| Ômega | 12 × 16 | Ser azul luminoso e sereno, careca, olhos brancos sem pupila, marca Ω dourada na testa, flutuando com os pés apontados. Dois elétrons orbitam numa elipse inclinada, passando na frente e atrás do corpo. 12 quadros de respiração (braços ao lado → abrindo → palmas abertas → de volta, 8 quadros/s) e 4 de conjurar (braço estendido, 12 quadros/s) enquanto o Raio Cósmico está ativo; vira para o lado da mira. Halo emissivo nos olhos, marca, mãos e elétrons |
| Pesquisador | 8 × 12 | Jaleco, óculos e cabelo escuro; 2 quadros de passo. Só aparece na cutscene |
| Soldado | 10 × 11 | Capacete oliva com visor laranja luminoso, fuzil, cinto; 2 quadros de passo |
| Agente | 9 × 11 | Terno preto, óculos escuros com reflexo branco, gravata carmim luminosa e pistola; 2 quadros |
| Maçom | 9 × 12 | Capuz pontudo violeta, rosto na sombra com olhos rosa luminosos, medalhão de latão; barra do manto balança |
| Tanque | 16 × 11 | Blindagem oliva, escotilha, farol aceso e esteiras que rolam (2 quadros); canhão orientável à parte |
| Caça | 16 × 9 | Asas em delta, cabine ciano e pós-combustor que tremula |
| Disco alienígena | 14 × 8 | Cúpula de jade, olhos amarelos, luzes que alternam e feixe verde por baixo |
| Míssil | 9 × 4 | Ponta vermelha luminosa e chama que tremula |
| Égide | 16 × 16, em 2× | Gola alta, ombreiras, capa militar e escudo orientável |
| Valquíria | 16 × 16, em 2× | Coroa alada, cabelo assimétrico e manto de tempestade |
| Titã | 16 × 16, em 3× | Ombros largos, punhos grandes e fissuras incandescentes |
| Sentinela | 16 × 16, em 2× | Antenas, visor fechado, placas angulares e botas propulsoras |

Sprites definidos em código, com grupos de pixels sólidos, contornos escuros coloridos e rampas curtas de sombra, meio-tom e luz. A direção combina o contraste gótico de Vampire Survivors com a economia de cores de 20 Minutes Till Dawn, mantendo o cenário militar e os personagens originais. Chefes usam grades próprias em `BOSS_ROWS`, com paletas por material em `BOSS_PALETTES`.

Cada sprite tem uma versão de silhueta branca que pisca por 60 ms ao levar dano.

- **Pixels emissivos:** o campo `glow` de cada sprite lista os caracteres que brilham (olhos, visores, motores, faróis). Eles viram uma textura de halo aditiva que pulsa sobre o sprite, para os inimigos se destacarem no escuro.
- **Animação:** o campo `alt` é um segundo quadro (pernas, esteiras, chama, luzes); `frames` é uma tira completa (usada por Ômega: `PLAYER_IDLE` quadros de respiração seguidos de `PLAYER_CAST` de conjurar). Humanoides viram para o lado de Ômega. Clones usam os quadros de respiração fora de fase.
- **Sombras:** elipses escuras sob todos os personagens; quem voa (caça, disco, míssil) tem sombra menor e mais afastada, e a sombra de Ômega encolhe quando ele sobe.

## Tela de título

Cena pintada em pixel art na mesma resolução do jogo (400 × 225, `src/ui/TitleScreen.ts` + `src/ui/scenery.ts`): céu com estrelas piscando e lua, serra ao fundo, a base com o domo do reator rachado e brilhando em azul, chaminé com farol vermelho, holofotes vermelho e branco varrendo o céu, soldados marchando na cerca com visores acesos, um caça cruzando a cada 9 s e Ômega flutuando sobre o domo com dois anéis de órbita e poeira subindo pela luz dele. O lado esquerdo escurece para o menu ficar legível. O logo pulsa um brilho azul; o botão em foco ganha um losango dourado.

## Cutscene da história

`src/ui/Cutscene.ts`, desenhada em canvas 400 × 225 com faixas pretas de cinema, legenda em máquina de escrever (42 caracteres/s) e fade entre cenas:

| # | Duração | Cena | Legenda |
|---|---|---|---|
| 1 | 5,5 s | Exterior da base à noite, câmera deslizando, holofotes e placa "ZONA DE TESTE 7" | Zona de Teste 7. 03:14 da manhã. |
| 2 | 6 s | Laboratório: o pesquisador anda até a câmara do reator e a porta desce | Um teste de rotina. Você entrou na câmara do reator para um último ajuste. |
| 3 | 6 s | Alarme vermelho, tela tremendo, núcleo crescendo, "FALHA" no monitor, faíscas, o pesquisador batendo na porta | Então o reator falhou. E a porta trancou com você lá dentro. |
| 4 | 5 s | Clarão branco; o corpo se desfaz em partículas | Por um instante, você deixou de existir. |
| 5 | 7 s | Vazio estrelado: as partículas convergem, anéis de órbita aceleram e Ômega surge com um anel de choque | E então você voltou. Não como humano, mas como ÔMEGA. |
| 6 | 6,5 s | Campo de batalha: fileiras de soldados, tanques, agentes e maçons avançam, caças cruzam o céu, o disco desce com o feixe; Ômega espera à direita | Agora o exército, a força aérea, o serviço secreto, as sociedades secretas e os alienígenas querem te parar. |
| 7 | 5,5 s | Os quatro heróis chegam um a um sob holofotes da cor de cada um | E os maiores heróis do mundo também. |
| 8 | 5 s | Ômega sobre a base arruinada, logo do jogo | Sobreviva o máximo que puder. |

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
| Rajada | Quadrada curtíssima 1500 → 720 Hz, bem baixa |
| Acerto em inimigo | Triângulo de 35 ms 1100 → 420 Hz |
| Morte de inimigo pequeno | Ruído passa-faixa + baque triangular 320 → 55 Hz |
| Explosão (inimigo grande, Titã) | Ruído passa-baixa + sub senoidal 95 → 30 Hz |
| Explosão grande (chefe) | Ruído com filtro varrendo 2200 → 180 Hz + serra + sub, com reverb |
| Raio Cósmico | Zumbido contínuo (serras 82 e 124 Hz + quadrada 164 Hz) num filtro ressonante com LFO de 7 Hz |
| Apagar | Serra caindo 1800 → 50 Hz + ruído agudo + sub + "vidro" de 2,6 kHz no reverb |
| Inimigo apagado | Brilho senoidal curto 2,4 → 3,6 kHz |
| Teleporte | Triângulo 260 → 1500 Hz + faísca aguda + sopro de ruído |
| Dano em Ômega | Quadrada 240 → 55 Hz + ruído passa-faixa |
| Escudo de Fase | Sino senoidal (1,6 e 2,4 kHz) |
| Ascensão | Arpejo de 3 notas |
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
| Interface | Clique curto ao passar sobre cartas e botões |
| Alarme (cutscene) | Quatro buzinas quadradas alternando 660/520 Hz |
| Estrondo (cutscene) | Ruído grave longo + sub de 48 Hz |
| Reconstrução (cutscene) | Subida senoidal 110 → 880 Hz com ataque lento + arpejo agudo |
| Entrada de herói (cutscene) | Serras desafinadas + sub + ruído |

### Trilha procedural

Sequenciador a 132 BPM em lá menor (Am · F · G · Em), agendado com antecedência para não atrasar quando o jogo engasga. As camadas seguem a partida:

| Situação | Camadas |
|---|---|
| Título, cutscene e pausa | Só o pad (acordes de serras desafinadas), mais baixo |
| Ameaça 0 (até 20 s) | Pad + chimbal no contratempo |
| Ameaça 1 (20–60 s) | + bumbo e baixo |
| Ameaça 2 (60–135 s) | + chimbal em semicolcheias e arpejo com eco |
| Ameaça 3 (135 s+) | + caixa |
| Chefe | Caixa, viradas de bumbo, baixo quadrado, arpejo serrilhado uma oitava acima, pad mais aberto |
| Vida abaixo de 15% | Batimento cardíaco e mixagem abafada (passa-baixa 1,4 kHz) |
| Tempo parado | Mixagem bem abafada (500 Hz) |
| Fim de jogo | A música some em ~1 s |

A tecla M desliga efeitos e música juntos; no menu, **Efeitos** e **Música** ligam e desligam cada um (salvo no navegador). O áudio acorda no primeiro clique, toque ou tecla na tela de título.
