import type { ReactNode } from 'react'

/* Small markdown renderer for the Chef page (paragraphs, bullets, numbered lists, tables,
 * ### headings, **bold**, *italic*, `code`). Builds React nodes only: no HTML strings. */

function inline(s: string, k = 'i'): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\(https?:[^)]+\))/g
  let last = 0
  let m: RegExpExecArray | null
  let n = 0
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index))
    const t = m[0]
    const key = `${k}${n++}`
    if (t.startsWith('**')) out.push(<strong key={key}>{inline(t.slice(2, -2), key)}</strong>)
    else if (t.startsWith('`')) out.push(<span key={key} className="chef-code">{t.slice(1, -1)}</span>)
    else if (t.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\((https?:[^)]+)\)$/.exec(t)
      out.push(mm ? <a key={key} href={mm[2]} target="_blank" rel="noopener noreferrer">{mm[1]}</a> : t)
    } else out.push(<em key={key}>{t.slice(1, -1)}</em>)
    last = m.index + t.length
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

export function Md({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const nodes: ReactNode[] = []
  let i = 0
  let key = 0
  while (i < lines.length) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    if (/^\s*\|/.test(l)) {
      const rows: string[] = []
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++])
      const head = cells(rows[0])
      const body = rows.slice(1).filter((r) => !/^\s*\|[\s:|-]+\|?\s*$/.test(r)).map(cells)
      nodes.push(
        <div key={key++} className="chef-tablewrap">
          <table className="chef-table">
            <thead><tr>{head.map((h, j) => <th key={j}>{inline(h)}</th>)}</tr></thead>
            <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, q) => <td key={q}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
      continue
    }
    const h = /^(#{3,4})\s+(.*)$/.exec(l)
    if (h) { nodes.push(<h4 key={key++} className="chef-h4">{inline(h[2])}</h4>); i++; continue }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l)
      const items: { indent: number; text: string }[] = []
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const mm = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(lines[i]) as RegExpExecArray
        items.push({ indent: mm[1].length, text: mm[2] })
        i++
      }
      const Tag = ordered ? 'ol' : 'ul'
      const base = Math.min(...items.map((x) => x.indent))
      const top = items.filter((x) => x.indent === base)
      // one level of nesting is enough for these files
      let idx = 0
      nodes.push(
        <Tag key={key++} className="chef-list">
          {top.map((t, j) => {
            const start = items.indexOf(t)
            const nextTop = top[j + 1] ? items.indexOf(top[j + 1]) : items.length
            const kids = items.slice(start + 1, nextTop)
            idx++
            return (
              <li key={j}>
                {inline(t.text)}
                {kids.length > 0 && <ul className="chef-list">{kids.map((c, q) => <li key={q}>{inline(c.text)}</li>)}</ul>}
              </li>
            )
          })}
        </Tag>,
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^\s*\|/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^#{3,4}\s/.test(lines[i])) para.push(lines[i++])
    nodes.push(<p key={key++}>{inline(para.join(' '))}</p>)
  }
  return <div className="chef-md">{nodes}</div>
}
