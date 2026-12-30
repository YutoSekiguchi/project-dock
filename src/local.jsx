import { useState, useEffect, useEffectEvent } from 'react'
import { Btn, Tag, Link, Heading, Section, useApp } from './ui'
import { Play, Square, RotateCw, GitBranch, Copy } from 'lucide-react'
export const local =
  !!document.querySelector('meta[name="project-dock-local"]') && location.hostname === '127.0.0.1'
async function request(path) {
  const r = await fetch('/local/' + path, {
    method: 'POST',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'same-origin',
    headers: {
      'X-Dock-Request': 'local-v1',
    },
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'ローカル版に接続できません。')
  return data
}
const command =
  'git clone https://github.com/YutoSekiguchi/project-dock.git\ncd project-dock\nnode local-server.js'
export default function Local() {
  const [list, setList] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    { notify } = useApp()
  async function refresh(action = 'list') {
    if (!local || busy) return
    setBusy(true)
    setError('')
    try {
      if (action !== 'list') await request(action)
      setList(await request('list'))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const initialLoad = useEffectEvent(() => refresh())
  useEffect(() => {
    if (local) initialLoad()
  }, [])
  return (
    <>
      <Heading title="ローカル環境" note="Gitの変更状況と、プロジェクトのプレビューを確認します。">
        {local && (
          <Btn icon={RotateCw} disabled={busy} onClick={() => refresh()}>
            再取得
          </Btn>
        )}
      </Heading>
      {error && (
        <p role="alert" className="notice red">
          {error}
        </p>
      )}
      {!local ? (
        <div className="cols">
          <div className="stack">
            <Section title="Macで起動する" className="stack">
              <p>
                公開ページから端末に接続することはありません。ローカル版を手元で開くと、登録したフォルダを確認できます。
              </p>
              <div className="notice">
                <h3>すでにフォルダがある場合</h3>
                <p>
                  Project Dockフォルダの <b>Start-Project-Dock.command</b>{' '}
                  をダブルクリック。ターミナルからは <code>node local-server.js --open</code>{' '}
                  で開けます。
                </p>
              </div>
              <h3>新しく取得する場合</h3>
              <pre className="terminal">{command}</pre>
              <Btn
                icon={Copy}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(command)
                    notify('コピーしました')
                  } catch {
                    setError('コマンドを選択してコピーしてください。')
                  }
                }}
              >
                コマンドをコピー
              </Btn>
              <small>
                Node.js 22.12以上とGitが必要です。静的なプレビューにはnpm installは不要です。
              </small>
            </Section>
          </div>
          <Section title="確認できること" className="stack">
            <p>
              同じ親フォルダに置いた6アプリのブランチ、変更件数、直近コミット、設定ポートの使用状況を確認します。
            </p>
            <p>「起動」は自分のMac内でビルド済みのdocsを表示します。外部からはアクセスできません。</p>
            <Link href="https://github.com/YutoSekiguchi/project-dock">
              他のプロジェクトを登録する方法
            </Link>
          </Section>
        </div>
      ) : (
        <div className="stack">
          <p className="notice">
            ローカル版 ・ 127.0.0.1
            限定。Gitの差分は直近の取得時点の追跡ブランチと比較します。登録済みのdocsを配信します。未ビルドの変更を確認するにはターミナルから開発環境を起動してください。
          </p>
          <div className="cards">
            {list.map((x) => (
              <Section
                key={x.id}
                title={x.title}
                className="stack"
                actions={
                  <Tag tone={x.running ? 'green' : x.free ? 'gray' : 'amber'}>
                    {x.running ? '起動中' : x.free ? '空き' : '使用中'}　:{x.port}
                  </Tag>
                }
              >
                <div className="row">
                  <GitBranch size={15} />
                  <b>{x.branch || '未取得'}</b>
                  <code>{x.revision}</code>
                  {x.ahead > 0 && <Tag tone="amber">未プッシュ {x.ahead}件</Tag>}
                  {x.behind > 0 && <Tag tone="amber">取り込み待ち {x.behind}件</Tag>}
                  <small>
                    {x.changed == null
                      ? 'Git未取得'
                      : x.changed
                        ? '変更 ' + x.changed + ' 件'
                        : '変更なし'}
                  </small>
                </div>
                {x.subject && <p>{x.subject}</p>}
                {x.at && <small>最終コミット　{new Date(x.at).toLocaleString('ja-JP')}</small>}
                <div className="between">
                  {x.running ? (
                    <>
                      <Link href={'http://127.0.0.1:' + x.port + '/'}>開く</Link>
                      <Btn
                        variant="warning"
                        icon={Square}
                        onClick={() => refresh('stop/' + x.id)}
                        disabled={busy}
                      >
                        停止
                      </Btn>
                    </>
                  ) : (
                    <Btn
                      variant="primary"
                      icon={Play}
                      disabled={!x.site || !x.free || busy}
                      onClick={() => refresh('start/' + x.id)}
                    >
                      {!x.site ? 'docs 未作成' : x.free ? '起動' : '他のサービスが使用中'}
                    </Btn>
                  )}
                </div>
              </Section>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
