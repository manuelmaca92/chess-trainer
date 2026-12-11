# Entrenador de ajedrez

PWA para celular que entrena con Stockfish. Este repositorio contiene las cinco fases acordadas:

- **Fase 0 · Laboratorio del motor** (`apps/engine-lab`): página web que mide cuánto rinde Stockfish WASM en un teléfono real.
- **Fase 1 · Generador de puzzles** (`apps/puzzle-generator`): CLI que analiza partidas en PGN con Stockfish y extrae puzzles con solución única.
- **Fase 2 · Entrenador de puzzles** (`apps/trainer`): PWA instalable que funciona sin conexión, mide tu nivel con Glicko-2 y te da puzzles a tu medida, sacados de la base de puzzles de Lichess. Si te equivocas, el tablero vuelve a la posición y sigues buscando, y con las flechas repasas las jugadas.
- **Fase 3 · Entrenador de aperturas** (`apps/trainer`, pestaña *Aperturas*): eliges entre las 3.865 aperturas del catálogo de Lichess, con blancas o con negras, las aprendes jugada a jugada y la app te las repasa con repetición espaciada.
- **Fase 4 · Tus partidas** (`apps/trainer`, pestaña *Mi juego*): trae tus partidas de Chess.com, las analiza con Stockfish en el propio celular, muestra en qué fallas y crea puzzles con tus errores.

## Requisitos

