/**
 * Generic (non-Minecraft) software installers for ptero-js
 * Supports: Node.js, Python, PocketMine-MP, Lavalink
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const USER_AGENT = 'Pterodactyl-Node/1.15.2 (https://pterodactyl.io)';

export type GenericSoftware =
    | 'nodejs'
    | 'discord-bot'
    | 'python'
    | 'discord-py'
    | 'pocketmine'
    | 'lavalink';

export function isMinecraftSoftware(type: string | null | undefined): boolean {
    const mc = ['paper', 'purpur', 'vanilla', 'fabric', 'forge', 'neoforge', 'spigot', 'folia', 'bungeecord', 'sponge'];
    return mc.includes(String(type || '').toLowerCase());
}

export function isGenericSoftware(type: string | null | undefined): type is GenericSoftware {
    const list: GenericSoftware[] = ['nodejs', 'discord-bot', 'python', 'discord-py', 'pocketmine', 'lavalink'];
    return list.includes(String(type || '').toLowerCase() as GenericSoftware);
}

async function downloadFile(url: string, dest: string, onLog?: (line: string) => void): Promise<void> {
    onLog?.(`Downloading ${url}`);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
    if (!res.ok) throw new Error(`Download failed (${res.status}) from ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    onLog?.(`Saved → ${dest} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

function runCmd(
    cmd: string,
    args: string[],
    cwd: string,
    onLog?: (line: string) => void,
    env: Record<string, string> = {}
): Promise<void> {
    return new Promise((resolve, reject) => {
        const proc = spawn(cmd, args, {
            cwd,
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, ...env },
        });
        const log = (chunk: Buffer) => {
            for (const line of chunk.toString().split(/\r?\n/)) {
                if (line.trim()) onLog?.(line);
            }
        };
        proc.stdout?.on('data', log);
        proc.stderr?.on('data', log);
        proc.on('error', reject);
        proc.on('close', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
        });
    });
}

// ───────────────────── Node.js / Discord Bot (Node) ─────────────────────

async function installNodejs(
    serverDir: string,
    envMap: Record<string, string>,
    onLog?: (line: string) => void
): Promise<void> {
    const mainFile = envMap.MAIN_FILE || 'index.js';
    const mainPath = path.join(serverDir, mainFile);

    if (!fs.existsSync(mainPath)) {
        onLog?.(`Creating starter ${mainFile}...`);
        const isDiscord = Boolean(envMap.BOT_TOKEN !== undefined);
        const starter = isDiscord
            ? `// Discord Bot starter – replace with your own code
console.log('Discord bot starting...');
console.log('Set BOT_TOKEN in the Startup variables and upload your bot files.');
// Example with discord.js:
// const { Client, GatewayIntentBits } = require('discord.js');
// const client = new Client({ intents: [GatewayIntentBits.Guilds] });
// client.once('ready', () => console.log('Logged in as', client.user.tag));
// client.login(process.env.BOT_TOKEN);
setInterval(() => {}, 1000); // keep process alive
`
            : `// Node.js starter
console.log('Node.js server is running!');
console.log('Upload your files and set MAIN_FILE in Startup variables.');
const http = require('http');
const port = process.env.SERVER_PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Hello from ptero-js Node.js egg\\n');
}).listen(port, '0.0.0.0', () => console.log('Listening on', port));
`;
        fs.writeFileSync(mainPath, starter);
    }

    const pkgPath = path.join(serverDir, 'package.json');
    if (!fs.existsSync(pkgPath)) {
        fs.writeFileSync(
            pkgPath,
            JSON.stringify(
                {
                    name: 'ptero-node-app',
                    version: '1.0.0',
                    main: mainFile,
                    scripts: { start: `node ${mainFile}` },
                },
                null,
                2
            )
        );
    }

    if (fs.existsSync(pkgPath)) {
        onLog?.('Running npm install...');
        try {
            await runCmd('npm', ['install', '--omit=dev'], serverDir, onLog);
            onLog?.('npm install completed.');
        } catch (e) {
            onLog?.(`npm install warning: ${(e as Error).message} (continuing)`);
        }
    }
}

// ───────────────────── Python / Discord Bot (Python) ─────────────────────

async function installPython(
    serverDir: string,
    envMap: Record<string, string>,
    onLog?: (line: string) => void
): Promise<void> {
    const mainFile = envMap.MAIN_FILE || 'main.py';
    const mainPath = path.join(serverDir, mainFile);

    if (!fs.existsSync(mainPath)) {
        onLog?.(`Creating starter ${mainFile}...`);
        const isDiscord = Boolean(envMap.BOT_TOKEN !== undefined);
        const starter = isDiscord
            ? `# Discord bot starter – replace with your own code
import os
print("Discord bot starting...")
print("Set BOT_TOKEN in Startup variables and upload your bot files.")
# Example with discord.py:
# import discord
# client = discord.Client(intents=discord.Intents.default())
# @client.event
# async def on_ready():
#     print(f"Logged in as {client.user}")
# client.run(os.environ["BOT_TOKEN"])
import time
while True:
    time.sleep(60)
`
            : `# Python starter
print("Python server is running!")
print("Upload your files and set MAIN_FILE in Startup variables.")
import time
while True:
    time.sleep(60)
`;
        fs.writeFileSync(mainPath, starter);
    }

    const reqFile = envMap.REQUIREMENTS_FILE || 'requirements.txt';
    const reqPath = path.join(serverDir, reqFile);
    if (fs.existsSync(reqPath)) {
        onLog?.(`Running pip install -r ${reqFile}...`);
        try {
            await runCmd('pip', ['install', '-r', reqFile, '--upgrade'], serverDir, onLog);
            onLog?.('pip install completed.');
        } catch (e) {
            onLog?.(`pip install warning: ${(e as Error).message} (continuing)`);
        }
    } else {
        onLog?.('No requirements.txt found – skipping pip install.');
    }
}

// ───────────────────── PocketMine-MP ─────────────────────

function findBundledPhp(serverDir: string): string | null {
    const candidates = [
        path.join(serverDir, 'bin', 'php7', 'bin', 'php'),
        path.join(serverDir, 'bin', 'php', 'bin', 'php'),
        path.join(serverDir, 'bin', 'php8', 'bin', 'php'),
        path.join(serverDir, 'bin', 'bin', 'php'),
    ];
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    const binRoot = path.join(serverDir, 'bin');
    if (fs.existsSync(binRoot)) {
        try {
            const walk = (dir: string): string | null => {
                for (const name of fs.readdirSync(dir)) {
                    const full = path.join(dir, name);
                    let st: fs.Stats;
                    try {
                        st = fs.statSync(full);
                    } catch {
                        continue;
                    }
                    if (st.isDirectory()) {
                        const found = walk(full);
                        if (found) return found;
                    } else if (name === 'php' || name === 'php.exe') {
                        return full;
                    }
                }
                return null;
            };
            return walk(binRoot);
        } catch {
            return null;
        }
    }
    return null;
}

async function installPocketMine(
    serverDir: string,
    envMap: Record<string, string>,
    onLog?: (line: string) => void
): Promise<void> {
    const pharName = envMap.SERVER_PHAR || 'PocketMine-MP.phar';
    const pharPath = path.join(serverDir, pharName);

    // 1) Official PMMP PHP binary (system PHP lacks required extensions)
    let bundledPhp = findBundledPhp(serverDir);
    if (!bundledPhp) {
        onLog?.('Downloading official PocketMine PHP binary (Linux x86_64, PM5 / PHP 8.2)...');
        const phpTarUrl =
            envMap.PMMP_PHP_URL ||
            'https://github.com/pmmp/PHP-Binaries/releases/download/pm5-php-8.2-latest/PHP-8.2-Linux-x86_64-PM5.tar.gz';

        const tarPath = path.join(serverDir, 'php-binaries.tar.gz');
        try {
            await downloadFile(phpTarUrl, tarPath, onLog);
        } catch (e) {
            const fallback =
                'https://github.com/axolotl-pm/PHP-Binaries/releases/download/pm5-php-8.2-latest/PHP-8.2-Linux-x86_64-PM5.tar.gz';
            onLog?.(`Primary PHP download failed (${(e as Error).message}), trying fallback...`);
            await downloadFile(fallback, tarPath, onLog);
        }

        onLog?.('Extracting PHP binary into ./bin ...');
        await runCmd('tar', ['-xzf', tarPath, '-C', serverDir], serverDir, onLog);
        try {
            fs.unlinkSync(tarPath);
        } catch {
            // ignore
        }

        bundledPhp = findBundledPhp(serverDir);
        if (!bundledPhp) {
            throw new Error(
                'PHP binary extracted but could not locate bin/**/php. Host must be Linux x86_64.'
            );
        }
        try {
            fs.chmodSync(bundledPhp, 0o755);
        } catch {
            // ignore
        }
        onLog?.(`Bundled PHP ready: ${bundledPhp}`);
    } else {
        onLog?.(`Using existing bundled PHP: ${bundledPhp}`);
    }

    // 2) PocketMine-MP.phar
    if (!fs.existsSync(pharPath)) {
        onLog?.('Fetching latest PocketMine-MP.phar...');
        const apiRes = await fetch('https://api.github.com/repos/pmmp/PocketMine-MP/releases/latest', {
            headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' },
        });
        if (!apiRes.ok) throw new Error(`GitHub API error ${apiRes.status}`);
        const release = (await apiRes.json()) as {
            assets: Array<{ name: string; browser_download_url: string }>;
        };

        const asset =
            release.assets.find((a) => a.name === 'PocketMine-MP.phar') ||
            release.assets.find((a) => a.name.endsWith('.phar'));

        if (!asset) throw new Error('Could not find PocketMine-MP.phar in latest release');
        await downloadFile(asset.browser_download_url, pharPath, onLog);
    } else {
        onLog?.(`${pharName} already exists – skipping phar download.`);
    }

    // 3) Minimal server.properties for Bedrock
    const propsPath = path.join(serverDir, 'server.properties');
    if (!fs.existsSync(propsPath)) {
        const port = envMap.SERVER_PORT || '19132';
        fs.writeFileSync(
            propsPath,
            [
                `server-port=${port}`,
                `server-portv6=${port}`,
                'motd=PocketMine-MP Server',
                'max-players=20',
                'gamemode=0',
                'difficulty=1',
                'online-mode=true',
                '',
            ].join('\n')
        );
        onLog?.('Created default server.properties');
    }

    onLog?.('PocketMine-MP installation complete (bundled PHP + phar).');
}

