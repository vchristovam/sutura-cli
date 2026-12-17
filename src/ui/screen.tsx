import {Badge} from '@inkjs/ui'
import {Box, Text, useInput, useStdout} from 'ink'
import {useCallback, useEffect, useState} from 'react'
import {version} from '../support.js'

export type Line = {
  text: string
  tone?: 'title' | 'muted' | 'warning' | 'success' | 'accent'
  selected?: boolean
}

const colors = {title: '#87d7ff', muted: '#8797af', warning: '#ffbf69', success: '#5fdfaf', accent: '#b7a2ff'}
const rule = '#51637d'

function wrap(line: Line, width: number) {
  const parts: Line[] = []
  let text = line.text
  while (text.length > width) {
    const end = text.lastIndexOf(' ', width)
    const split = end > 0 ? end : width
    parts.push({...line, text: text.slice(0, split)})
    text = text.slice(split).trimStart()
  }
  return [...parts, {...line, text}]
}

type Props = {actor: string; lines: Line[]; detail?: Line[]; hints: string; error?: string; section?: string}

function Row({line, width}: {line?: Line; width: number}) {
  if (!line) return <Text>{' '.repeat(width)}</Text>
  const {selected, tone, text} = line
  return (
    <Text
      bold={selected || tone === 'title'}
      color={selected ? '#98edff' : tone && colors[tone]}
      backgroundColor={selected ? '#1b3a55' : undefined}
    >
      {text.padEnd(width)}
    </Text>
  )
}

function keyRows(hints: string, width: number) {
  const rows: string[][] = [[]]
  for (const hint of hints.split('   ')) {
    if (rows.at(-1)!.join('   ').length + hint.length + 3 > width && rows.at(-1)!.length) rows.push([])
    rows.at(-1)!.push(hint)
  }
  return rows
}

export function Screen({actor, lines, detail, hints, error, section = 'Case'}: Props) {
  const {stdout} = useStdout()
  const dimensions = useCallback(() => ({columns: stdout.columns || 80, rows: stdout.rows || 50}), [stdout])
  const [{columns, rows}, resize] = useState(dimensions)
  const [scroll, setScroll] = useState<number>()

  useEffect(() => {
    const handle = () => {
      resize(dimensions())
      setScroll(undefined)
    }
    stdout.on('resize', handle)
    return () => {
      stdout.off('resize', handle)
    }
  }, [stdout, dimensions])

  const width = Math.max(1, Math.min(columns, 124) - 4)
  const split = Boolean(detail && columns >= 80)
  const left = split ? Math.max(36, Math.floor(width * 0.44)) : width
  const right = split ? width - left - 4 : 0
  const body = lines.flatMap(line => wrap(line, left))
  const side = detail?.flatMap(line => wrap(line, right || width)) ?? []
  if (detail && !split) body.push({text: ''}, ...side)
  const total = Math.max(body.length, side.length)
  const footer = keyRows(hints, width)
  const warnings = error ? wrap({text: error}, width) : []
  const compact = columns < 64
  const space = rows - (compact ? 5 : 4) - footer.length - warnings.length
  const height = Math.max(1, Math.min(total, space - (total > space ? 1 : 0)))
  const limit = Math.max(0, total - height)
  const focus = body.findIndex(line => line.selected)
  const start = Math.min(limit, scroll ?? Math.max(0, focus - height + 2))
  const room = rows >= total + footer.length + warnings.length + 7

  useInput((_, key) => {
    if (key.pageDown) setScroll(Math.min(limit, start + height))
    else if (key.pageUp) setScroll(Math.max(0, start - height))
    else setScroll(undefined)
  })

  return (
    <Box flexDirection="column" width={width + 4} paddingX={2}>
      <Box justifyContent="space-between">
        <Text>
          <Text color={colors.title} bold>
            ╱╱ sutura
          </Text>
          <Text color={colors.muted}> / </Text>
          <Text bold>{section}</Text>
        </Text>
        {!compact && <Text color={colors.muted}>{actor} · Simulated data </Text>}
        <Badge color={colors.warning}>DEMO</Badge>
      </Box>
      {compact && <Text color={colors.muted}>{actor} · Simulated data</Text>}
      <Text color={rule}>{'─'.repeat(width)}</Text>
      <Box flexDirection="column" marginY={room ? 1 : 0}>
        {Array.from({length: height}, (_, i) => (
          <Box key={i}>
            <Row line={body[start + i]} width={left} />
            {split && (
              <>
                <Text color={rule}> │ </Text>
                <Row line={side[start + i]} width={right} />
              </>
            )}
          </Box>
        ))}
      </Box>
      {limit > 0 && (
        <Text color={colors.muted}>
          PgUp/PgDn · {start + 1}–{start + height}/{total}
        </Text>
      )}
      {warnings.map(({text}, i) => (
        <Text key={i} color="red">
          {text}
        </Text>
      ))}
      <Text color={rule}>
        {'─'.repeat(Math.max(0, width - version.length - 2))} <Text color={colors.muted}>v{version}</Text>
      </Text>
      {footer.map((row, i) => (
        <Text key={i}>
          {row.map((item, j) => {
            const space = item.indexOf(' ')
            return (
              <Text key={item}>
                {j ? '   ' : ''}
                <Text color={colors.accent} bold>
                  {item.slice(0, space)}
                </Text>
                {item.slice(space)}
              </Text>
            )
          })}
        </Text>
      ))}
    </Box>
  )
}
