# योजना मित्र (Yojna Mitra)
Voice-first Marathi AI that matches rural families to government schemes, lists documents, and generates a pre-filled PDF application.

## Run
```bash
npm install
cp .env.example .env     # optional: add GEMINI_API_KEY (or ANTHROPIC_API_KEY) to enable the AI features
npm start                # → http://localhost:3000
```
Use **Chrome/Edge** for Marathi voice input (Web Speech API). Works without an API key (rule-based fallback).

## Structure
| File | Role |
|---|---|
| `schemes.json` | Scheme-rules database (rules, benefits, documents + where to get them). Add a scheme = add a JSON object. |
| `engine.js` | Deterministic eligibility engine + input sanitiser |
| `server.js` | Express API: `/api/evaluate`, `/api/extract` (LLM), `/api/advice` (LLM), `/api/form` (PDF), `/api/stats`, `/api/schemes`, `/api/health` |
| `public/` | Mobile-friendly frontend (voice in/out, chat, results, form modal) |
| `fonts/` | Noto Sans Devanagari (for Marathi PDF text) |
| `data/applications.jsonl` | Anonymous log of generated forms (scheme id + time only; no personal data) |

## Notes
- LLM never decides eligibility; rules in `schemes.json` do. The LLM only understands speech and explains results.
- Scheme amounts/rules are indicative — verify against official portals before deploying.
- Deploy: any Node host (Render, Railway, VPS). Set `GEMINI_API_KEY` as an env var.

## Accounts
The login page supports mobile-number registration and sign-in. Passwords are stored as scrypt hashes in `data/users.json`, which is ignored by Git. Sessions use an HTTP-only cookie and live in memory until the server restarts. Password recovery currently explains that SMS OTP delivery must be configured before a reset can be completed.
