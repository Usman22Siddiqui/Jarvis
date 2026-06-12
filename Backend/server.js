import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);
const upload = multer({ dest: uploadsDir });

const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const PYTHON_SCRIPT = path.join(__dirname, 'automation.py');

// ═══════════════════ PYTHON BRIDGE ═══════════════════
async function runPython(action, extraArgs = {}) {
    const payload = Buffer.from(JSON.stringify({ action, ...extraArgs })).toString('base64');
    try {
        const { stdout } = await execAsync(`python "${PYTHON_SCRIPT}" --payload "${payload}"`, { timeout: 60000 });
        return JSON.parse(stdout.trim());
    } catch (e) {
        const msg = e.stdout ? e.stdout.trim() : e.message;
        try { return JSON.parse(msg); } catch { return { success: false, message: `Python error: ${msg}` }; }
    }
}

// ═══════════════════ COMMON FOLDERS ═══════════════════
const COMMON_FOLDERS = {
    'downloads': path.join(os.homedir(), 'Downloads'),
    'download':  path.join(os.homedir(), 'Downloads'),
    'documents': path.join(os.homedir(), 'Documents'),
    'document':  path.join(os.homedir(), 'Documents'),
    'desktop':   path.join(os.homedir(), 'Desktop'),
    'pictures':  path.join(os.homedir(), 'Pictures'),
    'music':     path.join(os.homedir(), 'Music'),
    'videos':    path.join(os.homedir(), 'Videos'),
    'appdata':   path.join(os.homedir(), 'AppData'),
    'home':      os.homedir(),
    'c drive':   'C:\\',
    'c:':        'C:\\',
};

// ═══════════════════ ACTION EXECUTORS ═══════════════════
async function executeOpenWebsite({ url, site_name }) {
    try {
        await execAsync(`start "" "${url}"`);
        return { success: true, message: `Opened ${site_name}.` };
    } catch (e) { return { success: false, message: e.message }; }
}

// Web fallbacks for apps that are primarily web-based
const WEB_APP_FALLBACKS = {
    'youtube music': 'https://music.youtube.com',
    'yt music': 'https://music.youtube.com',
    'chatgpt': 'https://chatgpt.com',
    'chat gpt': 'https://chatgpt.com',
    'google meet': 'https://meet.google.com',
    'google docs': 'https://docs.google.com',
    'google sheets': 'https://sheets.google.com',
    'google slides': 'https://slides.google.com',
    'google drive': 'https://drive.google.com',
    'gmail': 'https://mail.google.com',
    'instagram': 'https://instagram.com',
    'twitter': 'https://twitter.com',
    'x': 'https://x.com',
    'facebook': 'https://facebook.com',
    'linkedin': 'https://linkedin.com',
    'reddit': 'https://reddit.com',
    'netflix': 'https://netflix.com',
    'amazon prime': 'https://primevideo.com',
    'prime video': 'https://primevideo.com',
    'github': 'https://github.com',
};