- Node.js 20.9 o más reciente. Se recomienda Node 22 o 24 LTS (ver [Notas](#notas)).
- `npm install` en la raíz instala todos los paquetes del monorepo.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run trainer` | Abre el entrenador (puzzles, aperturas y tus partidas) en `http://localhost:5174` (y en la red local) |
| `npm run trainer:build` | Compila el entrenador a `apps/trainer/dist`, con el service worker para usarlo sin conexión |
| `npm run trainer:preview` | Sirve la versión compilada en `http://localhost:4174` |
| `npm run generate -- partidas.pgn` | Genera puzzles en `output/puzzles.json` |
| `npm run lichess -- lichess_db_puzzle.csv.zst` | Elige una muestra de la base de puzzles de Lichess en `output/lichess-puzzles.json` |
| `npm run openings -- carpeta-con-los-tsv` | Convierte el catálogo de aperturas de Lichess en `output/openings.json` |
| `npm run analyze-openings` | Analiza con Stockfish cada posición del catálogo de aperturas y de los repertorios listos en `output/openings-analysis.json` |
| `npm run bench -- --flavor lite-single` | Mide el motor en el PC con la variante del celular |
| `npm run lab` | Abre el laboratorio del motor en `http://localhost:5173` (y en la red local) |
| `npm run lab:build` | Compila el laboratorio a `apps/engine-lab/dist` (hosting estático) |
| `npm run check` | Tipos, lint y pruebas unitarias |
| `npm run test:e2e` | Pruebas de punta a punta con Stockfish real (~30 s) |

`npm run generate -- --help`, `npm run lichess -- --help`, `npm run openings -- --help`, `npm run analyze-openings -- --help` y `npm run bench -- --help` muestran todas las opciones. Ctrl+C detiene la generación de forma ordenada y conserva los puzzles ya escritos.

### Formato de los puzzles

Es compatible con el de Lichess: `fen` es la posición **antes** del error del rival, `moves[0]` es ese error y el resto es la solución, alternando tu jugada y la respuesta del rival.

```json
{
  "id": "1waxyma039xlbo",
  "fen": "r1bb3r/pp2kppp/3Npn2/2B5/4p3/P4P2/1PPR2PP/2K2B1R b - - 4 15",
  "moves": ["c8d7", "d6f5", "e7e8", "f5g7"],
  "rating": 880,
  "themes": ["mate", "mateIn2", "short", "middlegame"],
  "source": { "gameId": "https://www.chess.com/game/live/…", "ply": 29 }
}
```

## Entrenador de puzzles

1. La primera vez eliges tu nivel aproximado (800, 1200, 1500 o 1900). Es solo el punto de partida.
2. Cada puzzle empieza con el error del rival animado; luego juegas tú. Un toque en la pieza y otro en la casilla, o arrastrando.
3. Cualquier jugada que dé mate resuelve el puzzle. Si juegas otra, la app lo dice en rojo, deshace la jugada y te deja en la misma posición para que pruebes otra, sin pulsar nada. Lo ya acertado sigue en el tablero.
4. Para el rating solo cuenta el primer intento: el primer error (o pedir la solución sin haber fallado) da el puzzle por fallado, aunque después lo resuelvas. Los errores siguientes no restan más, y el puzzle fallado vuelve a salir más adelante para repasarlo. En cualquier momento puedes ver la solución o pasar al siguiente.
5. **La barra bajo el tablero** recorre las jugadas del puzzle: al principio, atrás, adelante y a la última. En un PC también sirven las flechas ← → del teclado, Inicio y Fin. Solo se puede jugar en la última posición; al terminar, la barra repasa el puzzle entero.
6. Tu rating se actualiza con **Glicko-2**: cada puzzle es un rival con el rating del puzzle. Mientras la desviación sea alta, el rating se muestra con `?` (provisional) y se mueve más rápido.
7. El siguiente puzzle se busca cerca de tu rating (±100, luego ±200 y ±400). Primero salen los que no has visto; cuando se acaban, se repasan los que fallaste. Repetir un puzzle ya no cambia el rating.
8. Dentro de ese rango pesan más los temas en los que más fallas (ataque doble, clavada, finales de torres…) y los puzzles de tus propias partidas.

**Sonidos.** Cada jugada suena como una pieza de madera sobre el tablero, y las del rival un poco más graves. La captura suma un chasquido seco, el enroque son dos golpes, y el jaque y la coronación añaden un aviso corto. Suenan en los puzzles y en la práctica de aperturas, también al ver una solución o al avanzar con las flechas. El altavoz de la barra superior los silencia y la app lo recuerda. Son grabaciones reales (67 KB en total) que se guardan con la app, así que funcionan sin conexión. En iPhone el interruptor de silencio del teléfono también los apaga, y el primer sonido llega después del primer toque en la pantalla, porque el navegador no deja reproducir audio antes.

Todo se guarda en el propio teléfono (IndexedDB): no hay cuentas ni servidor.

### De dónde salen los puzzles

La app trae **8.499 puzzles** de la [base de puzzles de Lichess](https://database.lichess.org/#puzzles), que es de dominio público (CC0). Se eligieron de los 6,2 millones que tiene la base:

- Solo puzzles **jugados al menos 500 veces**, con **valoración de 80 o más** (de −100 a 100) y un rating **fiable** (desviación de 80 o menos).
- **200 por cada tramo de 50 puntos**, de 400 a 3000, para que haya de todos los niveles. Dentro de cada tramo la elección es al azar, pero repetible: el mismo archivo da siempre la misma muestra.

El rating de esos puzzles está calibrado con millones de intentos reales, así que tu rating de puzzles es comparable con el de Lichess (no con el de Chess.com, que usa otra escala). Los temas de Lichess (ataque doble, clavada, desviación, mate del pasillo, tipos de final…) se muestran en español al terminar cada puzzle.

Para cambiar la muestra, descarga `lichess_db_puzzle.csv.zst` (unos 311 MB) y ejecuta, desde la raíz del repositorio:

```sh
npm run lichess -- lichess_db_puzzle.csv.zst --out apps/trainer/public/puzzles.json
```

Lee el archivo comprimido directamente, sin descomprimirlo en disco, y tarda menos de un minuto. `--per-bucket`, `--min-plays` y `--min-popularity` cambian el tamaño de la muestra y los filtros. También sirve la salida de `npm run generate`, aunque el rating de esos puzzles sale de una heurística sin calibrar.

## Entrenador de aperturas

Un repertorio es un árbol de líneas: en cada posición donde te toca, **tu jugada es una tarjeta** que hay que recordar. Las del rival las juega la app. Si dos líneas llegan a la misma posición por distinto orden de jugadas, comparten tarjeta.

1. **Elige una apertura** en *Todas las aperturas* (ver abajo), uno de los repertorios listos (Sistema Londres con blancas; Caro-Kann y Eslava con negras) o importa el tuyo en PGN.
2. **Aprender**: cada jugada nueva aparece con una flecha verde y la juegas tú. Si juegas otra, la app te lo dice y te la vuelve a pedir; aprendiendo no hay castigo.
3. **Repetir de memoria**: al terminar una línea en la que viste alguna flecha (una jugada nueva o la corrección de un fallo), la app la vuelve a empezar y te pide todas tus jugadas sin flechas. Si fallas, ves la correcta, la juegas y, al final, la línea empieza otra vez, hasta que salga sin fallos. Seguir una flecha no prueba que la sepas; jugarla de memoria, sí.
4. **Repasar**: cuando le toca a una jugada, la app te lleva a esa posición y te pregunta, ya sin flecha. Si fallas, ves la correcta con flecha, tienes que jugarla y esa jugada vuelve a empezar. Las jugadas que ya sabes y aún no tocan las juega la app para no hacerte perder tiempo.
5. **Siguiente línea**: primero la línea con el repaso más atrasado; si no hay repasos pendientes, la siguiente con jugadas nuevas.

### Cómo saber si te sabes una línea

**Líneas**, en cada repertorio, muestra todas sus líneas con su nivel, cuántas jugadas tuyas tienen, cuántas toca repasar y tu jugada más fallada (por ejemplo, *Más fallada: 7… Bb4 (3 veces)*).

| Nivel | Qué significa |
| --- | --- |
| Nueva | Aún no la has jugado. |
| Vista | La jugaste con la flecha, pero aún no de memoria. |
| Aprendida | La jugaste entera de memoria, sin flechas. |
| Consolidada | Aguantó sin fallos los repasos hasta el de 3 días. |
| Dominada | Aguantó sin fallos los repasos hasta el de 2 semanas. |

Una línea tiene el nivel de su jugada más floja: si dudas en una, no la sabes entera. Si fallas una jugada, vuelve al primer peldaño de los repasos y la línea baja con ella. En la tarjeta del repertorio, *jugadas aprendidas* cuenta solo las que ya jugaste de memoria.

**Examinarme** te pide todas tus jugadas de una línea, sin flechas, aunque no toque repasarlas. Al terminar dice cuántas acertaste a la primera y cuáles fallaste. Acertar una que no tocaba no adelanta su repaso; fallarla la manda a repasar pronto, como en un repaso normal, y después toca repetir la línea de memoria. En una línea nueva el botón es **Aprender esta línea**, para elegir tú cuál aprender.

### Stockfish en las aperturas

El catálogo dice qué jugadas forman cada apertura, pero no qué responder cuando una línea termina con la jugada del rival, ni cómo aprovechar sus errores. Por eso cada posición del catálogo y de los repertorios listos se analizó antes con Stockfish en un PC, y la app usa ese análisis para completar tus repertorios:

- **Tu respuesta al final.** Si una línea termina con una jugada del rival, la app añade tu mejor respuesta.
- **Castigar los errores.** Si esa última jugada del rival es un error (?) o un error grave (??), la línea sigue con tres jugadas tuyas de la mejor continuación, por ejemplo *3… Nd4? 4. Nxd4 exd4 5. O-O Nf6 6. e5* en la Italiana. Así no solo sabes que es un error: aprendes a sacarle partido.
- **Errores del rival que tu repertorio no cubre.** Si en una posición de tu repertorio el rival puede jugar un error que recoge otra apertura del catálogo, la app añade una línea para castigarlo. Lo que el rival juega antes de tu primera jugada no cuenta: eso es otra apertura.
- **Marcas y evaluación.** Las jugadas llevan su marca (?! imprecisión, ? error, ?? error grave), con los umbrales de Lichess: bajan la probabilidad de ganar de quien juega 5, 10 o 15 puntos o más. Al aprender, la app avisa cuando el rival juega algo dudoso (*3… h6?! es una jugada dudosa: aprovéchala con d4*). Si Stockfish marca una jugada tuya, también lo dice, pero respeta la jugada de la apertura. Cada línea, en *Líneas* y al terminarla, dice cómo queda según Stockfish, por ejemplo *+0,7 (ventaja ligera tuya)*.
- **Barra de evaluación.** Mientras aprendes con flechas, una barra junto al tablero muestra quién va mejor, como en el análisis de Chess.com, y se actualiza con cada jugada, tuya o del rival. Cuando la app te pregunta de memoria (repetir la línea, repasos y examen), la barra y las marcas se ocultan para no darte pistas, y vuelven al terminar la línea.

**Cuánto piensa Stockfish.** El motor evalúa mirando jugadas por delante: cuanto más piensa, más lejos ve (más *profundidad*) y más fiable es la cifra. En las posiciones analizadas en el PC pensó 2 millones de posiciones por jugada, así que la barra salta enseguida a su valor final, sin gastar batería. Si la línea pasa por una posición que no está en ese análisis (por ejemplo, en un PGN importado), la evalúa en ese momento el Stockfish del celular: la cifra se ve más tenue y se va ajustando mientras piensa, como en Chess.com, hasta un segundo por jugada, y queda guardada mientras la app sigue abierta. El motor del celular solo piensa cuando la barra se ve.

Se aplica a todos los repertorios, también a los importados en PGN y a los que ya tenías, sin perder el progreso. Las marcas y las líneas para castigar errores solo salen de las posiciones analizadas en el PC.

El análisis está en `apps/trainer/public/openings-analysis.json` (8.064 posiciones, unos 950 KB y 180 KB comprimido) y se guarda con la app, así que funciona sin conexión.

### Todas las aperturas

- **Con blancas / Con negras** separa las aperturas según quién las elige: el Gambito de Dama, la Italiana o el Sistema Londres son de blancas; la Siciliana, la Francesa o la India de Rey, de negras. Salen de la más estudiada (la que tiene más líneas) a la menos.
- **Buscar** encuentra cualquiera de las 3.865, en español o en inglés, sin importar tildes: `siciliana najdorf`, `caro kann avance`, `Ruy Lopez`, o por código ECO (`B90`).
- Cada apertura tiene su **ficha**: la posición en un tablero, sus jugadas, cuántas líneas reúne y sus variantes, que se abren igual. **Atrás** vuelve paso a paso.
- **Aprender con blancas** o **con negras** arma un repertorio con la línea principal y todas sus subvariantes, y abre la práctica. Se puede aprender cualquier apertura con los dos colores: con el color que no la elige aprendes a responderle.
- En cada posición donde te toca, un repertorio guarda una sola jugada tuya. Si el catálogo trae varias (por ejemplo, la Najdorf y la Dragón dentro de la Siciliana), se queda con la de la variante más general y, entre iguales, con la más corta. Para aprender otra, abre su ficha y apréndela por separado.

### De dónde salen las aperturas

Del [catálogo de aperturas de Lichess](https://github.com/lichess-org/chess-openings), de dominio público (CC0): 3.865 aperturas con su código ECO, su nombre y sus jugadas, agrupadas en 141 familias (65 de blancas y 76 de negras). Está en `apps/trainer/public/openings.json` (500 KB, unos 55 KB comprimido) y se guarda con la app, así que funciona sin conexión. Las familias más conocidas se muestran en español; las variantes conservan su nombre en inglés, que es el que usan los libros y Lichess.

**Quién elige la apertura** sale de su nombre: *Defensa* y *Contragambito* son de negras; *Apertura*, *Partida*, *Ataque* y *Sistema*, de blancas; los *Gambitos* (y sus versiones *Aceptado* y *Rehusado*) son del bando que hace la última jugada de la línea principal. Si el nombre no lo dice, también decide la última jugada.

Para actualizarlo, descarga `a.tsv` … `e.tsv` del repositorio y ejecuta:

```bash
npm run openings -- carpeta-con-los-tsv --out apps/trainer/public/openings.json
```

Después hay que volver a analizarlo con Stockfish:

```bash
npm run analyze-openings -- --out apps/trainer/public/openings-analysis.json
```

Analiza cada posición del catálogo y de los repertorios listos (`--library`) con 2 millones de nodos (`--nodes`) y guarda las 8 primeras jugadas de la mejor continuación (`--line`). Con Stockfish multihilo en un PC de 8 hilos (unos 3 millones de nodos por segundo) tarda menos de dos horas. Ctrl+C lo detiene: lo ya analizado queda en `output/openings-analysis.progress.jsonl` y, al volver a ejecutarlo, sigue donde quedó.

### Repetición espaciada

Cada jugada sube por una escalera de intervalos: **4 horas → 1 día → 3 días → 7 → 14 → 30 → 90 → 180 días**. Acertar la sube un peldaño y fallar la devuelve al primero. Para no acumular más repasos de los que puedes hacer, hay un límite de **15 jugadas nuevas cada 24 horas**; al llegar, la app lo dice y ofrece **Aprender más** si quieres seguir.

### Importar un PGN

Sirve un PGN con variantes entre paréntesis o varias partidas que empiecen en la misma posición, por ejemplo los capítulos de un **estudio de Lichess**: en el estudio, en la pestaña para compartir y exportar, descarga el PGN del estudio y elígelo en **Importar un PGN**, o pega el texto. Después indica si lo juegas con blancas o con negras.

- Los capítulos de otra variante o que empiezan en otra posición se omiten, y la app dice cuántos.
- Si en una misma posición el PGN tiene dos jugadas tuyas distintas, se queda con la primera que aparece y lo avisa.
- Si una jugada no es legal, nada se guarda y el mensaje dice cuál es (y en qué capítulo).
- Volver a importar el mismo PGN no duplica nada: el repertorio conserva su progreso.

Los repertorios de ejemplo están en `apps/trainer/public/repertoires/` y se revisaron jugada a jugada con Stockfish. Una prueba comprueba que se lean sin errores ni conflictos, así que se pueden editar con tranquilidad.

## Mi juego: tus partidas de Chess.com

1. **Trae tus partidas**: escribe tu usuario de Chess.com. La app lee tus últimas 50 partidas con la API pública de Chess.com, que no pide contraseña. Las siguientes veces trae solo las nuevas. Si cambias de usuario, se borra lo del anterior.
2. **Analiza**: Stockfish evalúa cada posición en el propio teléfono, con 100 mil nodos por posición y **como mucho 1 segundo**. Un iPhone reciente (unos 1,5 millones de nodos por segundo) o un PC llegan a los nodos en una fracción de segundo: una partida tarda de 10 a 20 segundos. Un celular lento se queda en el segundo: menos profundidad, pero suficiente para los errores claros y sin esperas de varios minutos por partida. Puedes pausar cuando quieras: cada partida se guarda al terminarla y luego se sigue donde quedó. Mientras analiza, la app mantiene la pantalla encendida (Wake Lock); déjala abierta, porque en segundo plano el navegador frena el motor.
3. **Tu perfil** se actualiza con cada partida analizada:
   - **Lo que más te cuesta**: los puntos débiles detectados, del más urgente al menos, cada uno con un consejo.
   - **Resultados** por ritmo (con tu rating actual) y por color.
   - **Aperturas que más juegas**, agrupadas por familia (los nombres son los de Chess.com).
   - **Errores por fase**, **Reloj** y **Tus errores más caros**, con enlace a cada partida.
   - **Dónde te sales de tu repertorio**: las posiciones de tus repertorios de la pestaña *Aperturas* en las que jugaste otra cosa.
4. **Puzzles con tus partidas**: de cada partida salen hasta 2 puzzles, de tus errores o de los del rival, verificados igual que los del generador del PC: 1,5 millones de nodos por búsqueda, con un tope de 4 segundos para los celulares lentos. Se suman a la pestaña *Puzzles*.
5. **Puzzles según tus debilidades**: dentro de la ventana de tu rating, unos puzzles salen más a menudo que otros. Pesan más los de tus partidas, los de la fase en la que más fallas en ellas y los de los temas en los que fallas más puzzles que tu media.

### Cómo se mide

- **Imprecisión, error y error grave**: tu probabilidad de ganar (la fórmula de Lichess) cae al menos 5, 10 o 15 puntos con tu jugada.
- **Fases**: la apertura son las 10 primeras jugadas de cada bando. El final empieza cuando entre los dos quedan 26 puntos o menos en piezas que no son peones (por ejemplo, dos torres y un alfil cada uno).
- **Apuro de tiempo**: te queda menos del 10 % del tiempo inicial, contando al menos 10 y como mucho 60 segundos.
- **Puntos débiles**, con sus umbrales:
  - una fase con al menos 30 jugadas tuyas y 1,3 veces tu media de errores;
  - con apuro de tiempo, 1,5 veces los errores que cometes con tiempo (al menos 15 jugadas con apuro);
  - al menos 2 derrotas por tiempo, que sean el 20 % o más de tus derrotas;
  - errores graves con la partida ganada: 3 o más cada 10 partidas analizadas;
  - una familia de aperturas con al menos 3 partidas en la que sacas el 35 % de los puntos o menos;
  - salirte de tu repertorio.
- **Salirte del repertorio** solo cuenta si en esa partida ya habías jugado alguna jugada del repertorio: abrir 1.e4 cuando tu repertorio empieza con 1.d4 es elegir otra apertura, no olvidarla.

## Instalarlo en el celular

El service worker y la instalación solo funcionan en un **contexto seguro** (HTTPS o `localhost`). Por la red local (`http://192.168.x.x:5174`) puedes jugar, pero el navegador no ofrece instalarla ni guardarla para usar sin conexión. Para eso:

La app está publicada en **https://manuelmaca92.github.io/chess-trainer/**. Cada cambio que llega a `main` pasa por GitHub Actions (`.github/workflows/pages.yml`): tipos, lint y pruebas, compilación y publicación. Si una prueba falla, no se publica nada.

1. Abre la dirección en el celular.
2. Usa **Compartir → Agregar a inicio** (Safari o Chrome en iPhone) o **Agregar a la pantalla de inicio** (Chrome en Android).

Para publicarla en otro hosting estático, `npm run trainer:build` y sube `apps/trainer/dist`. Todas las rutas son relativas, así que también funciona dentro de una subcarpeta.

Cada compilación cambia el nombre de la caché, así que al publicar una versión nueva el teléfono la descarga entera y borra la anterior. Los repertorios de ejemplo, el catálogo de aperturas, su análisis con Stockfish y el motor (1,8 MB) van en esa caché: se pueden añadir repertorios y analizar partidas ya importadas sin conexión. Traer partidas nuevas sí necesita conexión.

## Probar el laboratorio en tu celular

1. Conecta el PC y el celular a la misma red Wi-Fi.
2. Ejecuta `npm run lab`. Vite muestra una línea `Network: http://192.168.x.x:5173/`.
3. La primera vez, Windows pregunta si permite que Node.js use la red: acepta solo para **redes privadas**. Si el celular no carga la página, revisa en *Configuración → Red e Internet* que tu Wi-Fi de casa esté marcada como red privada: si está como pública, la regla de Node.js no la cubre. Una VPN activa en el PC también puede bloquear la red local.
4. Abre esa dirección en el navegador del celular y pulsa **Iniciar prueba**. Mantén la pantalla encendida.
5. Pulsa **Copiar resultados** y envíate el JSON.
6. **Si el resultado sale muy bajo** (decenas de miles de nodos por segundo), repite la prueba con la pantalla encendida, la página en primer plano y sin otras pestañas analizando. En un iPhone con iOS 27 la primera prueba dio 28 mil nodos por segundo y la segunda, en las mismas condiciones aparentes, 1,5 millones; no se sabe qué causó la diferencia.

El entrenador se prueba igual: `npm run trainer` y la dirección `http://192.168.x.x:5174/`.

Por la red local la página se sirve por HTTP, que el navegador no considera un contexto seguro. El motor funciona igual, pero la pantalla puede apagarse sola (no hay Wake Lock) y el portapapeles no está disponible: en ese caso la página muestra el texto seleccionado para que lo copies. Si publicas `apps/engine-lab/dist` en un hosting con HTTPS, ambas funciones vuelven a estar disponibles.

El laboratorio usa la variante *lite single-threaded* de Stockfish 19 (1,8 MB): funciona en cualquier navegador moderno sin cabeceras especiales. Las variantes multihilo necesitan `SharedArrayBuffer`, que exige HTTPS y las cabeceras COOP/COEP.

## Arquitectura

Arquitectura limpia: las dependencias apuntan siempre hacia el núcleo.

```text
apps/                 Raíces de composición: arman las piezas y hablan con el usuario
  puzzle-generator/   CLI en Node
  engine-lab/         Página web (Vite)
  trainer/            PWA de puzzles, aperturas y tus partidas (Vite + chessground)
    src/training/     Puzzles: presenter y puertos de la vista, sin DOM
    src/openings/     Aperturas: presenters de tus repertorios, sus líneas, el explorador y la práctica, sin DOM
    src/games/        Mi juego: presenter y puertos (vista, pantalla encendida), sin DOM
    src/board/        Puerto del tablero, su estado y el historial que recorre la barra de jugadas
    src/sound/        Sonido de las jugadas: qué suena y el decorador del tablero
    src/ui/           Vistas pasivas: DOM, tablero, pestañas, perfil, selector de coronación
packages/adapters/    Implementan los puertos del núcleo con tecnología concreta
  uci/                Protocolo UCI (sirve para cualquier transporte)
  chessjs/            Reglas del ajedrez con chess.js
  pgn/                Lectura de PGN: partidas (Chess.com) y repertorios con variantes (Lichess)
  catalog/            Puzzles, biblioteca de repertorios y catálogo de aperturas: lectura y validación
  lichess/            Puzzles (CSV) y aperturas (TSV) de Lichess: traduce cada fila al dominio
  chesscom/           API pública de Chess.com: traduce sus partidas al dominio
  node/               Procesos, archivos (también .zst, sin herramientas externas): solo para Node
  browser/            Web Worker, motor bajo demanda e IndexedDB: solo para el navegador
packages/core/        Sin dependencias de plataforma ni de librerías
  domain/             Ajedrez, evaluación del motor, reglas de un buen puzzle,
                      Glicko-2, la partida de un puzzle (PuzzleRun) y, en openings/,
                      el catálogo de aperturas (OpeningCatalog), su análisis
                      con Stockfish (OpeningAnalysis), cómo completa tus
                      líneas (LineEnrichment) y las evalúa (LineInsight), el
                      repertorio compilado (RepertoireBook), la repetición
                      espaciada, la práctica de una línea (LineDrill) y el
                      nivel de cada línea (LineMastery); en engine/, la
                      calificación de una jugada (MoveJudgement); en games/,
                      tus partidas, la calificación de tus jugadas, las
                      estadísticas y las reglas que encuentran tus puntos débiles
  application/        Casos de uso (GeneratePuzzles, StartTraining, PickNextPuzzle,
                      ImportRepertoire, CatalogOpenings, ChooseNextLine,
                      StartLineExam, ListLines, AnalyzeOpeningCatalog,
                      LiveEvaluation,
                      ImportGames, AnalyzeGames,
                      BuildWeaknessProfile…), la muestra de puzzles de otras
                      fuentes (PuzzleSampler) y sus puertos
```

Estas reglas no dependen de la disciplina: las comprueban las herramientas.

- El `tsconfig` de `core` no incluye tipos de Node ni del DOM.
- ESLint prohíbe que el núcleo importe Node, chess.js, Stockfish o los adaptadores, y que el dominio importe la capa de aplicación.
- ESLint también limita la complejidad, la longitud de las funciones y el número de parámetros, y prohíbe `console` fuera de los puntos de entrada.

### Patrones principales

| Patrón | Dónde |
| --- | --- |
| Puertos y adaptadores | `ChessEngine`, `ChessPosition`, `GameSource`, `PuzzleSink`, `PuzzleCatalog`, `TrainingRepository`, `RepertoireRepository`, `ReviewRepository`, `RepertoireParser`, `RepertoireLibrary`, `OpeningCatalogSource`, `OpeningAnalysisSource`, `LiveEvaluator`, `GameArchive`, `GameRepository`, `EngineLauncher`, `TrainingFocusSource`, `Clock`, `BoardView`, `KeepAwake` |
| Strategy | `SolverMovePolicy` (mate / ventaja), `DifficultyEstimator`, formatos JSON y JSONL, `PuzzleSelectionStrategy`, `PuzzleWeighting` (`WeaknessWeighting`), `ReviewScheduler` (escalera de intervalos), `LineSelectionStrategy` (repasos primero) |
| Máquina de estados | `PuzzleRun` y `LineDrill`: el dominio decide qué jugada toca y qué vale (y si toca repetir la línea de memoria); los presenters solo la siguen |
| Decorator | `SoundingBoard` envuelve cualquier tablero: dibuja lo mismo y, si lo nuevo es una jugada, la hace sonar. Los presenters no saben que hay sonido |
| Composite | `CompositeThemeDetector` reúne detectores de temas independientes; `CompositePuzzleCatalog` junta los puzzles incluidos con los de tus partidas |
| Specification | Reglas de calidad (`ConvertsAdvantage`, `NotTrivialRecapture`) y de puntos débiles (`FindingRule`: `WeakPhaseRule`, `TimePressureRule`…) |
| Builder | `SolutionWalk` construye la línea de solución jugada a jugada; `GameStatisticsBuilder` acumula partidas, análisis y desvíos |
| Observer | `GenerationObserver`, `AnalysisObserver` y `CatalogAnalysisObserver` informan del progreso sin acoplar el caso de uso a la interfaz; `SearchWatcher` sigue una búsqueda del motor profundidad a profundidad y puede pedirle que pare |
| Facade | `GeneratePuzzles` coordina escaneo, verificación, reglas y creación; `Training`, `OpeningsTrainer` y `GameInsights` reúnen los casos de uso de cada pestaña |
| Factory | `createPuzzleGenerator`, `createPuzzleCrafter`, `createStockfishEngine`, `PuzzleFactory`, `createTraining`, `createOpeningsTrainer`, `createGameInsights` |
| Anti-corruption layer | `ChessComGameMapper` traduce las partidas de Chess.com (códigos de resultado, ritmos, URL de aperturas, relojes del PGN) al modelo del dominio; `LichessPuzzleCsv` y `LichessOpeningsTsv` hacen lo mismo con los puzzles y el catálogo de aperturas de Lichess |
| Iterator | `readTextLines` recorre un archivo de millones de líneas (comprimido o no) sin cargarlo en memoria; `bookChecks` recorre una partida contra tu repertorio; `PositionHistory` recorre las posiciones de un puzzle con las flechas |
| Value Object | `Score`, `AnalysisLimit`, `UciMove`, `Glicko2Rating` |
| Passive View | `BenchmarkPresenter`, `TrainerPresenter`, `RepertoireListPresenter`, `RepertoireLinesPresenter`, `OpeningExplorerPresenter`, `LineDrillPresenter` y `GamesPresenter` deciden; las vistas `Dom…` y `ChessgroundBoard` solo pintan |
| Unit of Work | `TrainingRepository.recordAttempt` guarda el intento y el nuevo rating en una sola transacción; borrar un repertorio borra también su progreso; el análisis de una partida se guarda junto con sus puzzles, y cambiar de cuenta borra todo lo de la anterior en una sola transacción |
| Migraciones versionadas | `ChessTrainerDatabase`: cada versión de la base de datos es un paso; un teléfono con la versión 1 (solo puzzles) pasa a la 3 sin perder nada |

### Cómo se genera un puzzle

1. **Pasada rápida**: cada posición de la partida se evalúa con pocos nodos (150 mil).
2. **Detección de errores**: se marca la jugada que hace caer la probabilidad de ganar (fórmula de Lichess) por encima de un umbral.
3. **Verificación profunda**: con MultiPV 2 y 1,5 millones de nodos se comprueba que la mejor respuesta sea **única**. La línea se recorre jugada a jugada hasta el mate o hasta una ventaja estable.
4. **Reglas de calidad**: se descartan las ventajas que no ganan material y las recapturas triviales.
5. **Temas y rating**: los temas salen de detectores independientes y el rating de una heurística (longitud, profundidad necesaria, jugada tranquila, sacrificio), todavía sin calibrar con datos reales.

Los puzzles de tus partidas siguen los mismos pasos dentro del navegador (`PuzzleCrafter` es común a los dos caminos), con menos nodos para que el celular no tarde demasiado.

## Notas

- **Versión de Node.** Con Node 20.13 se fijaron versiones compatibles de Vite 6, Vitest 3, ESLint 9 y TypeScript 5.9. `npm audit` informa avisos (uno crítico en `tinypool`) en dependencias de desarrollo de Vitest, que no llegan a la app. Su corrección es Vitest 5, que necesita una versión de Node más reciente.
- **Licencia de Stockfish.** Stockfish es GPL-3.0. El laboratorio y el entrenador publican su licencia en `engine/COPYING.txt` (`npm run trainer` y `npm run trainer:build` copian el motor desde el paquete `stockfish`). Si la app se distribuye, también debe ofrecer el código fuente del motor.
- **Licencia de chessground.** El tablero del entrenador (chessground, de Lichess) también es GPL-3.0: si se publica la app, su código debe estar disponible bajo la misma licencia.
- **Rating de los puzzles.** Los puzzles incluidos traen el rating de Lichess. Los que la app crea con tus partidas, y los de `npm run generate`, usan una heurística del generador todavía sin calibrar. El set anterior (49 puzzles generados con 219 partidas públicas de Chess.com) quedó en `output/chesscom-generated-puzzles.json`.
- **Licencia de los sonidos.** Son recortes de [Impact Sounds](https://kenney.nl/assets/impact-sounds) de Kenney, de dominio público (CC0): `wood-knock` (impactWood_light_000), `wood-knock-low` (impactWood_light_003), `clack` (impactGeneric_light_001), `glass-tink` (impactGlass_light_001) y `metal-ting` (impactMetal_light_004). Están en `apps/trainer/public/sounds/` y las recetas que los mezclan, en `src/sound/soundRecipes.ts`.
- **Licencia del catálogo de aperturas.** El [catálogo de aperturas de Lichess](https://github.com/lichess-org/chess-openings) es de dominio público (CC0): se puede copiar, modificar y publicar sin pedir permiso ni citar, aunque aquí se cita igual. Los nombres en español de las familias están en `apps/trainer/src/openings/openingNames.ts`.
- **Licencias de los puzzles y del descompresor.** La base de puzzles de Lichess es de dominio público (CC0); aun así, la app enlaza cada puzzle con su partida en lichess.org. `fzstd`, que lee los `.zst`, es MIT y solo lo usa el CLI.
- **No se ve la versión nueva.** El service worker sirve primero lo que tiene en caché. Tras publicar cambios, la versión nueva se instala en la primera visita y se usa a partir de la siguiente vez que abres la app.
- **Base de datos.** Puzzles, aperturas y tus partidas comparten la base de datos `chess-trainer` del navegador (versión 3). Borrar los datos del sitio en el navegador borra también el progreso, que no se guarda en ningún otro sitio.
- **Privacidad.** A Chess.com solo se le envía el nombre de usuario, para pedir sus partidas públicas. El análisis se hace en el teléfono: las partidas no salen de él.
- **Límites de Chess.com.** La app pide los meses de uno en uno, como recomienda Chess.com, y mira como mucho 24 meses hacia atrás. Si Chess.com pide esperar, la app lo dice y basta con volver a intentarlo en un momento.
- **Notación.** Las jugadas se muestran en notación inglesa (`Bf4`, `Nf3`), la misma que usan los PGN de Chess.com y Lichess.
