# AI NPC (FiveM)

An AI-powered NPC for FiveM with voice transcription, contextual behavior, and spatial audio. It uses the OpenAI API for transcription (Whisper) and chat completions.

## Prerequisites
- A running FiveM server (fxserver)
- Node.js LTS (v18+ recommended) available in your server environment
- An OpenAI account and a valid API key

## 1) Create an OpenAI API Key
1. Go to `https://platform.openai.com/`
2. Sign in and open the Dashboard
3. Navigate to `View API keys`
4. Click `Create new secret key`
5. Copy the generated key (e.g., `sk-...` or `sk-proj-...`) — keep it private

## 2) API Key in server.cfg
Set the API key via FiveM `server.cfg` using a convar (no `.env` required):

```
set ai_npc_api_key "sk-proj-your-api-key-here"
```

Alternative names also supported if you prefer:

```
set OPENAI_API_KEY "sk-proj-your-api-key-here"
set API_KEY "sk-proj-your-api-key-here"
```

Proceed to install dependencies before restarting any resource.

## 3) Install Dependencies
From the resource directory `ai_npc`, install packages with one of:
- `npm install`
- `yarn install`

This installs `openai` and other required modules defined in `package.json`.

## 4) Add the Resource to Your Server
Ensure the resource is placed under your server `resources` (e.g., `[test]/ai_npc`). In your `server.cfg`, add:

```
ensure ai_npc
```

If the server is already running, after installing dependencies and updating `server.cfg`, run:

```
refresh
restart ai_npc
```

## 5) How It Works In-Game
- Approach an NPC within interaction distance (default `2.0`) defined in `config.js:4`
- Hold `N` to record your voice, release `N` to send audio to the server (`client.js:226-236`)
- The server transcribes and decides an action using OpenAI (`server.js:56-107`)
- You will hear the NPC’s response in spatial audio and see a chat message (`client.js:318-341`)

## 6) Configuration
- `config.js`:
  - `InteractDist`: max distance to find/talk to an NPC (`config.js:3-4`)
  - `AIName`: cosmetic label for the NPC persona (`config.js:6-8`)
  - `DebugCoords`: toggle debug line (`config.js:8`)

## 7) Troubleshooting
- 401 Unauthorized: verify `ai_npc_api_key` (or `OPENAI_API_KEY`/`API_KEY`) is set in `server.cfg` and valid
- 403 Forbidden: check project permissions for the key
- 429 Rate limit: wait and retry later
- 400 Bad request: validate request payload
- Microphone issues in NUI: allow browser mic access; check console for `Erro no microfone` in `html/index.html:35-37`

## 8) Security Notes
- Never share your API key or publish `server.cfg` with secrets
- Rotate the key if you suspect it leaked
- Keep only one active key configured

## Author
- Axwer (kiqrr on GitHub) — https://github.com/kiqrr
