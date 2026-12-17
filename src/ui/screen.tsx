import {Badge} from '@inkjs/ui'
import {Box, Text, useStdout} from 'ink'
import {useCallback, useEffect, useState} from 'react'
import {version} from '../support.js'
import {useKeypress} from './use-keypress.js'

export type Line = {
  text: string
  tone?: 'title' | 'muted' | 'warning' | 'success' | 'accent'
  selected?: boolean
}

const light = Number(process.env.COLORFGBG?.split(';').at(-1)) >= 7
const colors = light
  ? {title: '#006494', muted: '#52657c', warning: '#9a4a00', success: '#006044', accent: '#6041ba'}
  : {title: '#87d7ff', muted: '#95a8bf', warning: '#ffbf69', success: '#5fdfaf', accent: '#b7a2ff'}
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
  const [detailScroll, scrollDetail] = useState(0)
  const [detailFocus, setDetailFocus] = useState(false)

  function resetPage() {
    setScroll(undefined)
    scrollDetail(0)
    setDetailFocus(false)
  }

  useEffect(() => {
    const handle = () => {
      resize(dimensions())
      resetPage()
    }
    stdout.on('resize', handle)
    return () => {
      stdout.off('resize', handle)
    }
  }, [stdout, dimensions])

  const padding = columns < 48 ? 1 : 2
  const width = Math.max(1, columns - padding * 2)
  const split = Boolean(detail && columns >= 80)
  const left = split ? Math.min(58, Math.max(36, Math.floor(width * 0.4))) : width
  const right = split ? width - left - 4 : 0
  const body = lines.flatMap(line => wrap(line, left))
  const side = detail?.flatMap(line => wrap(line, right || width)) ?? []
  if (detail && !split) body.push({text: ''}, ...side)
  const total = Math.max(body.length, side.length)
  const footer = keyRows(hints, width)
  const warnings = error ? wrap({text: error}, width) : []
  const compact = columns < 64
  const space = rows - (compact ? 4 : 3) - footer.length - warnings.length
  const pageStatus = total > space
  const inset = rows >= 20 && total + 2 <= space
  const height = Math.max(1, space - Number(pageStatus) - (inset ? 2 : 0))
  const limit = Math.max(0, body.length - height)
  const detailLimit = split ? Math.max(0, side.length - height) : 0
  const onRight = detailLimit > 0 && (detailFocus || !limit)
  const focus = body.findIndex(line => line.selected)
  const start = Math.min(limit, scroll ?? Math.max(0, focus - height + 2))
  const sideStart = Math.min(detailLimit, detailScroll)
  const pageStart = onRight ? sideStart : start
  const pageTotal = onRight ? side.length : body.length

  useKeypress((_, key) => {
    if (key.tab && limit && detailLimit) setDetailFocus(value => !value)
    else if (key.pageDown || key.pageUp) {
      const offset = pageStart + (key.pageDown ? height : -height)
      const next = Math.max(0, Math.min(onRight ? detailLimit : limit, offset))
      if (onRight) scrollDetail(next)
      else setScroll(next)
    } else resetPage()
  })

  if (columns < 32 || space < 2) {
    return (
      <Box height={rows} width={columns} overflow="hidden">
        <Text wrap="truncate-end">Resize terminal · Ctrl+C to quit</Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" height={rows} width={columns} paddingX={padding} overflow="hidden">
      <Box justifyContent="space-between">
        <Text wrap="truncate-end">
          <Text color={colors.title} bold>
            ╱╱ sutura
          </Text>
          <Text color={colors.muted}> / </Text>
          <Text bold>{section}</Text>
        </Text>
        {!compact && <Text color={colors.muted}>{actor} · Simulated data </Text>}
        <Badge color="#ffbf69">DEMO</Badge>
      </Box>
      {compact && (
        <Text color={colors.muted} wrap="truncate-end">
          {actor} · Simulated data
        </Text>
      )}
      <Text color={rule}>{'─'.repeat(width)}</Text>
      <Box flexDirection="column" marginY={inset ? 1 : 0}>
        {Array.from({length: height}, (_, i) => (
          <Box key={i}>
            <Row line={body[start + i]} width={left} />
            {split && (
              <>
                <Text color={onRight ? colors.accent : rule}> │ </Text>
                <Row line={side[sideStart + i]} width={right} />
              </>
            )}
          </Box>
        ))}
      </Box>
      {pageStatus && (
        <Text color={colors.muted}>
          PgUp/PgDn · {pageStart + 1}–{Math.min(pageTotal, pageStart + height)}/{pageTotal}
          {split && (onRight ? '  Details' : '  List')}
          {limit > 0 && detailLimit > 0 && '  ·  Tab Switch panel'}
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
