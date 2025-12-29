const OpenAI = require('openai');
const { toFile } = require('openai/uploads');
const fs = require('fs');
const path = require('path');
(function(){
  try {
    if (!process.env.API_KEY || !process.env.OPENAI_API_KEY) {
      const envPath = path.resolve(__dirname, '.env');
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_\.-]*)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        const k = m[1].trim();
        const v = m[2].trim();
        if (k === 'API_KEY') {
          if (!process.env.API_KEY) process.env.API_KEY = v;
          if (!process.env.OPENAI_API_KEY) process.env.OPENAI_API_KEY = v;
        } else if (k === 'OPENAI_API_KEY') {
          if (!process.env.OPENAI_API_KEY) process.env.OPENAI_API_KEY = v;
          if (!process.env.API_KEY) process.env.API_KEY = v;
        }
      }
    }
  } catch (_) {}
})();

const convarKey = typeof GetConvar === 'function' ? (GetConvar('ai_npc_api_key','') || GetConvar('OPENAI_API_KEY','') || GetConvar('API_KEY','')) : '';
const API_KEY = (process.env.API_KEY || process.env.OPENAI_API_KEY || convarKey || '').trim();

if (!API_KEY) throw new Error('Missing API_KEY/OPENAI_API_KEY');

const openai = new OpenAI({
    apiKey: API_KEY
});

const VOICES_MALE = ['onyx', 'echo', 'fable', 'ash', 'sage'];   
const VOICES_FEMALE = ['nova', 'shimmer', 'alloy', 'coral']; 

const conversations = {};

