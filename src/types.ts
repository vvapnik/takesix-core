/** Free-form extension data. Core never interprets it, but keeps it intact. */
export type Meta = Record<string, unknown>

/**
 * Outline of a block, for flowcharts. Symbols follow ISO 5807 (ГОСТ 19.701-90,
 * DIN 66001); `'process'` (a plain card) is the default.
 */
export type BlockShape = 'process' | 'terminator' | 'decision' | 'io' | 'subprocess' | 'loop-start' | 'loop-end'

/** What a block's colour says. Viewers turn each name into colours of their theme. */
export type BlockToneName = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

/**
 * Colour of a block: a {@link BlockToneName}, or a colour of your own as
 * `"#RGB"` or `"#RRGGBB"`. Defaults to `'neutral'`.
 */
export type BlockTone = BlockToneName | `#${string}`

/**
 * A single block on screen. Each block may contain up to
 * {@link MAX_BLOCKS_PER_LEVEL} child blocks, which are shown when the user
 * drills into it.
 */
export interface Block {
  /** Unique across the whole document. Stable: never reuse or rename. */
  id: string
  title: string
  /** Short plain-text summary shown on the card. */
  description?: string
  /**
   * Long-form Markdown. A block with `details` opens into this text instead
   * of child blocks, so it never has `children` too.
   */
  details?: string
  /** An emoji, a single character or a small inline SVG, beside the title. */
  icon?: string
  /**
   * A drawing that fills the card, whatever its size: one inline SVG with a
   * `viewBox`, shown as an image. The title becomes its caption.
   */
  figure?: string
  /** Flowchart symbol. Defaults to `'process'`, a plain card. */
  shape?: BlockShape
  /** Colour by meaning, or a hex colour of your own. Defaults to `'neutral'`. */
  tone?: BlockTone
  /**
   * Where the block sits on its level's 6×6 grid: one cell (`"B3"`) or a
   * range with both corners included (`"A1:C2"`). Columns `A`–`F`, rows
   * `1`–`6`. Blocks of one level never overlap.
   */
  at: string
  /** At most 6. Never together with `details`: a block opens into blocks or into text. */
  children?: Block[]
  meta?: Meta
}

/** Which way a link points. Defaults to `'forward'` (from → to). */
export type LinkDirection = 'forward' | 'both' | 'none'

/** How the arrow's line is drawn. Defaults to `'solid'`. */
export type LinkStyle = 'solid' | 'dashed' | 'dotted'

/**
 * A connection between two blocks. Only links between blocks of one level
 * (same parent) are drawn (see {@link visibleLinks}); a link across levels is
 * kept in the file but never shown.
 */
export interface Link {
  /** Unique among links. Optional in files, always set by the editing helpers. */
  id?: string
  from: string
  to: string
  label?: string
  description?: string
  direction?: LinkDirection
  style?: LinkStyle
  meta?: Meta
}

/** Fields every Journey step has, whichever screen it points at. */
export interface JourneyStepFields {
  /** Short caption shown while the step is on screen. */
  label?: string
  /** Seconds the step stays on screen while the Journey plays. Viewers pick a default when it is missing. */
  duration?: number
  /** Markdown to accompany the step, like speaker notes. Viewers need not show it. */
  notes?: string
  meta?: Meta
}

/**
 * One step of a {@link Journey}: a screen, addressed like a view address —
 * `in` the screen inside a block, `at` the block's level with the block
 * highlighted, neither the top level. Never both.
 */
export type JourneyStep = JourneyStepFields & (
  | { in: string; at?: never }
  | { at: string; in?: never }
  | { in?: never; at?: never }
)

/** A guided tour through the diagram: screens shown one after another. */
export interface Journey {
  /** Unique among the document's journeys. Stable: links point at it. */
  id: string
  title: string
  description?: string
  steps: JourneyStep[]
  meta?: Meta
}

export interface TakeSixDocument {
  /** Format version, `"1.3"`. */
  takesix: string
  /** Optional JSON Schema reference for editors. */
  $schema?: string
  title: string
  description?: string
  /** Top-level blocks. */
  blocks: Block[]
  links?: Link[]
  /** Guided tours through the diagram. */
  journeys?: Journey[]
  meta?: Meta
}