// ───────────────────── Lavalink ─────────────────────

async function installLavalink(
    serverDir: string,
    envMap: Record<string, string>,
    onLog?: (line: string) => void
): Promise<void> {
    const jarName = envMap.SERVER_JARFILE || 'Lavalink.jar';
    const jarPath = path.join(serverDir, jarName);

    if (!fs.existsSync(jarPath)) {
        onLog?.('Fetching latest Lavalink release...');
        const apiRes = await fetch('https://api.github.com/repos/lavalink-devs/Lavalink/releases/latest', {
            headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' },
        });
        if (!apiRes.ok) throw new Error(`GitHub API error ${apiRes.status}`);
        const release = (await apiRes.json()) as { assets: Array<{ name: string; browser_download_url: string }> };

        const asset =
            release.assets.find((a) => a.name === 'Lavalink.jar') ||
            release.assets.find((a) => a.name.endsWith('.jar'));

        if (!asset) throw new Error('Could not find Lavalink.jar in latest release');
        await downloadFile(asset.browser_download_url, jarPath, onLog);
    } else {
        onLog?.(`${jarName} already exists – skipping download.`);
    }

    // Default application.yml
    const ymlPath = path.join(serverDir, 'application.yml');
    if (!fs.existsSync(ymlPath)) {
        const password = envMap.LAVALINK_PASSWORD || 'youshallnotpass';
        const port = envMap.SERVER_PORT || '2333';
        fs.writeFileSync(
            ymlPath,
            `server: # REST and WS server
  port: ${port}
  address: 0.0.0.0
lavalink:
  server:
    password: "${password}"
    sources:
      youtube: true
      bandcamp: true
      soundcloud: true
      twitch: true
      vimeo: true
      http: true
      local: false
    bufferDurationMs: 400
    youtubePlaylistLoadLimit: 6
    playerUpdateInterval: 5
    youtubeSearchEnabled: true
    soundcloudSearchEnabled: true
metrics:
  prometheus:
    enabled: false
    endpoint: /metrics
sentry:
  dsn: ""
  environment: ""
logging:
  file:
    path: ./logs/
  level:
    root: INFO
    lavalink: INFO
`
        );
        onLog?.('Created default application.yml');
    }

    onLog?.('Lavalink installation complete.');
}

