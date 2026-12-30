import Papa from 'papaparse'
import config from './config.js'
import { uid, localDay, repoLink, safeURL } from './data.js'
export const empty = { projects: [], tasks: [], costs: [], prompts: [] }
export function validate(d) {
  return (
    d &&
    Object.keys(empty).every(
      (k) => Array.isArray(d[k]) && d[k].every((x) => x && typeof x.id === 'string'),
    ) &&
    d.projects.every(
      (p) =>
        typeof p.title === 'string' &&
        typeof p.repo === 'string' &&
        typeof p.summary === 'string' &&
        typeof p.url === 'string' &&
        typeof p.stack === 'string' &&
        (!p.port || Number.isInteger(p.port)),
    ) &&
    d.tasks.every(
      (t) =>
        typeof t.title === 'string' &&
        typeof t.done === 'boolean' &&
        d.projects.some((p) => p.id === t.pid) &&
        (!t.due || (typeof t.due === 'string' && Number.isFinite(Date.parse(t.due)))) &&
        (!t.issue || typeof t.issue === 'string'),
    ) &&
    d.costs.every(
      (c) =>
        Number.isFinite(c.amount) &&
        typeof c.day === 'string' &&
        Number.isFinite(Date.parse(c.day)) &&
        d.projects.some((p) => p.id === c.pid),
    ) &&
    d.prompts.every((t) => typeof t.body === 'string')
  )
}
export const suite = config.apps.map(([n, t], i) => ({
  id: n,
  title: t,
  repo: 'YutoSekiguchi/' + n,
  url: 'https://yutosekiguchi.github.io/' + n + '/',
  stack: 'React, Vite',
  port: 5351 + i,
  summary: [
    '研究・締切・査読の管理',
    '原稿と文献の比較',
    '提出と修正の分析',
    '発表と質疑応答の練習',
    '原稿と資料の照合',
    '開発プロジェクトの整理',
  ][i],
  star: i < 2,
  state: '公開中',
  budget: 0,
}))
export const demo = {
  projects: suite,
  tasks: [
    {
      id: 't1',
      pid: suite[0].id,
      title: 'モバイルで週の予定を確認する',
      done: false,
      priority: '高',
      due: localDay(1),
    },
    {
      id: 't2',
      pid: suite[1].id,
      title: '文献タグを整理する',
      done: false,
      priority: '中',
      due: localDay(4),
    },
  ],
  costs: [480, 710, 350, 530, 210, 280].map((amount, i) => ({
    id: i ? 'example-' + i : 'fee',
    pid: suite[0].id,
    day: i ? offsetMonth(localDay().slice(0, 7), -i) + '-15' : localDay(),
    service: '架空のAPI利用例',
    amount,
  })),
  prompts: [],
}
export function normalizeRepo(s) {
  const name = s
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/$/, '')
    .replace(/\.git$/i, '')
  return repoLink(name) ? name : ''
}
export function summarize(projects) {
  const counts = new Map()
  for (const p of projects) if (p.port) counts.set(p.port, (counts.get(p.port) || 0) + 1)
  return new Set(
    Array.from(counts)
      .filter(([, n]) => n > 1)
      .map(([p]) => p),
  )
}
export function prompt(p, tasks, goal) {
  return [
    '対象プロジェクト　' + p.title,
    p.repo ? 'リポジトリ　' + repoLink(p.repo) : '',
    p.stack ? '構成　' + p.stack : '',
    '目的',
    goal.trim(),
    '現在の状況',
    p.summary || '未記入',
    tasks.length ? '関連する未完了タスク' : '',
    ...tasks.map((t) => '・' + t.title + (t.issue ? '　' + t.issue : '')),
    '完了条件',
    '既存データを維持し、変更箇所と実行したテスト、未検証の点を報告してください。',
  ]
    .filter(Boolean)
    .join('\n')
}
export const costExample = Papa.unparse([
  ['project', 'date', 'service', 'amount_jpy'],
  ['Research OS', localDay(), 'API Example', 1200],
])
export function costsFromCSV(text, projects) {
  const rows = Papa.parse(text.trim(), { header: true, skipEmptyLines: 'greedy' })
  if (rows.errors.length || !rows.data.length) throw Error('CSVの形式を確認してください。')
  return rows.data.map((r, i) => {
    const list = projects.filter((p) => p.title === r.project || p.id === r.project)
    const a = Number(r.amount_jpy)
    if (
      list.length !== 1 ||
      !r.date?.match(/^\d{4}-\d\d-\d\d$/) ||
      !Number.isFinite(Date.parse(r.date)) ||
      new Date(r.date).toISOString().slice(0, 10) !== r.date ||
      !r.amount_jpy?.trim() ||
      !Number.isFinite(a) ||
      !r.service?.trim()
    )
      throw Error(
        i +
          1 +
          '件目の項目が不正です。登録済みのプロジェクト名、日付、サービス名、円の金額を確認してください。',
      )
    return { id: uid(), pid: list[0].id, day: r.date, service: r.service, amount: a }
  })
}
export const money = (n) =>
  new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 2,
  }).format(n)
export const monthTotal = (costs, month, pid) =>
  costs
    .filter((c) => (!pid || c.pid === pid) && c.day.slice(0, 7) === month)
    .reduce((s, c) => s + c.amount, 0)
