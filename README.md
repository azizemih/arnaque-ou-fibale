# احتيال أم حقيقية؟ · Phishing or real? · Arnaque ou vrai ?

A trilingual (Arabic first, English, French) web game that trains students and young people in Mauritania to spot online scams.
Players see messages **exactly as they arrive in real life** — SMS, email, chat, QR stickers, web pages, deepfake video calls, lock-screen notifications, calendar invites — decide **phishing or real**, use **🔍 Inspect** buttons to reveal hidden details (real sender, link destination, QR content, Reply-To, full file name, clipboard content, app publisher), then learn **3 signs** for each message.

- **30 questions** (18 scams, 12 tricky genuine messages); each round draws **20**, ordered from easiest to sneakiest (sneakiness 🎣 1–3).
- Scams covered: fake customs fee, homograph domain (`oasisbɑnk.mr` → `xn--oasisbnk-0od.mr`), `@` URL trick, hacked friend “is this you in the video?”, swapped parking QR, QR “renew 2FA”, fake payment screenshot, deepfake investment ad, deepfake CEO video call, cloned voice, MFA fatigue, ClickFix, BEC bank-detail change, `Facture.pdf.exe`, task scam, OTP “sent by mistake”, OAuth consent phishing, old-password sextortion.
- A realistic animated sea (CSS + SVG, no images, no libraries) and a fishing scene: the fish escapes the hook, or gets hooked and reeled out, depending on your verdict.
- All names, companies, numbers and links are fictional; links are plain text and cannot be clicked.

## Security model (Supabase)

| | |
|---|---|
| `questions` | RLS on, **no access** for `anon` — answers never reach the browser |
| `parties`, `reponses` | RLS on, no access for `anon` |
| `scores` | RLS on, `anon` can only **read** (leaderboard) |
| `commencer_partie()` | `security definer` — creates a round, returns 20 questions **without answers** |
| `repondre_question(partie, question, choix)` | `security definer` — checks the answer, stores only the **first** one, returns explanation + signs |
| `terminer_partie(partie, pseudo)` | `security definer` — **computes the score itself** and saves it once |

The browser never sends a score. Only the **Publishable** key is used in the page.
Without `SUPABASE_URL`, the game runs in **demo mode** with the questions embedded in the page and a local leaderboard.

## Files

- `index.html` — the whole game (HTML, CSS, JS, question bank as JSON). All text is rendered with `textContent`.
- `supabase.sql` — run once in Supabase SQL Editor: tables, RLS, the 30 questions (generated from the page JSON inside `$json$…$json$`), the three functions.
- `tools/build.mjs` — validates the 30 questions in 3 languages, runs `node --check`, generates `supabase.sql`, builds `site/` (answers stripped when Supabase is configured).
- `tools/test.mjs` — headless Edge test: screenshots of every message type (AR + FR, 500 px) and a full automatic round.
- `tools/og.mjs` — renders the OpenGraph image.

```sh
node tools/build.mjs [https://your-site.example]   # then deploy the site/ folder
node tools/test.mjs
```