// ───────────────────── Public entry ─────────────────────

export async function installGenericSoftware(opts: {
    software: GenericSoftware;
    serverDir: string;
    envMap: Record<string, string>;
    onLog?: (line: string) => void;
}): Promise<void> {
    const { software, serverDir, envMap, onLog } = opts;
    fs.mkdirSync(serverDir, { recursive: true });

    switch (software) {
        case 'nodejs':
        case 'discord-bot':
            await installNodejs(serverDir, envMap, onLog);
            break;
        case 'python':
        case 'discord-py':
            await installPython(serverDir, envMap, onLog);
            break;
        case 'pocketmine':
            await installPocketMine(serverDir, envMap, onLog);
            break;
        case 'lavalink':
            await installLavalink(serverDir, envMap, onLog);
            break;
        default:
            onLog?.(`No installer for software type: ${software} – skipping auto-install.`);
    }
}

/**
 * Build the command + args to start a non-Minecraft server.
 * Returns null if the software type should still use the Java path.
 */
export function buildGenericStartCommand(
    softwareType: string,
    envMap: Record<string, string>,
    serverDir: string
): { command: string; args: string[] } | null {
    const type = softwareType.toLowerCase();

    if (type === 'nodejs' || type === 'discord-bot') {
        const main = envMap.MAIN_FILE || 'index.js';
        const extra = (envMap.NODE_ARGS || '').trim();
        const args = extra ? [...extra.split(/\s+/).filter(Boolean), main] : [main];
        return { command: 'node', args };
    }

    if (type === 'python' || type === 'discord-py') {
        const main = envMap.MAIN_FILE || 'main.py';
        const extra = (envMap.PY_ARGS || '').trim();
        const args = extra ? [...extra.split(/\s+/).filter(Boolean), main] : [main];
        return { command: 'python3', args };
    }

    if (type === 'pocketmine') {
        const phar = envMap.SERVER_PHAR || 'PocketMine-MP.phar';
        const php = findBundledPhp(serverDir) || 'php';
        return { command: php, args: [phar, '--no-wizard', '--settings.language=eng'] };
    }

    if (type === 'lavalink') {
        // Lavalink is still Java – return null so caller uses Java path with the jar
        return null;
    }

    return null;
}