export async function github(repo) {
  if (!normalizeRepo(repo)) throw Error('GitHubのリポジトリを設定してください。')
  const resp = await fetch('https://api.github.com/repos/' + normalizeRepo(repo), {
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
    referrerPolicy: 'no-referrer',
  })
  if (!resp.ok)
    throw Error(
      resp.status === 403 || resp.status === 429
        ? 'GitHubの取得上限に達しました。しばらく後にお試しください。'
        : '公開リポジトリが見つかりません。',
    )
  const row = await resp.json()
  return {
    branch: row.default_branch,
    pushed: row.pushed_at,
    issues: row.open_issues_count,
    stars: row.stargazers_count,
    at: Date.now(),
    archived: row.archived,
  }
}
export async function ping(url) {
  const u = new URL(safeURL(url))
  if (u.protocol !== 'https:' && u.hostname !== '127.0.0.1' && u.hostname !== 'localhost')
    throw Error('HTTPSの公開先を指定してください。')
  try {
    const t = performance.now(),
      r = await fetch(u.href, {
        method: 'HEAD',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: AbortSignal.timeout(9000),
      })
    return { status: r.status, ok: r.ok, ms: Math.round(performance.now() - t), at: Date.now() }
  } catch {
    return { status: null, ok: null, at: Date.now() }
  }
}

async function listPublic(endpoint) {
  let response
  try {
    response = await fetch('https://api.github.com/' + endpoint, {
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
      referrerPolicy: 'no-referrer',
    })
  } catch {
    throw Error('GitHubに接続できません。通信を確認して再試行してください。')
  }
  if (!response.ok)
    throw Error(
      [403, 429].includes(response.status)
        ? '取得上限に達しました。時間をおいてお試しください。'
        : '公開情報を取得できません。ユーザー名や公開設定をご確認ください。',
    )
  const rows = await response.json()
  if (!Array.isArray(rows)) throw Error('公開情報を取得できませんでした。')
  return rows
}
export async function publicProjects(owner) {
  const name = owner
    .trim()
    .replace(/^@/, '')
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/$/, '')
  if (!/^[a-z\d][a-z\d-]{0,38}$/i.test(name)) throw Error('GitHubユーザー名を入力してください。')
  return listPublic('users/' + name + '/repos?type=owner&sort=pushed&per_page=100')
}
export function chooseProjects(rows, registered) {
  const names = new Set(registered.map((x) => x.title.toLowerCase()))
  const repos = new Set(registered.map((x) => x.repo.toLowerCase()))
  return rows.flatMap((row) => {
    const repo = normalizeRepo(row.full_name || '')
    if (!repo || row.private || repos.has(repo.toLowerCase())) return []
    repos.add(repo.toLowerCase())
    const preset = suite.find((x) => x.repo.toLowerCase() === repo.toLowerCase())
    const homepage = safeURL(row.homepage || '')
    const url = homepage.startsWith('https://') ? homepage : preset?.url || ''
    let title = preset?.title || repo.split('/')[1]
    if (names.has(title.toLowerCase())) title = repo
    while (names.has(title.toLowerCase())) title += ' (GitHub)'
    names.add(title.toLowerCase())
    return [
      {
        id: uid(),
        repo,
        title,
        url,
        summary: String(row.description || preset?.summary || ''),
        port: preset?.port || 0,
        stack: row.language || preset?.stack || '',
        budget: 0,
        star: false,
        state: row.archived ? '休止中' : url ? '公開中' : '開発中',
        gh: {
          branch: row.default_branch || '',
          pushed: row.pushed_at || row.created_at,
          issues: row.open_issues_count || 0,
          stars: row.stargazers_count || 0,
          at: Date.now(),
          archived: !!row.archived,
        },
      },
    ]
  })
}
export async function publicIssues(repo) {
  const name = normalizeRepo(repo)
  if (!name) throw Error('GitHubの公開リポジトリを選択してください。')
  return listPublic('repos/' + name + '/issues?state=open&sort=updated&per_page=100')
}
export function chooseIssues(rows, project, tasks) {
  const links = new Set(tasks.map((t) => t.issue).filter(Boolean))
  const base = repoLink(project.repo)
  if (!base) return []
  return rows.flatMap((row) => {
    const url = base + '/issues/' + row.number
    if (
      !row.title ||
      !Number.isSafeInteger(row.number) ||
      row.number < 1 ||
      row.pull_request ||
      row.state !== 'open' ||
      links.has(url)
    )
      return []
    links.add(url)
    return [
      {
        id: uid(),
        pid: project.id,
        title: '#' + row.number + '　' + row.title,
        done: false,
        priority: '中',
        due: '',
        issue: url,
      },
    ]
  })
}

export function costPreview(rows, existing) {
  const signature = (c) => JSON.stringify([c.pid, c.day, String(c.service).trim(), c.amount])
  const seen = new Set(existing.map(signature))
  const fresh = [],
    duplicates = []
  for (const r of rows) {
    const k = signature(r)
    if (seen.has(k)) duplicates.push(r)
    else fresh.push(r)
    seen.add(k)
  }
  return { fresh, duplicates }
}

export function offsetMonth(month, delta) {
  const [year, number] = month.split('-').map(Number)
  const m = year * 12 + number - 1 + delta
  if (!Number.isInteger(m) || m < 12 || m > 119999) return null
  return String(Math.floor(m / 12)).padStart(4, '0') + '-' + String((m % 12) + 1).padStart(2, '0')
}
export function costSeries(costs, month, pid, today = localDay().slice(0, 7)) {
  const last = month <= today && month > offsetMonth(today, -6) ? today : month
  const rows = Array.from({ length: 6 }, (_, n) => offsetMonth(last, n - 5))
    .filter(Boolean)
    .map((id) => ({ id, count: 0, total: 0 }))
  const group = new Map(rows.map((row) => [row.id, row]))
  for (const c of costs) {
    if (pid && c.pid !== pid) continue
    const row = group.get(c.day.slice(0, 7))
    if (!row) continue
    row.total += c.amount
    row.count++
  }
  for (const row of rows) row.total = Number(row.total.toFixed(2))
  return rows
}
