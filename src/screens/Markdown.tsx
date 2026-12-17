import { Fragment, type ReactNode } from 'react'
import './inspector.css'
type Item = { text: string; items: Item[] }
type Part =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'list'; items: Item[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
const heading = /^(#{1,6})\s+(.*)$/
const bullet = /^(\s*)[-*]\s+(.*)$/
const rule = /^\s*\|?(\s*:?-{3,}:?\s*\|)*\s*:?-{3,}:?\s*\|?\s*$/
const tableAt = (lines: string[], i: number) =>
  lines[i].trim().startsWith('|') && rule.test(lines[i + 1] ?? '')
/** The cells of a table row; "\|" is a pipe inside a cell. */
const cells = (s: string) =>
  s
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'))

/** Splits the brief's markdown into headings, paragraphs, nested "- " lists and GitHub tables. */
function parse(text: string) {
  const lines = text.replace(/\r/g, '').split('\n')
  const parts: Part[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const h = heading.exec(line)
    if (!line.trim()) i++
    else if (h) {
      parts.push({ kind: 'heading', level: h[1].length, text: h[2] })
      i++
    } else if (tableAt(lines, i)) {
      const head = cells(line),
        rows: string[][] = []
      for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(cells(lines[i]))
      parts.push({ kind: 'table', head, rows })
    } else if (bullet.test(line)) {
      // Each level is indented further than its parent; a shallower bullet closes the deeper lists.
      const root: Item[] = []
      const open = [{ indent: line.search(/\S/), items: root }]
      for (let m; i < lines.length && (m = bullet.exec(lines[i])); i++) {
        const indent = m[1].length
        while (open.length > 1 && indent < open[open.length - 1].indent) open.pop()
        let level = open[open.length - 1]
        if (indent > level.indent && level.items.length) {
          level = { indent, items: level.items[level.items.length - 1].items }
          open.push(level)
        }
        level.items.push({ text: m[2], items: [] })
      }
      parts.push({ kind: 'list', items: root })
    } else {
      const text: string[] = []
      for (; i < lines.length && lines[i].trim() && !heading.test(lines[i]) && !bullet.test(lines[i]); i++) {
        if (tableAt(lines, i)) break
        text.push(lines[i])
      }
      parts.push({ kind: 'paragraph', lines: text })
    }
  }
  return parts
}
/**
 * Bold text and source references such as [S3], isolated in its own direction. Blocks keep the page's direction,
 * so a brief that mixes Arabic and English lines up on one side.
 */
function Text({ s }: { s: string }) {
  return <span dir="auto">{inline(s)}</span>
}
function inline(s: string): ReactNode[] {
  return s
    .replace(/\\\|/g, '|')
    .split(/(\*\*[^*]+\*\*|\[S\d+\])/)
    .map((x, i) =>
      x.startsWith('**') && x.endsWith('**') && x.length > 4 ? (
        <strong key={i}>{x.slice(2, -2)}</strong>
      ) : /^\[S\d+\]$/.test(x) ? (
        <span className="mdCite" key={i}>
          {x}
        </span>
      ) : (
        x
      ),
    )
}
function List({ items }: { items: Item[] }) {
  return (
    <ul>
      {items.map((x, i) => (
        <li key={i}>
          <Text s={x.text} />
          {x.items.length > 0 && <List items={x.items} />}
        </li>
      ))}
    </ul>
  )
}
/** Renders the requirements brief: headings, paragraphs, nested lists, bold text and tables. */
export function Markdown({ text }: { text: string }) {
  return (
    <article className="md">
      {parse(text).map((part, i) => {
        if (part.kind === 'heading') {
          const H = (['h1', 'h2', 'h3', 'h4'] as const)[Math.min(part.level, 4) - 1]
          return (
            <H key={i}>
              <Text s={part.text} />
            </H>
          )
        }
        if (part.kind === 'list') return <List key={i} items={part.items} />
        if (part.kind === 'table')
          return (
            <div className="mdTable" key={i}>
              <table>
                <thead>
                  <tr>
                    {part.head.map((c, j) => (
                      <th key={j}>
                        <Text s={c} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {part.rows.map((row, j) => (
                    <tr key={j}>
                      {part.head.map((_, k) => (
                        <td key={k} className={row[k] === '✓' ? 'tick' : undefined}>
                          <Text s={row[k] ?? ''} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        return (
          <p key={i}>
            {part.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Text s={l} />
              </Fragment>
            ))}
          </p>
        )
      })}
    </article>
  )
}
