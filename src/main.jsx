import {
  useFinder,
  Boundary,
  Workspace,
  Dialog,
  Btn,
  Tag,
  Link,
  Heading,
  Field,
  Section,
  Blank,
  Switches,
  SearchBox,
  FileBtn,
  Meter,
  useApp,
  form,
  required,
} from './ui'
import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  uid,
  localDay,
  dateText,
  daysLeft,
  safeURL,
  download,
  csv,
  textOf,
  replaceBy,
  repoLink,
} from './data'
import './app.css'
import {
  Boxes,
  SquareTerminal,
  CheckSquare,
  Wallet,
  MessagesSquare,
  Plus,
  Pencil,
  Star,
  Download,
  Trash2,
  RefreshCw,
  GitBranch,
  Github,
  Monitor,
  Copy,
  History,
  ArrowRight,
} from 'lucide-react'
import {
  demo,
  empty,
  validate,
  suite,
  normalizeRepo,
  summarize,
  prompt,
  costsFromCSV,
  costPreview,
  costExample,
  money,
  monthTotal,
  github,
  ping,
} from './model'
import GitHubImport from './importer'
import Local, { local } from './local'
const nav = [
  ['board', 'プロジェクト', Boxes],
  ['local', 'ローカル', SquareTerminal],
  ['tasks', 'タスク', CheckSquare],
  ['budget', '利用料金', Wallet],
  ['codex', '開発依頼', MessagesSquare],
]
const guide = [
  [
    'プロジェクトを登録',
    '名前・公開URL・GitHubの owner/repository ・開発ポートを入力します。ポートの設定が重複している場合に印が付きます。',
  ],
  [
    '最新の状態を確認',
    '「状態を取得」で公開リポジトリの更新と、公開URLが返す応答を確認します。取得できない場合は確認不可と表示します。',
  ],
  [
    'Macでプレビュー',
    'ローカル環境の説明に従い、任意で専用のローカル版を起動できます。公開版からの端末操作はできません。',
  ],
  [
    '作業と料金を記録',
    'タスクや円建て利用額を記録します。未完了タスクをまとめた開発依頼をコピーし、作業メモとして保存できます。',
  ],
]
const privacy =
  '取得操作時に指定したURLやGitHubの公開APIへ接続します。開発依頼を外部へ自動送信しません。'
