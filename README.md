# Lliuraments

Lliuraments és una aplicació web d'un sol usuari, sense login, perquè un docent faci el seguiment dels lliuraments d'una classe. Mostra una matriu d'alumnes (files) × pràctiques (columnes) on cada casella indica l'estat del lliurament: **Lliurat**, **Tard** o **Pendent**. No té dependències ni pas de compilació: només Node.js.

## Què s'hi pot fer

- Veure la matriu alumnes × pràctiques amb l'estat de cada lliurament i la data d'entrega.
- Afegir, editar i esborrar alumnes (nom i grup), i pràctiques (títol i data de lliurament).
- Marcar un lliurament triant la data d'entrega; l'estat es calcula sol: **Lliurat** si la data és igual o anterior a la de la pràctica, **Tard** si és posterior.
- Desfer un lliurament marcat amb confirmació prèvia; després la data es pot canviar o esborrar.
- Veure resums: per alumne, quants lliuraments té fets, tardans i pendents; per pràctica, el percentatge d'entrega i els dies que queden fins a la data límit.

## Requisits

- **Node.js 18 o posterior** (cal per a `node --test` i per al `fetch` global que fan servir les proves).
- Cap dependència externa ni `npm install`: el projecte fa servir només mòduls de Node i APIs del navegador.

## Com engegar l'aplicació

```
npm start
```

Després, obre **http://localhost:3000** al navegador. El servidor escolta al port 3000, o al que indiqui la variable d'entorn `PORT`.

## Com executar les proves

```
npm test
```

Executa `node --test` sobre els fitxers `*.test.mjs` de `tests/`. Les proves de l'API arrenquen el servidor en un port efímer amb una **còpia temporal** del fitxer de dades: mai modifiquen `data/lliuraments.json`.

## Estructura de carpetes

```
lliuraments/
├── server.js                    # servidor HTTP (només mòduls de Node)
├── package.json                 # scripts start i test, ESM, sense dependències
├── opencode.json                # configuració d'OpenCode
├── AGENTS.md                    # regles del projecte i de l'arnès d'agents
├── PLAN.md                      # pla i llista de tasques amb el seu estat
├── data/
│   └── lliuraments.json         # tota la base de dades
├── webs/
│   ├── index.html               # pàgina única
│   ├── styles.css               # estils (taula a l'escriptori, targetes per sota de 700 px)
│   ├── lliuraments.js           # lògica de domini pura (mòdul ES compartit amb les proves)
│   └── main.js                  # pintat de la pàgina i crides a l'API
├── tests/
│   ├── lliuraments.test.mjs     # proves unitàries de la lògica
│   └── api.test.mjs             # proves de l'API amb una còpia temporal
├── tasks/                       # una fitxa Markdown per tasca
└── .agents/                     # arnès d'agents, comandes i skills
```

## On es desen les dades

Totes les dades viuen a **`data/lliuraments.json`**. El servidor el llegeix sencer a cada petició (no en guarda cap còpia en memòria) i, a cada canvi, el reescriu de manera atòmica (primer un fitxer temporal i després el reanomena).

El fitxer té tres llistes:

- `practices`: `{ "id", "title", "dueDate" }` — `dueDate` en format `AAAA-MM-DD`.
- `students`: `{ "id", "name", "group" }`.
- `deliveries`: `{ "studentId", "practiceId", "date" }` — clau `(studentId, practiceId)`, sense id propi.

Un lliurament no es desa com a estat: l'estat sempre es dedueix de la data. Si no hi ha fila per al parell alumne/pràctica → **Pendent**; si `date` és igual o anterior a `dueDate` → **Lliurat**; si és posterior → **Tard**. Els ids són enters i el servidor assigna sempre `max(id) + 1`. Esborrar un alumne o una pràctica esborra en cascada els seus lliuraments.

Exemple (extracte):

```json
{
  "practices": [{ "id": 1, "title": "Arrays and strings", "dueDate": "2026-10-15" }],
  "students": [{ "id": 1, "name": "Aitana Ruiz", "group": "DAM1" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-10-12" }]
}
```

## API

Totes les respostes són JSON. Cada escriptura correcta respon **200** amb l'estat sencer actualitzat `{ "practices", "students", "deliveries" }`. Un id desconegut respon **404** i una dada no vàlida (o un cos JSON mal format) respon **400**; en tots dos casos amb el cos `{ "error": "…" }` i sense canviar les dades.

| Mètode i ruta | Cos | Efecte |
|---|---|---|
| `GET /api/data` | — | Snapshot complet `{ practices, students, deliveries }`. |
| `POST /api/students` | `{ "name", "group" }` | Afegeix un alumne. |
| `PUT /api/students/:id` | `{ "name", "group" }` | Edita el nom i el grup d'un alumne. |
| `DELETE /api/students/:id` | — | Esborra l'alumne i, en cascada, els seus lliuraments. |
| `POST /api/practices` | `{ "title", "dueDate" }` | Afegeix una pràctica. |
| `PUT /api/practices/:id` | `{ "title", "dueDate" }` | Edita el títol i la data d'una pràctica. |
| `DELETE /api/practices/:id` | — | Esborra la pràctica i, en cascada, els seus lliuraments. |
| `POST /api/deliveries` | `{ "studentId", "practiceId", "date" }` | Marca o torna a marcar un lliurament (upsert). |
| `DELETE /api/deliveries/:studentId/:practiceId` | — | Desmarca un lliurament. |

## Avís d'ús

Lliuraments és una eina **per a un sol usuari, sense login**, pensada per executar-se a l'ordinador del docent. Qualsevol persona que pugui accedir al servidor pot llegir i modificar totes les dades: **no la publiquis a internet** ni l'exposis en una xarxa oberta amb dades reals d'alumnes. Per a això caldrien autenticació, HTTPS i altres mesures que aquest projecte no inclou.

## Desenvolupament

El projecte es desenvolupa amb agents: un **orquestrador** que coordina, un **programmer** que implementa i un **reviewer** que valida cada tasca. Les regles de treball (rols, estats de les tasques, comandes `/next-task` i `/run-tasks`, skills i validació) són a **AGENTS.md**; el pla i la llista de tasques, a **PLAN.md**, i cada tasca té la seva fitxa a `tasks/`.
