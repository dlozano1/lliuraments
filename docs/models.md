# Comparativa de models

Prova feta el 17 de desembre de 2026 sobre la mateixa tasca de test (`tasks/T08-late-total-header.md`, afegir el total de lliuraments tard a la capçalera), partint del mateix commit `b9c898f` i amb la mateixa ordre: `/next-task`. El model del proxy es va provar a la branca `prova-curs` i el model local a la branca `prova-local`.

| Model | Servidor | Paràmetres i quantització | Context configurat | Tokens consumits | Temps aproximat | Tests a la primera (sí/no) | Intents |
|---|---|---|---|---|---|---|---|
| `ieti-agents/active-model` | Proxy del curs (`https://agents.ieti.site/v1`) | No publicats pel proxy | 75.000 entrada / 8.192 sortida | 6,4m (206 passos; inclou altres sessions del dia) | 5 min 6 s | Sí (71/71) | 1 (completat) |
| `local/lfm3:1.7b-q4_K_M` | Ollama local (`http://127.0.0.1:11434/v1`), només CPU | 1,7B, Q4_K_M (1,3 GB) | 32.768 entrada / 8.192 sortida (`OLLAMA_CONTEXT_LENGTH=32768`) | 22,9k (2 passos) | 16 min 52 s fins que es va aturar (2 min 47 s de progrés i 14 min 5 s encallat) | No (cap test executat) | 1 (incomplet) |

Els tokens són els d'`opencode stats --days 1 --models` en acabar la prova, que compten entrada, sortida, raonament i lectura de caché. Per al model del proxy, la xifra del dia inclou altres sessions; només la prova T08 (orquestrador, programmer i reviewer, 46 passos) va consumir 1.334.800 tokens. Per al model local, la xifra coincideix amb la prova local: 24.773 d'entrada, 2.631 de sortida i 19.225 de lectura de caché.

El model del proxy va completar el cicle sencer: va delegar la implementació al programmer, va validar-la amb el reviewer, va passar els 71 tests a la primera i va fer el commit `982fa75` a `prova-curs`. El model local va llegir `PLAN.md`, va llistar `tasks/*` i va llegir les vuit fitxes de tasca; tot seguit va entrar en una compactació automàtica i va quedar encallat sense modificar cap fitxer ni fer cap commit. Es va aturar al cap de 16 min 52 s, amb `PLAN.md` encara a `[ready]` i la branca `prova-local` a `b9c898f`.

## Conclusió

Per a tasques complexes faria servir `ieti-agents/active-model`: va resoldre T08 en 5 minuts, amb 71/71 tests a la primera i un sol intent, tot i el consum de tokens.  
Per a tasques petites i repetitives faria servir un model local només amb prou GPU i un model capaç de seguir el flux d'eines; `lfm3:1.7b-q4_K_M` en CPU no va arribar ni a començar la implementació.  
Mentre no hi hagi aquest maquinari, faria servir el proxy per a totes dues coses i reservaria el model local per a proves puntuals.

## Opcions no aplicables

- **T8.7 (KV cache al servidor del curs):** no s'ha fet perquè no hi ha accés als logs d'arrencada de vLLM del servidor del curs.
- **T8.8 (TensorFold o Strata):** no s'ha fet perquè l'equip no és un Mac amb Apple Silicon ni un DGX Spark, i no té una gràfica de 12 GB o més amb 64 GB de RAM.
