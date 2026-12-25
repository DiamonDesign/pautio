import { z } from 'zod'
const property = z.enum([
  'width',
  'height',
  'min-width',
  'max-width',
  'min-height',
  'max-height',
  'display',
  'flex-direction',
  'align-items',
  'justify-content',
  'flex-wrap',
  'gap',
  'font-family',
  'font-weight',
  'text-transform',
  'font-size',
  'line-height',
  'letter-spacing',
  'color',
  'background-color',
  'fill',
  ...(['top', 'right', 'bottom', 'left'] as const).flatMap(
    (side) =>
      [
        `margin-${side}`,
        `padding-${side}`,
        `border-${side}-width`,
        `border-${side}-style`,
        `border-${side}-color`,
      ] as const,
  ),
  'border-radius',
] as [string, ...string[]])
const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
const change = z
  .object({ property, before: z.string().max(256), after: z.string().max(256) })
  .strict()
  .refine(({ property: p, before, after }) => {
    if (before === after) return false
    const safe = (v: string) =>
      /^[\p{L}\p{N}_\s#.,%()/ '"+-]+$/u.test(v) &&
      !/(?:url|expression|var)\s*\(/i.test(v)
    const token = /^var\(--[a-zA-Z_][a-zA-Z0-9_-]*\)$/.test(after)
    if (!safe(before) || (!token && !safe(after))) return false
    if (token) return true
    if (p.endsWith('color') || p === 'fill')
      return [before, after].every(
        (v) =>
          (p === 'fill' && v === 'none') ||
          /^#[\da-f]{6}([\da-f]{2})?$/i.test(v),
      )
    if (
      /^(?:font-size|line-height|letter-spacing|gap|(?:min-|max-)?(?:width|height)|(?:margin|padding)-|border-.*-width|border-radius)/.test(
        p,
      )
    ) {
      const px = (v: string) =>
        /^-?\d+(\.\d+)?(?:px|rem|em)$/.test(v) &&
        Math.abs(parseFloat(v)) <= 4096
      return (
        (px(before) ||
          (p === 'border-radius' &&
            /^(?:\d+(?:\.\d+)?%)(?:\s+\d+(?:\.\d+)?%)*(?:\s*\/\s*\d+(?:\.\d+)?%(?:\s+\d+(?:\.\d+)?%)*)?$/.test(
              before,
            )) ||
          ['normal', 'auto', 'none'].includes(before)) &&
        px(after) &&
        (p.startsWith('margin') ||
          p === 'letter-spacing' ||
          parseFloat(after) >= 0)
      )
    }
    const options: Record<string, string[]> = {
      display: [
        'none',
        'block',
        'inline',
        'inline-block',
        'flex',
        'inline-flex',
        'grid',
        'inline-grid',
        'contents',
        'flow-root',
        'table',
      ],
      'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
      'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
      'align-items': [
        'normal',
        'stretch',
        'center',
        'start',
        'end',
        'flex-start',
        'flex-end',
        'baseline',
      ],
      'justify-content': [
        'normal',
        'start',
        'end',
        'flex-start',
        'flex-end',
        'center',
        'space-between',
        'space-around',
        'space-evenly',
        'stretch',
      ],
      'text-transform': [
        'none',
        'capitalize',
        'uppercase',
        'lowercase',
        'full-width',
      ],
      'font-weight': [
        'normal',
        'bold',
        'bolder',
        'lighter',
        ...Array.from({ length: 9 }, (_, i) => String((i + 1) * 100)),
      ],
    }
    if (p.endsWith('-style'))
      return [before, after].every((v) =>
        [
          'none',
          'hidden',
          'dotted',
          'dashed',
          'solid',
          'double',
          'groove',
          'ridge',
          'inset',
          'outset',
        ].includes(v),
      )
    if (
      p === 'font-weight' &&
      /^\d+$/.test(before) &&
      +before >= 1 &&
      +before <= 1000
    )
      return (
        options[p].includes(after) ||
        (/^\d+$/.test(after) && +after >= 1 && +after <= 1000)
      )
    if (options[p]) return [before, after].every((v) => options[p].includes(v))
    return p === 'font-family'
  })
export const design = z
  .object({
    version: z.literal(1),
    draftId: z.string().uuid().optional(),
    scope: z.enum(['current_breakpoint', 'all']),
    changes: z.array(change).max(64),
    breakpointInfo: z
      .object({
        width: z.number().finite(),
        from: z.number().finite().nullable(),
        to: z.number().finite().nullable(),
        name: z.string().max(256).nullable(),
      })
      .strict()
      .optional(),
    drawing: z
      .object({
        tool: z.enum(['arrow', 'rect', 'pen']),
        points: z.array(point).min(2).max(128),
        width: z.number().positive(),
        height: z.number().positive(),
        strokes: z
          .array(
            z
              .object({
                tool: z.enum(['arrow', 'rect', 'pen']),
                points: z.array(point).min(2).max(128),
              })
              .strict(),
          )
          .max(12)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (d) =>
      (!!d.drawing || d.changes.length > 0) &&
      new Set(d.changes.map((c) => c.property)).size === d.changes.length &&
      JSON.stringify(d).length <= 32768,
  )
