// Migrate a known starter collection once. Previous IDs include removed items,
// so somebody's earlier deletions are respected even on the first upgrade.
export function mergeEdition(current, source) {
  if (
    !source?.localEdition ||
    current.localEdition ||
    !current.sourceCaption ||
    current.sourceCaption !== source.priorCaption ||
    !Array.isArray(source.previousIds)
  )
    return current
  const previous = new Set(source.previousIds)
  const unseen = (items, row) => !previous.has(row.id) && !items.some((x) => x.id === row.id)
  const next = { ...current, sourceCaption: source.sourceCaption, localEdition: source.localEdition }
  const fromRepo = (r) =>
    source.projects.find((s) => s.repo && r.repo.toLowerCase() === s.repo.toLowerCase())
  const keep = current.projects.map((row) => {
    const ref = fromRepo(row)
    if (!ref?.privateRepo) return row
    const prior = ref.id === row.id && source.previousLabels?.[row.id]
    const result = { ...row, privateRepo: true, topics: ref.topics || row.topics }
    for (const key of ['title', 'summary']) if (prior && row[key] === prior[key]) result[key] = ref[key]
    return result
  })
  return {
    ...next,
    projects: [
      ...keep,
      ...source.projects.filter(
        (s) =>
          unseen(keep, s) &&
          !keep.some(
            (p) => (s.repo && p.repo.toLowerCase() === s.repo.toLowerCase()) || p.title === s.title,
          ),
      ),
    ],
  }
}
