# Black Box: start here
Read `handover.md` (human/LLM readable). The source of truth is `handover.json`.
Query it: `node candidate/black-box/store.cjs facts | outdated | check | actions | find <text>`.
Add a persistent note: `node candidate/black-box/store.cjs add-note "your text"`. It writes to disk and regenerates `handover.md`.