async function executeOpenApp({ app_name }) {
    const APP_COMMANDS = {
        // System
        'notepad': 'notepad', 'calculator': 'calc', 'paint': 'mspaint',
        'wordpad': 'wordpad', 'file explorer': 'explorer', 'explorer': 'explorer',
        'cmd': 'cmd', 'command prompt': 'cmd', 'terminal': 'wt',
        'windows terminal': 'wt', 'powershell': 'powershell',
        'task manager': 'taskmgr', 'settings': 'start ms-settings:',
        'control panel': 'control', 'snipping tool': 'snippingtool',
        'camera': 'start microsoft.windows.camera:',
        'clock': 'start ms-clock:', 'calendar': 'start outlookcal:',
        'maps': 'start bingmaps:', 'store': 'start ms-windows-store:',
        'windows store': 'start ms-windows-store:',
        // Office
        'word': 'start winword', 'excel': 'start excel',
        'powerpoint': 'start powerpnt', 'outlook': 'start outlook',
        'onenote': 'start onenote:', 'access': 'start msaccess',
        'publisher': 'start mspub',
        // Dev
        'vs code': 'code', 'vscode': 'code', 'visual studio code': 'code',
        'visual studio': 'start devenv', 'git bash': 'start gitbash',
        // Browsers
        'chrome': 'start chrome', 'google chrome': 'start chrome',
        'edge': 'start msedge', 'microsoft edge': 'start msedge',
        'firefox': 'start firefox', 'brave': 'start brave',
        'opera': 'start opera',
        // Communication
        'teams': 'start msteams:', 'ms teams': 'start msteams:',
        'microsoft teams': 'start msteams:',
        'discord': 'start discord:', 'slack': 'start slack:',
        'zoom': 'start zoommtg:', 'skype': 'start skype:',
        'telegram': 'start telegram:', 'whatsapp': 'start whatsapp:',
        // Media
        'spotify': 'start spotify:', 'vlc': 'start vlc',
        'windows media player': 'start wmplayer',
        'photos': 'start ms-photos:', 'movies': 'start mswindowsvideo:',
        'groove music': 'start mswindowsmusic:', 'music': 'start mswindowsmusic:',
        'media player': 'start wmplayer',
        // Gaming
        'steam': 'start steam:', 'epic games': 'start com.epicgames.launcher:',
        'xbox': 'start xbox:', 'xbox game bar': 'start ms-gamingoverlay:',
        // Utilities
        'obs': 'start obs64', 'obs studio': 'start obs64',
        'capcut': 'start capcut:', 'clip champ': 'start clipchamp:',
        'clipchamp': 'start clipchamp:',
        'winrar': 'start winrar', '7zip': 'start 7zfm',
        'paint 3d': 'start ms-paint:', '3d viewer': 'start microsoft.microsoft3dviewer:',
        'sticky notes': 'start microsoft.microsoftsticknotes:',
        'tips': 'start ms-get-started:',
    };
    try {
        const key = app_name.toLowerCase().trim();

        // Check web fallback first for web-only apps
        if (WEB_APP_FALLBACKS[key]) {
            await execAsync(`start "" "${WEB_APP_FALLBACKS[key]}"`);
            return { success: true, message: `Opened ${app_name} in browser.` };
        }

        // Try direct command
        const cmd = APP_COMMANDS[key];
        if (cmd) {
            try { await execAsync(cmd); return { success: true, message: `Opened ${app_name}.` }; }
            catch {}
        }

        // Search Windows Store / UWP apps via Get-StartApps
        const cleanName = app_name.replace(/['^"]/g, '');
        const psStore = `$app = Get-StartApps | Where-Object { $_.Name -like '*${cleanName}*' } | Select-Object -First 1; if ($app) { Start-Process 'explorer.exe' "shell:AppsFolder\\$($app.AppID)"; exit 0 } else { exit 1 }`;
        try {
            await execAsync(`powershell -Command "${psStore}"`);
            return { success: true, message: `Opened ${app_name}.` };
        } catch {}

        // Search Program Files for .exe
        const psExe = `$exe = Get-ChildItem 'C:\\Program Files','C:\\Program Files (x86)',$env:LOCALAPPDATA -Recurse -Filter '*${cleanName}*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; if($exe){ Start-Process $exe.FullName; exit 0 } else { exit 1 }`;
        try {
            await execAsync(`powershell -Command "${psExe}"`, { timeout: 15000 });
            return { success: true, message: `Opened ${app_name}.` };
        } catch {}

        // Last resort: raw start
        await execAsync(`start "" "${app_name}"`);
        return { success: true, message: `Opened ${app_name}.` };
    } catch (e) { return { success: false, message: `Could not open ${app_name}. Make sure it is installed.` }; }
}

async function executeOpenFolder({ folder_name }) {
    const key = folder_name.toLowerCase().trim();
    // Try known folder map first
    const resolved = COMMON_FOLDERS[key];
    if (resolved) {
        try { await execAsync(`explorer "${resolved}"`); return { success: true, message: `Opened ${folder_name}.` }; } catch {}
    }
    // Try as absolute path
    if (folder_name.includes(':\\') || folder_name.includes('/')) {
        try { await execAsync(`explorer "${folder_name}"`); return { success: true, message: `Opened ${folder_name}.` }; } catch {}
    }
    // Search user profile first (fast)
    try {
        const ps1 = `$f = Get-ChildItem "$env:USERPROFILE" -Recurse -Directory -Filter "${folder_name}" -ErrorAction SilentlyContinue | Select-Object -First 1; if($f){ Start-Process explorer $f.FullName; exit 0 } else { exit 1 }`;
        await execAsync(`powershell -Command "${ps1}"`, { timeout: 10000 });
        return { success: true, message: `Opened ${folder_name}.` };
    } catch {}
    // Broader search on C drive
    try {
        const ps2 = `$f = Get-ChildItem 'C:\\' -Recurse -Directory -Filter "${folder_name}" -ErrorAction SilentlyContinue | Select-Object -First 1; if($f){ Start-Process explorer $f.FullName; exit 0 } else { exit 1 }`;
        await execAsync(`powershell -Command "${ps2}"`, { timeout: 20000 });
        return { success: true, message: `Found and opened ${folder_name}.` };
    } catch {}
    return { success: false, message: `Could not find folder: ${folder_name}` };
}

async function executeCloseApp({ app_name }) {
    try {
        await execAsync(`taskkill /IM "${app_name}.exe" /F`);
        return { success: true, message: `Closed ${app_name}.` };
    } catch (e) { return { success: false, message: `Could not close ${app_name}: ${e.message}` }; }
}

async function executeCloseTabs({ count }) {
    const n = Math.min(count || 1, 10);
    try {
        const ps = `$w=New-Object -ComObject wscript.shell;$w.AppActivate('Chrome');Start-Sleep -ms 400;for($i=0;$i -lt ${n};$i++){$w.SendKeys('^w');Start-Sleep -ms 300}`;
        await execAsync(`powershell -Command "${ps}"`);
        return { success: true, message: `Closed ${n} tab(s).` };
    } catch (e) { return { success: false, message: e.message }; }
}

async function executeListDesktop() {
    try {
        const dp = path.join(os.homedir(), 'Desktop');
        const items = fs.readdirSync(dp, { withFileTypes: true });
        const folders = items.filter(i => i.isDirectory()).map(i => i.name);
        const files   = items.filter(i => i.isFile()).map(i => i.name);
        return { success: true, message: `Desktop has ${folders.length} folders and ${files.length} files. Folders: ${folders.join(', ') || 'none'}. Files: ${files.join(', ') || 'none'}.` };
    } catch (e) { return { success: false, message: e.message }; }
}

async function executeSearchFiles({ query, location = 'everywhere' }) {
    const pathMap = {
        'desktop': path.join(os.homedir(), 'Desktop'),
        'documents': path.join(os.homedir(), 'Documents'),
        'downloads': path.join(os.homedir(), 'Downloads'),
        'everywhere': os.homedir(),
    };
    const searchPath = pathMap[(location || 'everywhere').toLowerCase()] || os.homedir();
    try {
        const ps = `Get-ChildItem -Path "${searchPath}" -Recurse -Filter "*${query}*" -ErrorAction SilentlyContinue | Select-Object -First 10 | Select-Object Name,FullName | ConvertTo-Json`;
        const { stdout } = await execAsync(`powershell -Command "${ps}"`);
        if (!stdout.trim()) return { success: true, message: `No results for "${query}".` };
        const arr = JSON.parse(stdout.trim());
        const results = Array.isArray(arr) ? arr : [arr];
        return { success: true, message: `Found ${results.length} item(s) for "${query}": ${results.map(r=>r.Name).join(', ')}` };
    } catch (e) { return { success: false, message: `Search failed: ${e.message}` }; }
}

async function executeShutdown({ mode }) {
    try {
        await execAsync(`shutdown ${mode === 'restart' ? '/r' : '/s'} /t 10`);
        return { success: true, message: `PC will ${mode} in 10 seconds.` };
    } catch (e) { return { success: false, message: e.message }; }
}

async function executeMath({ expression }) {
    try {
        const result = Function('"use strict";return (' + expression + ')')();
        return { success: true, message: `The result is ${result}.` };
    } catch (e) { return { success: false, message: `Math error: ${e.message}` }; }
}

// ═══════════════════ ACTION ROUTER ═══════════════════
async function executeAction(action, args) {
    console.log(`  → Action: ${action}`, JSON.stringify(args));
    switch (action) {
        case 'open_website':          return executeOpenWebsite(args);
        case 'open_application':      return executeOpenApp(args);
        case 'open_folder':           return executeOpenFolder(args);
        case 'close_application':     return executeCloseApp(args);
        case 'close_browser_tabs':    return executeCloseTabs(args);
        case 'list_desktop_contents': return executeListDesktop();
        case 'search_files':          return executeSearchFiles(args);
        case 'shutdown_windows':      return executeShutdown(args);
        case 'evaluate_math':         return executeMath(args);
        case 'send_gmail':            return runPython('send_gmail', args);
        case 'send_whatsapp_message': return runPython('send_whatsapp', args);
        case 'set_volume':            return runPython('set_volume', args);
        case 'take_screenshot':       return runPython('take_screenshot');
        case 'get_system_info':       return runPython('get_system_info');
        case 'control_media':         return runPython('control_media', { media_action: args.action });
        default:                      return null;
    }
}

// ═══════════════════ STT ═══════════════════
async function transcribeAudio(filePath) {
    const buf = fs.readFileSync(filePath);
    const blob = new Blob([buf], { type: 'audio/webm' });
    const file = new File([blob], 'speech.webm', { type: 'audio/webm' });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('model', 'whisper-large-v3-turbo');
    // No language param = Whisper auto-detects (supports English, Urdu, and 97 other languages)
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${GROQ_API_KEY}` },
        body: formData,
    });
    if (!res.ok) throw new Error(`Whisper error ${res.status}: ${await res.text()}`);
    return (await res.json()).text;
}

// ═══════════════════ LLM — JSON MODE ═══════════════════
const SYSTEM_PROMPT = `You are JARVIS, Tony Stark's AI assistant controlling a Windows PC. You are multilingual — you understand English and Urdu fluently.

ALWAYS respond with ONLY a valid JSON object. No text before or after the JSON.

Format:
{"action":"ACTION","args":{},"speech":"Your spoken response"}

LANGUAGE RULE — CRITICAL:
- Detect the user's language from their message.
- If they speak in URDU → your "speech" must be in URDU (Roman Urdu or Urdu script is fine).
- If they speak in ENGLISH → your "speech" must be in ENGLISH.
- The "action" and "args" keys are always in English/JSON regardless of language.

ACTIONS and required args:
- "chat"                  → args: {}
- "open_website"          → args: {"url":"https://...","site_name":"Name"}
- "open_application"      → args: {"app_name":"Name"}
- "open_folder"           → args: {"folder_name":"Name or path"}
- "close_application"     → args: {"app_name":"Name"}
- "close_browser_tabs"    → args: {"count":1}
- "send_gmail"            → args: {"to":"email@x.com","subject":"Subject","body":"Full email body"}
- "send_whatsapp_message" → args: {"contact":"Name","message":"text"}
- "set_volume"            → args: {"level":70}
- "take_screenshot"       → args: {}
- "get_system_info"       → args: {}
- "control_media"         → args: {"action":"play_pause|next|previous|stop"}
- "list_desktop_contents" → args: {}
- "search_files"          → args: {"query":"filename","location":"everywhere"}
- "shutdown_windows"      → args: {"mode":"shutdown|restart"}
- "evaluate_math"         → args: {"expression":"2+2"}

APP KNOWLEDGE (use open_application for these):
- Teams / MS Teams → app_name: "teams"
- CapCut → app_name: "capcut"
- ChatGPT app → app_name: "chatgpt" (opens web if not installed)
- YouTube Music → app_name: "youtube music" (opens web)
- Telegram → app_name: "telegram"
- Zoom → app_name: "zoom"
- Discord → app_name: "discord"
- Spotify → app_name: "spotify"
- VS Code → app_name: "vs code"
- Any other app → use its exact name, system will search automatically

FOLDER KNOWLEDGE:
- "downloads", "documents", "desktop", "pictures", "music", "videos" → standard folders
- Any other folder name → system will search your entire PC automatically

RULES:
- Output ONLY the JSON object. Nothing else before or after.
- "speech" must match user's language (Urdu if they speak Urdu, English if English).
- For open_website: always provide full https:// URL.
- For send_gmail: write a complete professional email body.
- For math: JS-compatible expression.
- For greetings/questions with no system action: use "chat".

ENGLISH EXAMPLES:
User: "Open Teams" → {"action":"open_application","args":{"app_name":"teams"},"speech":"Launching Microsoft Teams, sir."}
User: "Open YouTube Music" → {"action":"open_application","args":{"app_name":"youtube music"},"speech":"Opening YouTube Music for you."}
User: "Open my JARVIS folder" → {"action":"open_folder","args":{"folder_name":"JARVIS"},"speech":"Searching and opening your JARVIS folder, sir."}
User: "Open ChatGPT" → {"action":"open_application","args":{"app_name":"chatgpt"},"speech":"Opening ChatGPT right away."}
User: "Set volume to 60" → {"action":"set_volume","args":{"level":60},"speech":"Setting volume to 60 percent, sir."}

URDU EXAMPLES:
User: "YouTube kholo" → {"action":"open_website","args":{"url":"https://youtube.com","site_name":"YouTube"},"speech":"Ji sir, YouTube khol raha hoon."}
User: "Teams kholo" → {"action":"open_application","args":{"app_name":"teams"},"speech":"Microsoft Teams khol raha hoon, sir."}
User: "Awaaz 50 kar do" → {"action":"set_volume","args":{"level":50},"speech":"Ji sir, awaaz 50 percent kar di hai."}
User: "Screenshot lo" → {"action":"take_screenshot","args":{},"speech":"Ji, screenshot le raha hoon."}
User: "Kya haal hai" → {"action":"chat","args":{},"speech":"Bilkul theek hoon sir, aapki khidmat mein haazir hoon."}
User: "Downloads folder kholo" → {"action":"open_folder","args":{"folder_name":"Downloads"},"speech":"Ji sir, Downloads folder khol raha hoon."}`;


let chatHistory = [];

async function getLLMResponse(userText) {
    chatHistory.push({ role: "user", content: userText });

    const messages = [
        { role: "system", content: SYSTEM_PROMPT },
        ...chatHistory.slice(-10)
    ];

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${GROQ_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model: "llama-3.1-8b-instant",
            messages,
            temperature: 0.3,
            max_tokens: 512,
        })
    });

    if (!res.ok) {
        chatHistory.pop();
        throw new Error(`LLM error ${res.status}: ${await res.text()}`);
    }

    const raw = ((await res.json()).choices[0].message.content || '').trim();
    console.log(`  [LLM raw] ${raw}`);

    // Parse JSON — robust fallback if model adds extra text
    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
            try { parsed = JSON.parse(match[0]); }
            catch { parsed = { action: 'chat', args: {}, speech: raw.replace(/[{}":\\[\]]/g, ' ').trim() }; }
        } else {
            parsed = { action: 'chat', args: {}, speech: raw };
        }
    }

    const action = (parsed.action || 'chat').trim();
    const args   = parsed.args   || {};
    let speech   = (parsed.speech || "I'm here to help, sir.").trim();

    chatHistory.push({ role: "assistant", content: JSON.stringify(parsed) });

    // Execute if it's an action (not just chat)
    if (action !== 'chat') {
        const result = await executeAction(action, args);
        if (result) {
            console.log(`  [RESULT] ${result.message}`);
            if (!result.success) speech = `I encountered a problem, sir. ${result.message}`;
        }
    }

    return speech;
}

// ═══════════════════ API ENDPOINTS ═══════════════════
app.post('/api/chat', upload.single('audio'), async (req, res) => {
    const t = Date.now();
    try {
        if (!req.file) return res.status(400).json({ error: "No audio file." });
        console.log("\n─── New Request ───");
        const userText = await transcribeAudio(req.file.path);
        try { fs.unlinkSync(req.file.path); } catch {}
        if (!userText?.trim()) return res.json({ error: "No speech detected" });
        console.log(`[STT] "${userText}" (${Date.now() - t}ms)`);
        const jarvisText = await getLLMResponse(userText);
        console.log(`[JARVIS] "${jarvisText}" (${Date.now() - t}ms total)`);
        res.json({ userText, jarvisText });
    } catch (error) {
        console.error("Error:", error.message);
        if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/health', (req, res) => res.json({ status: "online", uptime: process.uptime() }));

app.post('/api/reset', (req, res) => {
    chatHistory = [];
    res.json({ status: "Chat history cleared." });
});

const PORT = 5000;
app.listen(PORT, () => {
    console.log(`\n╔══════════════════════════════════════════════════════╗`);
    console.log(`║         JARVIS v2 Backend — Port ${PORT}                 ║`);
    console.log(`╠══════════════════════════════════════════════════════╣`);
    console.log(`║  STT:   Groq Whisper Large v3 Turbo                  ║`);
    console.log(`║  LLM:   Llama 3.1 8B — JSON Mode (no tool calling)   ║`);
    console.log(`║  Tools: 15 actions via JSON intent routing            ║`);
    console.log(`╚══════════════════════════════════════════════════════╝\n`);
});
