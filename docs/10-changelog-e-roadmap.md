# Changelog e roadmap

## Changelog

### Não lançado
- **Tela de título de verdade:** cena animada em pixel art com menu (Jogar, História, Controles, Efeitos, Música), navegação por setas e opções salvas. Pausa e fim de jogo ganham botão Menu.
- **Cutscene da origem** (~59 s, 10 cenas, legendas, sons e trilha próprios). Toca antes da primeira partida; dá para avançar cena a cena ou pular.
- **Sprites e animações refeitos do zero:** Ômega, inimigos e heróis agora são figuras posadas, com volume, luz e muito mais quadros (voo em quatro direções, raio mirado, apagar, teleporte, dano e morte; inimigos andam e atiram; heróis têm ataque e especial).
- **Impacto:** bloom, congelamento curto, câmera lenta, zoom, explosões animadas, projéteis com forma própria por facção e círculo rúnico atrás dos chefes.
- **Entrada de herói** com retrato em tela, contador de **sequência**, **raspões** e placas do HUD que ficam transparentes quando atrapalham.
- **Trilha nova** com melodia, viradas e um tema para cada herói; efeitos com mais camadas.
- **Ômega redesenhado** como um ser azul luminoso e sereno, com marca Ω dourada na testa e dois elétrons orbitando: 12 quadros de respiração, 4 de conjurar o Raio Cósmico e vira para o lado da mira. Brilho, aura, raio, rajadas e anéis dos poderes passam para azul-gelo.
- **Arte:** inimigos redesenhados com pixels emissivos (visores, olhos, faróis, motores) que brilham no escuro, 2 quadros de animação (passos, esteiras, chamas, luzes) e humanoides virando para Ômega. Sombras sob todos os personagens, marcas de queimado com brasas onde inimigos morrem, poeira no ar e luz de lanterna centrada em Ômega (estilo 20 Minutes Till Dawn). Chão novo de placas de concreto com entulho, sacos de areia, tambores, poças e círculo de alvo.
- **HUD:** placas com borda de pixel e cantoneiras douradas, retrato de Ômega, vida e chefe com barra segmentada e rastro de dano, retrato do herói na barra do chefe, marcadores de nível de ameaça, segundos de recarga e clarão quando um poder volta, vinheta vermelha com vida baixa, aviso de chefe com faixas de alerta, cartas de evolução animadas com destaque para poder novo e último nível.
- **Som:** mixagem com compressor e reverb, panorama estéreo pela posição na arena e variação de afinação. Sons novos para acerto, morte de inimigo pequeno, Escudo de Fase, evolução oferecida e escolhida, sirene de chefe, herói derrotado, aviso de laser, Parar o Tempo (e a volta), Chuva de Estrelas, fim de jogo, início e interface. **Trilha procedural** que cresce com a ameaça, muda na luta contra chefes, ganha batimento cardíaco com vida baixa e fica abafada com o tempo parado.
- Sprites de Ômega e de todas as facções redesenhados com contornos, volumes e materiais mais legíveis; os quatro chefes ganham silhuetas próprias, mantendo tamanhos e colisões.
- HUD refeito no estilo de Vampire Survivors e 20 Minutes Till Dawn: barra de XP no topo, vida com coração, inventário de poderes e passivas com ícones e nível, cronômetro central, barra de poderes com recarga circular e barrinha de vida sob Ômega.
- Tela de evolução em lista vertical com ícones e o inventário atual.
- Botões de toque com os ícones dos poderes e recarga circular, em grade 2 × 2 para não cobrir o placar.
- Celular: jogo em tela cheia na horizontal, sem margens (trava a orientação no Android). Em pé, aparece "Gire o celular" e a partida pausa.
- HUD e botões maiores no celular; cartas de evolução lado a lado.
- Correção: o canvas ficava do tamanho errado depois de girar o aparelho.

### v2.0: Migração para Phaser
- Jogo reescrito em **Phaser 4 + Vite + TypeScript**, com o mesmo conteúdo e os mesmos números da v1.1.
- Simulação separada da renderização (`src/sim/`, sem Phaser), com **timestep fixo de 60 Hz** e **RNG com semente**: a mesma semente e as mesmas entradas geram a mesma partida.
- Efeitos de tela (Parar o Tempo e Apagar) agora usam filtros de câmera do WebGL.
- Arrays de projéteis e partículas compactados no lugar, sem alocar um array novo por quadro.
- Testes automatizados da simulação (`npm test`), relatório de balanceamento sem navegador (`npm run sim`) e playtest visual automatizado (`npm run playtest`).
- A versão original em arquivo único fica em `legacy/` como referência.

### v1.1: Evoluções
- Tela de evolução com 3 cartas sorteadas, aberta ao derrotar um herói e a cada 5 níveis de Ascensão.
- Fila de evoluções quando dois gatilhos acontecem juntos.
- Novos poderes: **Parar o Tempo**, **Clones Quânticos**, **Chuva de Estrelas** e **Escudo de Fase**.
- Melhorias para todos os poderes iniciais: Rajada Múltipla, Raio Ampliado, Horizonte de Eventos, Passo Quântico e Aura Nuclear. Mais Corpo Eterno e Regeneração Cósmica.
- Indicador e botão de Parar o Tempo no HUD (desktop e celular).
- Teclas 1, 2 e 3 para escolher cartas.

### v1.0: Lançamento
- Protagonista Ômega com rajadas, Raio Cósmico, Apagar da existência, Teleporte e aura de contato.
- 7 tipos de inimigo em 8 fases de ameaça.
- 4 super-heróis originais como chefes, em ciclo e com escala.
- Ascensão (XP e níveis) com bônus de dano.
- Controles para desktop e celular (joystick virtual e mira automática).
- Áudio sintetizado, recorde salvo no navegador, pausa automática.

## Roadmap (ideias)

### Conteúdo
- [ ] Novos heróis: um velocista que deixa rastros de fogo e uma telepata que controla inimigos.
- [ ] Inimigos de elite com aura colorida, mais vida e um padrão extra.
- [ ] Novas arenas que mudam a cada ciclo de chefes: cidade em ruínas, órbita, dimensão alternativa.
- [ ] Evoluções lendárias que exigem duas outras no máximo (ex.: Tempo + Raio = "Raio Eterno").

### Mecânicas
- [ ] Combo: abates seguidos aumentam um multiplicador de pontos.
- [ ] Poder supremo: barra que enche com abates e libera uma supernova que limpa a tela.
- [ ] Modos de dificuldade, ou modo "Desafio" com evoluções fixas.

### Técnico
- [x] Separar o código em módulos (feito na v2.0: `src/sim`, `src/render`, `src/input`, `src/audio`, `src/ui`).
- [x] Timestep fixo e RNG com semente (v2.0). Próximo passo: gravar entradas para replays.
- [x] Pool de objetos na renderização e compactação no lugar na simulação (v2.0).
- [ ] Ranking online (ex.: Supabase) com nome do jogador e build usada.
- [ ] PWA para instalar e jogar offline.
- [ ] Suporte a controle de videogame (Gamepad API).