onNet('ai_npc:handle_voice_request', async (base64Audio, npcData, durationMs) => {
    const src = source;
    // Fallback to avoid errors if npcData is incomplete
    const contextData = npcData || { 
        gender: 'male', 
        action: 'idle', 
        role: 'Citizen', 
        netId: 999,
        env: { location: "Los Santos", time: "Day", weather: "Sunny", status: {} } 
    };
    
    // Ensure env exists
    const env = contextData.env || { location: "Los Santos", time: "Day", weather: "Sunny", status: {} };

    emitNet('chat:addMessage', src, { args: [`^3AI (${contextData.role}): Listening...`] });

    try {
        const audioBuffer = Buffer.from(base64Audio, 'base64');
        const fileObj = await toFile(audioBuffer, 'voice.webm', { type: 'audio/webm' });

        const transcription = await openai.audio.transcriptions.create({
            file: fileObj,
            model: "whisper-1",
        });

        const playerText = transcription.text;
        if (!playerText || playerText.length < 2) return;
        
        console.log(`[Input] ${playerText} | Loc: ${env.location}`);

        // --- PERSONALITY PROMPT CONSTRUCTION ---
        let identity = "";
        
        if (contextData.role.includes("Police")) {
            identity = "You are a Police Officer on duty. Uphold the law. If asked to follow, refuse because you're on patrol. If asked for protection, 'DEFEND' is acceptable.";
        } else if (contextData.role.includes("Gangster")) {
            identity = "You are a dangerous Gangster. If the player seems weak, rob them. If they ask for help and pay (or appear strong), you may accept 'FOLLOW' or 'DEFEND'.";
        } else {
            identity = "You are a regular citizen. You are NOT police nor any authority—never pretend to be. You fear danger. If asked to follow ('FOLLOW'), only agree if they are polite. If asked to fight ('DEFEND'), you will likely refuse and flee.";
        }

        const systemPrompt = `
        ${identity}
        
        ENVIRONMENT DATA:
        - Location: ${env.location}
        - Time/Weather: ${env.time}, ${env.weather}
        - Player State: ${JSON.stringify(env.status || {})}
        - Your Current Action: ${contextData.action}
        
        INSTRUCTIONS:
        Reply to the player and DECIDE one physical action. Use the context from weather, location and player state in your speech.
        Examples: If they are armed, show fear or caution. If injured, offer help or mock. If they are in a car, comment on it.
        Be expressive in your reactions. Do not be afraid to show emotions.
        
        REQUIRED JSON FORMAT:
        {
            "text": "Your response (short, EN-US)",
            "action": "CODE"
        }

        ACTION CODES:
        - "NONE": Normal conversation.
        - "FOLLOW": Start following the player (if requested and accepted).
        - "DEFEND": Defend the player/join their group (if protection was requested).
        - "FLEE": Flee from danger/fear.
        - "FIGHT": Attack the player.
        - "SURRENDER": Surrender (use if threatened or very afraid).
        - "LAUGH": Laugh (use whenever something is funny).
        - "ANGRY": Get angry (use when insulted or annoyed).

        Decide based on your personality (Civilian, Police, etc.).
        `;

        if (!conversations[src]) conversations[src] = [];
        const currentMessages = [
            { role: "system", content: systemPrompt }, 
            ...conversations[src],
            { role: "user", content: playerText }
        ];
        if(currentMessages.length > 8) currentMessages.splice(1, 2); 

        const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: currentMessages,
            response_format: { type: "json_object" },
            max_tokens: 90,
            temperature: 0.7
        });

        const content = completion?.choices?.[0]?.message?.content || "{\"text\":\"...\",\"action\":\"NONE\"}";
        let jsonResponse;
        try {
            jsonResponse = JSON.parse(content);
        } catch (_) {
            jsonResponse = { text: String(content || "..."), action: "NONE" };
        }
        const replyText = jsonResponse.text || "...";
        const replyAction = jsonResponse.action || "NONE";

        console.log(`[AI Decision] Action: ${replyAction}`);

        conversations[src].push({ role: "user", content: playerText });
        conversations[src].push({ role: "assistant", content: JSON.stringify(jsonResponse) });

        let selectedVoice;
        const id = Math.abs(contextData.netId || 999);
        if (contextData.gender === 'male') selectedVoice = VOICES_MALE[id % VOICES_MALE.length];
        else selectedVoice = VOICES_FEMALE[id % VOICES_FEMALE.length];


        const mp3Response = await openai.audio.speech.create({
            model: "tts-1",
            voice: selectedVoice,
            input: replyText,
            response_format: "mp3", 
        });

        const buffer = Buffer.from(await mp3Response.arrayBuffer());
        const audioReplyBase64 = buffer.toString('base64');

        const minutes = Math.max(0, Number(durationMs || 0)) / 60000;
        const costTrans = minutes * 0.006;
        const promptTokens = Number(completion?.usage?.prompt_tokens || 0);
        const completionTokens = Number(completion?.usage?.completion_tokens || 0);
        const costChat = (promptTokens / 1e6) * 0.15 + (completionTokens / 1e6) * 0.60;
        const ttsChars = (replyText || "").length;
        const costTTS = (ttsChars / 1e6) * 15;
        const totalCostUSD = costTrans + costChat + costTTS;
        console.log(`[Cost] usd=${totalCostUSD.toFixed(5)} cents=${(totalCostUSD*100).toFixed(2)} trans=${costTrans.toFixed(5)} chat=${costChat.toFixed(5)} tts=${costTTS.toFixed(5)} dur=${minutes.toFixed(2)}m inTok=${promptTokens} outTok=${completionTokens} chars=${ttsChars}`);
        emitNet('chat:addMessage', src, { args: [`^5Cost≈ ${(totalCostUSD*100).toFixed(2)}¢`] });
        
        const players = getPlayers();
        const pedCoords = GetEntityCoords(GetPlayerPed(src));
        const NPC_NET_ID = contextData.netId;
        for (const playerSrc of players) {
            const targetPed = GetPlayerPed(playerSrc);
            const targetCoords = GetEntityCoords(targetPed);
            const dist = Math.sqrt(
                Math.pow(pedCoords[0] - targetCoords[0], 2) +
                Math.pow(pedCoords[1] - targetCoords[1], 2) +
                Math.pow(pedCoords[2] - targetCoords[2], 2)
            );
            if (dist < 20.0) {
                emitNet('ai_npc:play_audio_response', playerSrc, audioReplyBase64, replyText, replyAction, NPC_NET_ID, src);
            }
        }

    } catch (err) {
        const status = err?.status || err?.statusCode;
        const type = err?.error?.type;
        const apiMsg = err?.error?.message || err?.message || "Unknown error";
        let userMsg = apiMsg;
        if (status === 401) userMsg = "Unauthorized: check API_KEY";
        else if (status === 403) userMsg = "Access denied: check project/key permissions.";
        else if (status === 429 || type === "rate_limit_exceeded") userMsg = "Rate limit exceeded. Try again shortly.";
        else if (status === 400) userMsg = "Invalid API request. Check the payload.";
        else if (status >= 500) userMsg = "Service unavailable. Trying again later.";
        console.error("AI Error:", { status, type, apiMsg });
        emitNet('chat:addMessage', src, { args: [`^1Error: ${userMsg}`] });
    }
});
