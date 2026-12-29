// Loopback-only dashboard. Only explicitly registered, already-built sites can be served.
import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import cfg from './src/config.js'
const exec = promisify(execFile),
  host = '127.0.0.1'
const here = path.dirname(fileURLToPath(import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
}
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}
function file(site, req, res, port, tool = false) {
  if (req.headers.host !== host + ':' + port) return json(res, 403, { error: 'Host mismatch' })
  if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Read only' })
  try {
    const input =
      decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).slice(1) || 'index.html'
    if (input.split('/').some((x) => x.startsWith('.'))) throw Error()
    const p = fs.realpathSync(path.resolve(site, input))
    const type = types[path.extname(p)]
    if (type === 'application/zip' && !/^pdf-(?:cmaps|images|fonts)\.zip$/.test(input)) throw Error()
    if (type === 'text/plain; charset=utf-8' && input !== 'THIRD_PARTY_NOTICES.txt') throw Error()
    if (!p.startsWith(site + path.sep) || !type || !fs.statSync(p).isFile()) throw Error()
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (req.method === 'HEAD') return res.end()
    if (tool && p === path.join(site, 'index.html')) {
      return res.end(
        fs
          .readFileSync(p, 'utf8')
          .replace('<head>', '<head><meta name="project-dock-local" content="v1">'),
      )
    }
    fs.createReadStream(p)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    return json(res, 404, { error: 'Not found' })
  }
}
export function scan(args = [], base = here) {
  const targets = []
  const log = (dir, port, title) => {
    if (!Number.isInteger(port) || port < 1024 || port > 65535 || targets.some((x) => x.port === port))
      throw Error('Use a distinct port in 1024–65535.')
    const abs = fs.realpathSync(dir),
      folder = path.join(abs, 'docs')
    const exists = fs.existsSync(path.join(folder, 'index.html')) && fs.realpathSync(folder) === folder
    targets.push({
      id: String(targets.length),
      title: title || path.basename(abs),
      root: abs,
      site: exists ? folder : null,
      port,
      server: null,
    })
  }
  for (const [i, [name, title]] of cfg.apps.entries()) {
    const dir = name === cfg.name ? base : path.resolve(base, '..', name)
    if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) continue
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
      if (pkg.name === name) log(dir, 5351 + i, title)
    } catch {}
  }
  for (const item of args) {
    const sep = item.lastIndexOf('=')
    if (sep < 1) throw Error('Additional project format: /path/to/repo=port')
    log(item.slice(0, sep), Number(item.slice(sep + 1)))
  }
  return targets
}
function portFree(port) {
  return new Promise((ok) => {
    const probe = net.createServer()
    probe.once('error', () => ok(false))
    probe.listen(port, host, () => probe.close(() => ok(true)))
  })
}
async function status(x) {
  const clean = {
    id: x.id,
    title: x.title,
    port: x.port,
    running: !!x.server?.listening,
    site: !!x.site,
  }
  clean.free = clean.running ? false : await portFree(x.port)
  if (!fs.existsSync(path.join(x.root, '.git'))) return clean
  const git = async (args) =>
    (
      await exec(
        'git',
        [
          '--no-optional-locks',
          '-c',
          'color.ui=never',
          '-c',
          'core.fsmonitor=false',
          '-c',
          'core.untrackedCache=false',
          ...args,
        ],
        {
          cwd: x.root,
          timeout: 5000,
          maxBuffer: 2000000,
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        },
      )
    ).stdout.trimEnd()
  try {
    const data = (
      await git([
        'status',
        '--porcelain=v1',
        '--branch',
        '--untracked-files=normal',
        '--ignore-submodules=all',
      ])
    ).split('\n')
    const branch = data.shift()
    clean.branch = branch.slice(3).split('...')[0]
    if (branch.includes('...')) {
      clean.ahead = Number(branch.match(/ahead (\d+)/)?.[1] || 0)
      clean.behind = Number(branch.match(/behind (\d+)/)?.[1] || 0)
    }
    clean.changed = data.filter(Boolean).length
    clean.revision = await git(['log', '-1', '--format=%h'])
    clean.at = await git(['log', '-1', '--format=%cI'])
    clean.subject = (await git(['log', '-1', '--format=%s'])).slice(0, 200)
  } catch {
    clean.gitError = true
  }
  return clean
}
const listen = (s, port) =>
  new Promise((yes, no) => {
    s.once('error', no)
    s.listen(port, host, () => {
      s.off('error', no)
      yes()
    })
  })
const close = (s) =>
  new Promise((ok) => {
    if (!s?.listening) return ok()
    s.close(ok)
    s.closeAllConnections?.()
  })
export async function launch(entries, port = 5370) {
  const parent = fs.realpathSync(path.join(here, 'docs'))
  const server = createServer(async (req, res) => {
    res.setHeader('X-Frame-Options', 'DENY')
    if (req.headers.host !== host + ':' + port) return json(res, 403, { error: 'Host mismatch' })
    if (!req.url.startsWith('/local/')) return file(parent, req, res, port, true)
    if (
      req.method !== 'POST' ||
      req.headers.origin !== 'http://' + host + ':' + port ||
      req.headers['x-dock-request'] !== 'local-v1'
    )
      return json(res, 403, { error: 'This action is local only.' })
    try {
      if (req.url === '/local/list') return json(res, 200, await Promise.all(entries.map(status)))
      const match = req.url.match(/^\/local\/(start|stop)\/([0-9]+)$/)
      const x = entries.find((t) => t.id === match?.[2])
      if (!x?.site) return json(res, 404, { error: '登録された配信先がありません。' })
      if (x.busy) return json(res, 409, { error: '操作中です。' })
      x.busy = true
      try {
        if (match[1] === 'start' && !x.server?.listening) {
          const child = createServer((req, res) => file(x.site, req, res, x.port))
          await listen(child, x.port)
          x.server = child
        }
        if (match[1] === 'stop') {
          await close(x.server)
          x.server = null
        }
        json(res, 200, await status(x))
      } finally {
        x.busy = false
      }
    } catch (e) {
      json(res, 409, {
        error: e.code === 'EADDRINUSE' ? 'ポートは他のサービスが使用中です。' : '処理できませんでした。',
      })
    }
  })
  await listen(server, port)
  return async () => {
    await close(server)
    await Promise.all(entries.map((x) => close(x.server)))
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const port = Number(process.env.DOCK_PORT || 5370)
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid port')
    const args = process.argv.slice(2)
    const entries = scan(args.filter((x) => x !== '--open'))
    if (entries.some((x) => x.port === port))
      throw Error('DOCK_PORT must be distinct from the preview ports.')
    const stop = await launch(entries, port)
    const url = 'http://' + host + ':' + port + '/'
    console.log('Project Dock → ' + url)
    console.log('サーバーを終了するには、この画面で Ctrl+C を押してください。')
    if (args.includes('--open') && process.platform === 'darwin')
      execFile('/usr/bin/open', [url], (err) => {
        if (err) console.log('ブラウザで上記のURLを開いてください。')
      })
    for (const signal of ['SIGINT', 'SIGTERM'])
      process.once(signal, () => stop().then(() => process.exit(0)))
  } catch (e) {
    console.error(
      e.code === 'EADDRINUSE'
        ? 'すでに同じポートが使われています。起動済みのProject Dockを確認してください。'
        : e.message,
    )
    process.exitCode = 1
  }
}