const labels = {
  projects: 'プロジェクト',
  tasks: 'タスク',
  costs: '利用料金',
}
const phase = ['開発中', '公開中', '保守中', '休止中']
const priority = ['高', '中', '低']
function Charges({ rows, close, add }) {
  const { data } = useApp()
  const [include, setInclude] = useState(() => new Set())
  const [offset, setOffset] = useState(0)
  const { duplicates } = costPreview(rows, data.costs)
  const repeats = new Set(duplicates.map((c) => c.id))
  const adding = rows.filter((c) => !repeats.has(c.id) || include.has(c.id))
  const toggle = (id, checked) =>
    setInclude((prev) => {
      const updated = new Set(prev)
      if (checked) updated.add(id)
      else updated.delete(id)
      return updated
    })
  const project = (id) => data.projects.find((p) => p.id === id)?.title
  const describe = (r) => r.day + ' ・ ' + project(r.pid) + ' ・ ' + r.service + ' ・ ' + money(r.amount)
  return (
    <Dialog
      title="利用料金を確認"
      submit={() => add(adding)}
      disabled={!adding.length}
      save="登録"
      close={close}
    >
      <b role="status">
        {adding.length}件を追加　合計 {money(adding.reduce((sum, r) => sum + r.amount, 0))}
      </b>
      {duplicates.length > 0 && (
        <div className="stack compact notice">
          <b>同じ明細が{duplicates.length}件あります</b>
          <p>
            登録済みか、今回のCSV内でプロジェクト・日付・サービス・金額が一致した行です。別の請求なら追加できます。
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={include.size === duplicates.length}
              onChange={(e) => setInclude(e.target.checked ? new Set(repeats) : new Set())}
            />
            重複候補をすべて追加する
          </label>
          <details>
            <summary>
              1件ずつ選ぶ（{include.size} / {duplicates.length}件）
            </summary>
            <div className="stack compact">
              {duplicates.slice(offset, offset + 15).map((c, index) => (
                <label key={c.id} className="check">
                  <input
                    type="checkbox"
                    checked={include.has(c.id)}
                    onChange={(e) => toggle(c.id, e.target.checked)}
                  />
                  <span>
                    候補{offset + index + 1}　{describe(c)}
                  </span>
                </label>
              ))}
              {duplicates.length > 15 && (
                <div className="between">
                  <Btn variant="small" disabled={!offset} onClick={() => setOffset(offset - 15)}>
                    前へ
                  </Btn>
                  <span>
                    {Math.floor(offset / 15) + 1} / {Math.ceil(duplicates.length / 15)}
                  </span>
                  <Btn
                    variant="small"
                    disabled={offset + 15 >= duplicates.length}
                    onClick={() => setOffset(offset + 15)}
                  >
                    次へ
                  </Btn>
                </div>
              )}
            </div>
          </details>
        </div>
      )}
      {adding.slice(0, 20).map((c) => (
        <p key={c.id}>{describe(c)}</p>
      ))}
      {adding.length > 20 && <small>ほか{adding.length - 20}件</small>}
    </Dialog>
  )
}
function App() {
  const { page, go, data: d, set, notify, fail } = useApp()
  const [modal, setModal] = useState(null),
    [q, setQ] = useState(''),
    [pid, setPid] = useState(''),
    [filter, setFilter] = useState(''),
    [mode, setMode] = useState('未完了'),
    [month, setMonth] = useState(localDay().slice(0, 7)),
    [amounts, setAmounts] = useState(null),
    [goal, setGoal] = useState(''),
    [working, setWorking] = useState([]),
    [batch, setBatch] = useState(null),
    [importKind, setImportKind] = useState(''),
    [pinned, setPinned] = useState(false),
    [layout, setLayout] = useState(() => {
      try {
        return localStorage.getItem('project-dock:layout') === 'short' ? 'short' : 'detail'
      } catch {
        return 'detail'
      }
    }),
    [text, setText] = useState(null)
  const find = (id) => d.projects.find((x) => x.id === id)
  const active = find(pid) || d.projects[0]
  const ports = summarize(d.projects)
  const { k, row } = modal || {}
  const ready = d.projects
    .filter(
      (p) =>
        [p.title, p.summary, p.repo, p.stack].join(' ').toLowerCase().includes(q.toLowerCase()) &&
        (!pinned || p.star) &&
        (!filter || filter === p.state),
    )
    .sort((a, b) => Number(b.star) - Number(a.star))
  useEffect(() => {
    if (pid && !d.projects.some((p) => p.id === pid)) setPid('')
  }, [d.projects, pid])
  function open(k, x = {}) {
    setModal({
      k,
      row: {
        pid: active?.id,
        ...x,
      },
    })
  }
  function submit(fd) {
    const x = form(fd),
      obj = {
        ...row,
        ...x,
        id: row.id || uid(),
      }
    if (k === 'projects') {
      required(obj.title)
      delete obj.pid
      obj.repo = normalizeRepo(x.repo)
      obj.port = Number(x.port)
      obj.budget = Number(x.budget)
      obj.star = fd.has('star')
      if (x.repo && !obj.repo) throw Error('GitHubの owner/repo またはリポジトリURLを指定してください。')
      if (x.url && !safeURL(x.url)) throw Error('公開先にhttpまたはhttpsのURLを入力してください。')
      if (
        !/^https:\/\//i.test(x.url) &&
        x.url &&
        !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(x.url)
      )
        throw Error('公開先はHTTPSにしてください。')
      if (row.repo !== obj.repo) delete obj.gh
      if (row.url !== obj.url) delete obj.health
      if (
        d.projects.some(
          (p) => p.id !== obj.id && (p.title === obj.title || (obj.repo && obj.repo === p.repo)),
        )
      )
        throw Error('同じ名前またはリポジトリが登録済みです。')
    } else if (k === 'tasks') {
      required(obj.title)
      obj.done = fd.has('done')
      if (!obj.done) setMode('未完了')
    } else {
      required(obj.service)
      obj.amount = Number(x.amount)
      setMonth(obj.day.slice(0, 7))
    }
    set({
      ...d,
      [k]: replaceBy(d[k], obj),
    })
    if (k === 'projects') {
      setQ('')
      setPinned(false)
      setFilter('')
    } else if (pid) setPid(obj.pid)
    setModal(null)
    notify('保存しました')
  }
  function remove() {
    if (
      !confirm(
        k === 'projects'
          ? '関連するタスク・利用料金・依頼履歴も削除しますか？GitHubには影響しません。'
          : 'この記録を削除しますか？',
      )
    )
      return
    const obj = {
      ...d,
      [k]: d[k].filter((x) => x.id !== row.id),
    }
    if (k === 'projects')
      for (const key of ['costs', 'tasks', 'prompts'])
        obj[key] = obj[key].filter((x) => x.pid !== row.id)
    set(obj)
    setModal(null)
    notify('削除しました')
  }
  async function refresh(p) {
    setWorking((v) => [...v, p.id])
    const patch = {}
    try {
      if (p.url) patch.health = await ping(p.url)
      if (p.repo) patch.gh = await github(p.repo)
    } catch (e) {
      fail(e)
    } finally {
      set((prev) => ({
        ...prev,
        projects: prev.projects.map((t) =>
          t.id === p.id && t.repo === p.repo && t.url === p.url
            ? {
                ...t,
                ...patch,
              }
            : t,
        ),
      }))
      setWorking((v) => v.filter((x) => x !== p.id))
    }
  }
  const checkable = ready.filter((p) => p.url || p.repo)
  async function checkMany(rows) {
    setBatch(null)
    setWorking(rows.map((p) => p.id))
    const results = new Map()
    let skipped = 0
    const queue = rows.slice()
    async function next() {
      while (queue.length) {
        const p = queue.shift(),
          patch = {}
        try {
          if (p.url) patch.health = await ping(p.url)
          if (p.repo) patch.gh = await github(p.repo)
        } catch {
          skipped++
        }
        results.set(p.id, {
          ...patch,
          repo: p.repo,
          url: p.url,
        })
      }
    }
    try {
      await Promise.all([next(), next(), next()])
      set((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => {
          const patch = results.get(p.id)
          return patch && patch.repo === p.repo && patch.url === p.url
            ? {
                ...p,
                ...patch,
              }
            : p
        }),
      }))
      notify(
        rows.length +
          ' 件を確認しました' +
          (skipped ? '。GitHub未取得 ' + skipped + ' 件（前回値を保持）' : ''),
      )
    } finally {
      setWorking([])
    }
  }
  const choose = (
    <select
      aria-label="プロジェクトで絞り込み"
      value={page === 'codex' ? active?.id : pid}
      onChange={(e) => {
        setPid(e.target.value)
        setText(null)
        setGoal('')
      }}
    >
      {page !== 'codex' && <option value="">全プロジェクト</option>}
      {d.projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title}
        </option>
      ))}
    </select>
  )
  const costInput = (dropOnly = false) => (
    <FileBtn
      dropOnly={dropOnly}
      accept=".csv"
      onFile={async (f) => setAmounts(costsFromCSV(await textOf(f, 4), d.projects))}
    >
      {dropOnly ? '利用料金のCSV' : 'CSV取り込み'}
    </FileBtn>
  )
  const add = (k) => (
    <Btn variant="primary" icon={Plus} onClick={() => open(k)}>
      {labels[k]}を追加
    </Btn>
  )
  const fromGit = (
    <Btn icon={Github} onClick={() => setImportKind('projects')}>
      GitHubから追加
    </Btn>
  )
  const blank = (
    <Section>
      <Blank
        title="プロジェクトを登録しましょう"
        note="手動で登録するか、今回の公開アプリ6件をまとめて追加します。"
      >
        {add('projects')}
        {fromGit}
        <Btn
          onClick={() => {
            set({
              ...d,
              projects: suite.map((x) => ({
                ...x,
                star: false,
              })),
            })
            notify('6つの公開プロジェクトを登録しました')
          }}
        >
          6件をまとめて登録
        </Btn>
      </Blank>
    </Section>
  )
  const fees = d.costs
    .filter((x) => (!pid || x.pid === pid) && x.day.startsWith(month))
    .sort((a, b) => b.day.localeCompare(a.day))
  const tasks = d.tasks
    .filter((x) => (!pid || pid === x.pid) && (mode === 'すべて' || x.done === (mode === '完了')))
    .sort(
      (a, b) =>
        priority.indexOf(a.priority) - priority.indexOf(b.priority) || daysLeft(a.due) - daysLeft(b.due),
    )
  const body = active
    ? (text ??
      prompt(
        active,
        d.tasks.filter((t) => t.pid === active.id && !t.done),
        goal,
      ))
    : ''
  const changeLayout = (value) => {
    setLayout(value)
    try {
      localStorage.setItem('project-dock:layout', value)
    } catch {}
  }
  const shortCard = (p) => {
    const preset = suite.find((x) => x.repo.toLowerCase() === p.repo.toLowerCase())
    const tasks = d.tasks.filter((t) => t.pid === p.id && !t.done).length
    const mark = preset ? (
      <img src={'./suite/' + preset.id + '.svg'} alt="" width="31" height="31" />
    ) : (
      <span className="dock-mark">{p.title.slice(0, 2)}</span>
    )
    const name = (
      <span className="grow">
        <b>{p.title}</b>
        <small>
          {p.health?.status ? 'HTTP ' + p.health.status + ' ・ ' : ''}
          {p.state} ・ 未完了 {tasks}件
        </small>
      </span>
    )
    return (
      <article key={p.id} className="panel compact-app">
        {p.url ? (
          <Link className="open-app" href={p.url}>
            {mark}
            {name}
          </Link>
        ) : (
          <button className="open-app" onClick={() => open('projects', p)}>
            {mark}
            {name}
          </button>
        )}
        {p.repo && (
          <Link className="repo-app" href={repoLink(p.repo)}>
            <Github size={18} />
            <span className="sr-only">{p.title} のGitHub</span>
          </Link>
        )}
        <Btn
          variant="ghost icon"
          icon={Pencil}
          aria-label={p.title + 'を編集'}
          onClick={() => open('projects', p)}
        />
      </article>
    )
  }
  const board = (p) => {
    const openTasks = d.tasks.filter((t) => t.pid === p.id && !t.done)
    const preset = suite.find((r) => r.repo.toLowerCase() === p.repo.toLowerCase())
    const gh = p.gh,
      health = p.health
    return (
      <article key={p.id} className="panel dock-tile">
        <div className="row nowrap">
          {preset ? (
            <img src={'./suite/' + preset.id + '.svg'} width="46" height="46" alt="" />
          ) : (
            <span className="dock-mark">
              {p.title
                .split(/[\s-]+/)
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
          )}
          <div className="grow">
            {p.url ? (
              <Link className="dk-title" href={p.url}>
                {p.title}
              </Link>
            ) : (
              <button className="dk-title" onClick={() => open('projects', p)}>
                {p.title}
              </button>
            )}
            <small>{p.stack || p.state}</small>
          </div>
          <Btn
            variant="ghost icon"
            aria-label={p.title + 'のお気に入り'}
            aria-pressed={p.star}
            onClick={() =>
              set({
                ...d,
                projects: replaceBy(d.projects, {
                  ...p,
                  star: !p.star,
                }),
              })
            }
          >
            <Star size={17} fill={p.star ? 'currentColor' : 'none'} />
          </Btn>
        </div>
        <div className="row tight">
          <Tag>{p.state}</Tag>
          {!!p.port && (
            <Tag tone={ports.has(p.port) ? 'red' : 'gray'}>
              {ports.has(p.port) ? '重複 ' : ''}:{p.port}
            </Tag>
          )}
          <button
            className="tag gray"
            onClick={() => {
              setPid(p.id)
              setMode('未完了')
              go('tasks')
            }}
          >
            未完了 {openTasks.length}件<ArrowRight size={12} />
          </button>
        </div>
        <p className="muted pre">{p.summary || '概要は未登録です'}</p>
        {(gh || health) && (
          <div className="cloud-status">
            {gh && (
              <>
                <div className="row tight">
                  <GitBranch size={15} />
                  <b>{gh.branch}</b>
                  <small>
                    Issue・PR {gh.issues} ／ ★ {gh.stars}
                  </small>
                </div>
                <small>最終プッシュ　{new Date(gh.pushed).toLocaleString('ja-JP')}</small>
                <small>取得　{new Date(gh.at).toLocaleString('ja-JP')}</small>
              </>
            )}
            {health && (
              <div className="row tight">
                <Tag tone={health.ok ? 'green' : health.ok === false ? 'red' : 'gray'}>
                  {health.status
                    ? 'HTTP ' + health.status + ' ・ ' + health.ms + ' ms'
                    : '応答を確認できません'}
                </Tag>
                <small>{new Date(health.at).toLocaleTimeString('ja-JP')}</small>
              </div>
            )}
          </div>
        )}
        <div className="row tight grow">
          {p.url && <Link href={p.url}>公開ページ</Link>}
          {p.repo && (
            <Link href={repoLink(p.repo)}>
              <Github size={14} /> GitHub
            </Link>
          )}
        </div>
        <div className="between project-actions">
          <Btn
            variant="small"
            icon={RefreshCw}
            disabled={(!p.url && !p.repo) || working.includes(p.id)}
            onClick={() => refresh(p)}
          >
            {working.includes(p.id) ? '取得中…' : '状態を取得'}
          </Btn>
          <div className="row tight">
            <Btn
              variant="ghost small"
              onClick={() => {
                setPid(p.id)
                setText(null)
                setGoal('')
                go('codex')
              }}
            >
              依頼文
            </Btn>
            <Btn
              icon={Pencil}
              variant="icon ghost"
              aria-label={p.title + 'を編集'}
              onClick={() => open('projects', p)}
            />
          </div>
        </div>
      </article>
    )
  }
  useFinder(() => [
    ...d.projects.map((r) => ({
      label: r.title,
      text: r.repo + ' ' + r.stack,
      type: '開発',
      action: () => open('projects', r),
    })),
    ...d.tasks.map((t) => ({
      label: t.title,
      type: 'タスク',
      action: () => open('tasks', t),
    })),
    ...d.costs.map((t) => ({
      label: t.service + ' ・ ' + money(t.amount),
      type: '利用料金',
      action: () => open('costs', t),
    })),
  ])
  return (
    <>
      {page === 'local' ? (
        <Local />
      ) : !d.projects.length ? (
        <>
          <Heading title="開発プロジェクト" />
          {blank}
        </>
      ) : null}
      {page === 'board' && !!d.projects.length && (
        <>
          <Heading
            title="開発プロジェクト"
            note={
              d.projects.length +
              ' 件を管理　・　未完了 ' +
              d.tasks.filter((t) => !t.done).length +
              ' 件　・　今月 ' +
              money(monthTotal(d.costs, localDay().slice(0, 7)))
            }
          >
            <Btn icon={Monitor} onClick={() => go('local')}>
              {local ? 'ローカル環境' : 'Macで使う'}
            </Btn>
            {fromGit}
            {add('projects')}
          </Heading>
          <div className="stack">
            <div className="row">
              <SearchBox placeholder="名前・リポジトリ・技術で検索" value={q} set={setQ} />
              <select aria-label="開発状況" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="">すべての状態</option>
                {phase.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <Switches
                label="一覧の表示"
                value={layout}
                set={changeLayout}
                items={[
                  ['detail', '詳細'],
                  ['short', 'コンパクト'],
                ]}
              />
              <Btn icon={Star} aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
                お気に入り
              </Btn>
              {checkable.length > 1 && (
                <Btn
                  icon={RefreshCw}
                  disabled={working.length > 0}
                  onClick={() => setBatch(checkable.slice(0, 12))}
                >
                  {working.length > 1
                    ? 'まとめて取得中…'
                    : (checkable.length > 12 ? '先頭' : '表示中の') +
                      Math.min(checkable.length, 12) +
                      '件を確認'}
                </Btn>
              )}
            </div>
            {ports.size > 0 && (
              <div className="notice amber">
                登録ポートの重複　{[...ports].join(', ')}。同時起動する場合は設定を確認してください。
              </div>
            )}
            {ready.length ? (
              layout === 'short' ? (
                <div className="compact-apps">{ready.map(shortCard)}</div>
              ) : (
                <div className="cards">{ready.map(board)}</div>
              )
            ) : (
              <Blank title="一致するプロジェクトがありません">
                <Btn
                  onClick={() => {
                    setQ('')
                    setPinned(false)
                    setFilter('')
                  }}
                >
                  絞り込みを解除
                </Btn>
              </Blank>
            )}
            <small>
              プロジェクト名から公開先を開けます。「状態を取得」で該当の公開URLとGitHubに問い合わせます。サーバー側の設定で応答を読めない場合があります。ポート番号は登録値です。
            </small>
          </div>
        </>
      )}
      {page === 'tasks' && active && (
        <>
          <Heading title="タスク" note="優先度と締切順で、次に進める開発作業を選びます。">
            {d.projects.some((x) => x.repo) && (
              <Btn icon={Github} onClick={() => setImportKind('tasks')}>
                公開Issueから追加
              </Btn>
            )}
            {add('tasks')}
          </Heading>
          <Section className="stack">
            <div className="between">
              {choose}
              <Switches
                value={mode}
                set={setMode}
                items={['未完了', '完了', 'すべて'].map((s) => [s, s])}
              />
            </div>
            {tasks.length ? (
              <div className="list">
                {tasks.map((t) => (
                  <div className="row nowrap" key={t.id}>
                    <input
                      type="checkbox"
                      aria-label={t.title + 'の完了状態'}
                      checked={t.done}
                      onChange={() =>
                        set({
                          ...d,
                          tasks: replaceBy(d.tasks, {
                            ...t,
                            done: !t.done,
                          }),
                        })
                      }
                    />
                    <div className="grow">
                      <button
                        className={'dk-task ' + (t.done ? 'strike' : '')}
                        onClick={() => open('tasks', t)}
                      >
                        {t.title}
                      </button>
                      <div>
                        <small>
                          {find(t.pid)?.title} ・ {dateText(t.due)}
                        </small>
                        {t.issue && (
                          <Link href={t.issue} className="link task-issue">
                            元のIssue
                          </Link>
                        )}
                      </div>
                    </div>
                    <Tag tone={t.priority === '高' ? 'red' : 'gray'}>{t.priority}</Tag>
                    <Btn
                      icon={Pencil}
                      variant="ghost icon"
                      aria-label="タスクを編集"
                      onClick={() => open('tasks', t)}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <Blank title="対象のタスクはありません" />
            )}
          </Section>
        </>
      )}
      {page === 'budget' && active && (
        <>
          <Heading title="利用料金" note="API・ホスティングなど、記録した金額を円で集計します。">
            {add('costs')}
          </Heading>
          <div className="stack">
            <div className="row">
              {choose}
              <input
                aria-label="表示月"
                type="month"
                style={{
                  width: 'auto',
                }}
                value={month}
                onChange={(e) => {
                  if (e.target.value) setMonth(e.target.value)
                }}
              />
              {costInput()}
              <Btn icon={Download} onClick={() => download('usage-example.csv', '\uFEFF' + costExample)}>
                見本
              </Btn>
              <Btn
                onClick={() =>
                  csv('fees-' + month + '.csv', [
                    ['project', 'date', 'service', 'amount_jpy'],
                    ...fees.map((c) => [find(c.pid)?.title, c.day, c.service, c.amount]),
                  ])
                }
                disabled={!fees.length}
              >
                CSV出力
              </Btn>
            </div>
            <div className="cols">
              <Section
                title={month + ' の記録'}
                actions={<span className="dk-value">{money(monthTotal(fees, month))}</span>}
              >
                <div className="list">
                  {fees.map((c) => (
                    <div className="row nowrap" key={c.id}>
                      <div className="grow">
                        <strong>{c.service}</strong>
                        <p className="muted">
                          {c.day}　{find(c.pid)?.title}
                        </p>
                      </div>
                      <b>{money(c.amount)}</b>
                      <Btn
                        icon={Pencil}
                        variant="icon ghost"
                        aria-label="利用料金を編集"
                        onClick={() => open('costs', c)}
                      />
                    </div>
                  ))}
                  {!fees.length && <Blank title="この月の記録はありません" />}
                </div>
              </Section>
              <Section title="プロジェクト別">
                <div className="list">
                  {d.projects
                    .filter((p) => !pid || p.id === pid)
                    .map((p) => {
                      const total = monthTotal(fees, month, p.id)
                      return (
                        <div key={p.id} className="stack compact">
                          <div className="between">
                            <b>{p.title}</b>
                            <span>{money(total)}</span>
                          </div>
                          {p.budget > 0 ? (
                            <>
                              <Meter label="予算使用" value={total} max={p.budget} />
                              <small className={total > p.budget ? 'red' : ''}>
                                月の予算 {money(p.budget)} ・ {total > p.budget ? '超過' : '残り'}{' '}
                                {money(Math.abs(p.budget - total))}
                              </small>
                            </>
                          ) : (
                            <small>予算未設定</small>
                          )}
                        </div>
                      )
                    })}
                </div>
              </Section>
            </div>
          </div>
        </>
      )}
      {page === 'codex' && active && (
        <>
          <Heading
            title="開発依頼をまとめる"
            note="未完了のタスクと今の目的をコピーできます。外部へは送信されません。"
          />
          <div className="cols">
            <Section className="stack">
              {choose}
              <Field label="今回やりたいこと">
                <textarea
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value)
                    setText(null)
                  }}
                  placeholder="例　講義での提出集中に備えて待ち時間を短くしたい"
                />
              </Field>
              <Field
                label="依頼文（編集可能）"
                hint="プロジェクトや目的を変えると依頼文は再生成されます。"
              >
                <textarea
                  className="mono"
                  value={body}
                  rows={11}
                  onChange={(e) => setText(e.target.value)}
                />
              </Field>
              <div className="between">
                <Btn
                  icon={History}
                  disabled={!body.trim()}
                  onClick={() => {
                    set({
                      ...d,
                      prompts: [
                        {
                          id: uid(),
                          pid: active.id,
                          at: new Date().toISOString(),
                          body,
                        },
                        ...d.prompts,
                      ],
                    })
                    notify('依頼文を保存しました')
                  }}
                >
                  履歴に保存
                </Btn>
                <Btn
                  icon={Copy}
                  variant="primary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(body)
                      notify('コピーしました')
                    } catch {
                      notify('依頼文を選択してコピーしてください。', true)
                    }
                  }}
                >
                  依頼文をコピー
                </Btn>
              </div>
            </Section>
            <Section title="このプロジェクトの履歴">
              <div className="list">
                {d.prompts
                  .filter((x) => x.pid === active.id)
                  .map((x) => (
                    <details key={x.id}>
                      <summary>{new Date(x.at).toLocaleString('ja-JP')}</summary>
                      <p className="pre">{x.body}</p>
                      <div className="between">
                        <Btn onClick={() => setText(x.body)}>再利用する</Btn>
                        <Btn
                          icon={Trash2}
                          variant="ghost warning"
                          onClick={() => {
                            if (confirm('履歴から削除しますか？'))
                              set({
                                ...d,
                                prompts: d.prompts.filter((t) => t.id !== x.id),
                              })
                          }}
                        >
                          削除
                        </Btn>
                      </div>
                    </details>
                  ))}
                {!d.prompts.some((x) => x.pid === active.id) && (
                  <p className="muted">「履歴に保存」で後から呼び出せます。</p>
                )}
              </div>
            </Section>
          </div>
        </>
      )}
      {importKind && (
        <GitHubImport
          kind={importKind}
          initial={active}
          close={() => setImportKind('')}
          done={(id) => {
            if (importKind === 'projects') {
              setQ('')
              setFilter('')
              setPinned(false)
              go('board')
            } else {
              setPid(id)
              setMode('未完了')
              go('tasks')
            }
          }}
        />
      )}
      {batch && (
        <Dialog
          title="公開先の状態をまとめて取得"
          close={() => setBatch(null)}
          submit={() => checkMany(batch)}
          save="まとめて取得"
        >
          <p>次のプロジェクトの登録URLとGitHubの公開APIに問い合わせます。認証情報は送信しません。</p>
          <div className="list">
            {batch.map((p) => (
              <article key={p.id}>
                <b>{p.title}</b>
                <div>
                  <small>
                    {p.repo}　{p.url}
                  </small>
                </div>
              </article>
            ))}
          </div>
        </Dialog>
      )}
      {modal && (
        <Dialog
          title={labels[k] + (row.id ? 'を編集' : 'を追加')}
          close={() => setModal(null)}
          submit={submit}
          extra={
            row.id && (
              <Btn variant="ghost warning" icon={Trash2} onClick={remove}>
                削除
              </Btn>
            )
          }
        >
          {k !== 'projects' && (
            <Field label="プロジェクト">
              <select name="pid" defaultValue={row.pid}>
                {d.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {k !== 'costs' && (
            <Field label={k === 'projects' ? 'プロジェクト名' : '作業内容'}>
              <input name="title" data-focus required defaultValue={row.title} />
            </Field>
          )}
          {k === 'projects' && (
            <>
              <div className="grid2">
                <Field label="状態">
                  <select name="state" defaultValue={row.state}>
                    {phase.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field label="開発ポート">
                  <input type="number" min="1" max="65535" name="port" defaultValue={row.port || ''} />
                </Field>
              </div>
              <Field label="GitHub（公開リポジトリ）">
                <input name="repo" placeholder="owner/repository" defaultValue={row.repo} />
              </Field>
              <Field label="公開URL">
                <input name="url" type="url" defaultValue={row.url} placeholder="https://..." />
              </Field>
              <div className="grid2">
                <Field label="使用技術">
                  <input name="stack" defaultValue={row.stack} />
                </Field>
                <Field label="月の予算（円）">
                  <input type="number" min="0" name="budget" defaultValue={row.budget || ''} />
                </Field>
              </div>
              <Field label="概要・再開メモ">
                <textarea name="summary" defaultValue={row.summary} />
              </Field>
              <label className="check">
                <input name="star" type="checkbox" defaultChecked={row.star} />
                お気に入りに表示
              </label>
            </>
          )}
          {k === 'tasks' && (
            <>
              <div className="grid2">
                <Field label="優先度">
                  <select name="priority" defaultValue={row.priority || '中'}>
                    {priority.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                <Field label="締切">
                  <input name="due" type="date" defaultValue={row.due} />
                </Field>
              </div>
              <label className="check">
                <input type="checkbox" name="done" defaultChecked={row.done} />
                完了
              </label>
            </>
          )}
          {k === 'costs' && (
            <>
              <Field label="サービス・用途">
                <input name="service" required defaultValue={row.service} />
              </Field>
              <div className="grid2">
                <Field label="日付">
                  <input type="date" name="day" defaultValue={row.day || localDay()} required />
                </Field>
                <Field label="金額（円）">
                  <input name="amount" type="number" step="0.01" defaultValue={row.amount} required />
                </Field>
              </div>
            </>
          )}
        </Dialog>
      )}
      {page === 'board' && d.projects.length > 0 && costInput(true)}
      {amounts && (
        <Charges
          rows={amounts}
          close={() => setAmounts(null)}
          add={(charges) => {
            set((prev) => ({ ...prev, costs: [...charges, ...prev.costs] }))
            setMonth(charges[0].day.slice(0, 7))
            setPid('')
            setAmounts(null)
            go('budget')
            notify(charges.length + '件の利用料金を登録しました')
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(
  <Boundary>
    <Workspace
      {...{
        App,
        demo,
        empty,
        validate,
        nav,
        guide,
        privacy,
      }}
    />
  </Boundary>,
)
