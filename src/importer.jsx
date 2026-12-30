import { useState } from 'react'
import { Dialog, SearchBox, Field, Btn, Link, useApp } from './ui'
import { publicProjects, chooseProjects, publicIssues, chooseIssues } from './model'
import { repoLink } from './data'
export default function GitHubImport({ kind, initial, close, done }) {
  const { data, set, notify } = useApp()
  const repos = data.projects.filter((p) => p.repo && !p.privateRepo)
  const tasks = kind === 'tasks'
  const [target, setTarget] = useState(initial?.repo && !initial.privateRepo ? initial.id : repos[0]?.id)
  const [owner, setOwner] = useState('')
  const [rows, setRows] = useState(null)
  const [selected, setSelected] = useState([])
  const [search, setSearch] = useState('')
  const project = repos.find((p) => p.id === target)
  const visible =
    rows?.filter((t) =>
      [t.title, t.summary, t.repo, t.stack]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ) || []
  const change = (ids, on) =>
    setSelected((prev) =>
      on ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id)),
    )
  const reset = () => {
    setRows(null)
    setSelected([])
    setSearch('')
  }
  async function submit() {
    if (!rows) {
      const result = tasks
        ? chooseIssues(await publicIssues(project.repo), project, data.tasks)
        : chooseProjects(await publicProjects(owner), data.projects)
      setRows(result)
      return
    }
    const chosen = rows.filter((t) => selected.includes(t.id))
    if (!chosen.length) return
    set((prev) => ({
      ...prev,
      [kind]: [...chosen, ...prev[kind]],
    }))
    done(project?.id)
    close()
    notify(chosen.length + '件を追加しました')
  }
  return (
    <Dialog
      key={rows ? 'select' : 'fetch'}
      title={tasks ? '公開Issueからタスクを追加' : 'GitHubからプロジェクトを追加'}
      close={close}
      wide={!!rows}
      submit={submit}
      save={rows ? selected.length + '件を追加' : '候補を取得'}
      disabled={!!rows && !selected.length}
      extra={
        rows && (
          <Btn variant="ghost" onClick={reset}>
            戻る
          </Btn>
        )
      }
    >
      {!rows ? (
        <>
          {tasks ? (
            <Field label="リポジトリ">
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                {repos.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.repo}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field
              label="GitHubユーザー名"
              hint="公開ユーザー名またはプロフィールURLを入力してください。"
            >
              <input
                name="owner"
                required
                placeholder="例　YutoSekiguchi"
                autoCapitalize="none"
                spellCheck={false}
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              />
            </Field>
          )}
          <p>
            {tasks
              ? '指定先の未解決Issueから選びます。完了操作はこのアプリのみに反映されます。'
              : '直近にプッシュされた公開リポジトリから選びます。非公開の情報は取得しません。'}
          </p>
          <small>
            GitHubの公開APIに問い合わせます。最大100件から登録済み{tasks ? 'とプルリクエスト' : ''}
            を除きます。
          </small>
        </>
      ) : !rows.length ? (
        <p className="notice">新しく追加できる{tasks ? 'Issue' : 'プロジェクト'}がありません。</p>
      ) : (
        <>
          <div className="row">
            <SearchBox value={search} set={setSearch} placeholder="候補を絞り込む" />
            <Btn
              onClick={() =>
                change(
                  visible.map((x) => x.id),
                  true,
                )
              }
            >
              表示分を選択
            </Btn>
            <Btn onClick={() => setSelected([])}>すべて解除</Btn>
          </div>
          <small>
            {rows.length}件の候補中 {visible.length}件を表示 ・ {selected.length}件選択
          </small>
          <div className="list">
            {visible.map((x) => (
              <article key={x.id} className="between">
                <label className="check grow">
                  <input
                    type="checkbox"
                    checked={selected.includes(x.id)}
                    onChange={(e) => change([x.id], e.target.checked)}
                  />
                  <span>
                    <b>{tasks ? x.title : x.repo}</b>
                    {!tasks && (
                      <>
                        <br />
                        <small>
                          {x.stack}　{x.summary.slice(0, 120)}
                        </small>
                      </>
                    )}
                  </span>
                </label>
                <Link href={tasks ? x.issue : repoLink(x.repo)}>GitHub</Link>
              </article>
            ))}
          </div>
        </>
      )}
    </Dialog>
  )
}
