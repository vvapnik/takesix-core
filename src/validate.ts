import { BLOCK_SHAPES, BLOCK_TONES, LINK_DIRECTIONS, LINK_STYLES, MAX_BLOCKS_PER_LEVEL, SUPPORTED_MAJOR, TONE_COLOR_PATTERN } from './constants.js'
import { figureProblems } from './figure.js'
import { flowIssues } from './flow.js'
import { mediaProblem, mediaUrls } from './media.js'
import { overlap, readArea, type Area } from './grid.js'
import { buildIndex } from './tree-index.js'
import type { TakeSixDocument } from './types.js'

export type IssueSeverity = 'error' | 'warning'

export type IssueCode =
  | 'invalid-type'
  | 'missing-field'
  | 'unsupported-version'
  | 'too-many-blocks'
  | 'duplicate-id'
  | 'duplicate-link-id'
  | 'unknown-link-endpoint'
  | 'self-link'
  | 'link-never-visible'
  | 'invalid-value'
  | 'unknown-field'
  | 'unknown-value'
  | 'overlap'
  | 'details-with-children'
  | 'arrow-crosses-block'
  | 'arrows-cross'
  | 'decision-exits'
  | 'decision-exit-label'
  | 'several-starts'
  | 'duplicate-journey-id'
  | 'unknown-step-target'
  | 'media-link'

export interface ValidationIssue {
  severity: IssueSeverity
  code: IssueCode
  message: string
  /** JSON Pointer to the offending value, e.g. `/blocks/0/children/3`. */
  path: string
}

export interface ValidationResult {
  /** `true` when there are no errors (warnings are allowed). */
  valid: boolean
  issues: ValidationIssue[]
}

const DOCUMENT_FIELDS = ['takesix', '$schema', 'title', 'description', 'blocks', 'links', 'journeys', 'meta']
const JOURNEY_FIELDS = ['id', 'title', 'description', 'steps', 'meta']
const STEP_FIELDS = ['in', 'at', 'label', 'duration', 'notes', 'meta']
const BLOCK_FIELDS = ['id', 'title', 'description', 'details', 'icon', 'figure', 'shape', 'tone', 'at', 'children', 'meta']
const LINK_FIELDS = ['id', 'from', 'to', 'label', 'description', 'direction', 'style', 'meta']

type Obj = Record<string, unknown>

/** A block opens either into blocks or into text; the ways out, in the order to try them. */
const DETAILS_WITH_CHILDREN = (id: string) =>
  `Block "${id}" has both "children" and "details": a block opens either into blocks or into text. ` +
  'Drop text that only introduces the children (the screen header and the cards already do that); ' +
  'put a one-line introduction into "description"; ' +
  'move real content into a child block of its own, named for what it says, with the text in its "details", ' +
  'or into the "details" of the children it is about; ' +
  'or, when the children are small, remove them and fold what they say into this block\'s "details"'

const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Checks a parsed value against format v1. Works on untrusted input, so it
 * never throws: everything is reported as issues.
 */
export function validateDocument(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = []
  const add = (severity: IssueSeverity, code: IssueCode, path: string, message: string) =>
    issues.push({ severity, code, path, message })
  const error = (code: IssueCode, path: string, message: string) => add('error', code, path, message)

  // A later 1.x may add values (FORMAT.md, Versioning): an unknown one is a
  // warning so a 1.0 reader still opens the document; a non-string is an error.
  const checkKnown = (obj: Obj, key: string, known: readonly string[], path: string) => {
    const value = obj[key]
    if (value === undefined) return
    if (typeof value !== 'string') error('invalid-type', `${path}/${key}`, `"${key}" must be a string`)
    else if (!known.includes(value)) {
      add('warning', 'unknown-value', `${path}/${key}`,
        `Unknown "${key}" value "${value}" (known: ${known.join(', ')}); readers fall back to "${known[0]}"`)
    }
  }

  const checkString = (obj: Obj, key: string, path: string, required: boolean) => {
    const value = obj[key]
    if (value === undefined) {
      if (required) error('missing-field', path, `"${key}" is required`)
      return
    }
    if (typeof value !== 'string') error('invalid-type', `${path}/${key}`, `"${key}" must be a string`)
    else if (required && value.trim() === '') error('invalid-value', `${path}/${key}`, `"${key}" must not be empty`)
  }

  const checkUnknown = (obj: Obj, allowed: string[], path: string) => {
    for (const key of Object.keys(obj)) {
      if (!allowed.includes(key)) add('warning', 'unknown-field', `${path}/${key}`, `Unknown field "${key}"`)
    }
  }

  // Area of a block on its level, or undefined when `at` is missing or malformed (reported here).
  const checkArea = (obj: Obj, path: string): Area | undefined => {
    if (obj.at === undefined) {
      error('missing-field', path, '"at" is required: the block\'s cell or range on the 6×6 grid, like "A1:C2"')
      return undefined
    }
    if (typeof obj.at !== 'string') {
      error('invalid-type', `${path}/at`, '"at" must be a string like "A1:C2"')
      return undefined
    }
    const area = readArea(obj.at)
    if (typeof area === 'string') {
      error('invalid-value', `${path}/at`, area)
      return undefined
    }
    return area
  }

  const checkMeta = (obj: Obj, path: string) => {
    if (obj.meta !== undefined && !isObject(obj.meta)) error('invalid-type', `${path}/meta`, '"meta" must be an object')
  }

  if (!isObject(input)) {
    error('invalid-type', '', 'Document must be a JSON object')
    return { valid: false, issues }
  }

  // Version
  const version = input.takesix
  if (version === undefined) {
    error('missing-field', '', '"takesix" version field is required')
  } else if (typeof version !== 'string' || !/^\d+\.\d+$/.test(version)) {
    error('invalid-value', '/takesix', '"takesix" must be a version string like "1.0"')
  } else if (Number(version.split('.')[0]) !== SUPPORTED_MAJOR) {
    error('unsupported-version', '/takesix', `Version ${version} is not supported, expected ${SUPPORTED_MAJOR}.x`)
  }

  checkString(input, 'title', '', true)
  checkString(input, 'description', '', false)
  checkMeta(input, '')
  checkUnknown(input, DOCUMENT_FIELDS, '')

  // Blocks
  const seenIds = new Map<string, string>()

  const checkBlocks = (value: unknown, path: string) => {
    if (!Array.isArray(value)) {
      error('invalid-type', path, 'Blocks must be an array')
      return
    }
    if (value.length > MAX_BLOCKS_PER_LEVEL) {
      error('too-many-blocks', path,
        `${value.length} blocks on one level, at most ${MAX_BLOCKS_PER_LEVEL} allowed. Group some of them into a parent block.`)
    }
    const placed: Array<{ id: unknown; area: Area }> = []
    value.forEach((block, i) => {
      const bp = `${path}/${i}`
      if (!isObject(block)) {
        error('invalid-type', bp, 'Block must be an object')
        return
      }
      checkString(block, 'id', bp, true)
      checkString(block, 'title', bp, true)
      checkString(block, 'description', bp, false)
      checkString(block, 'details', bp, false)
      if (typeof block.details === 'string') {
        for (const url of mediaUrls(block.details)) {
          const problem = mediaProblem(url)
          if (problem === 'unsafe') {
            add('warning', 'media-link', `${bp}/details`,
              `Media "${url}" is not shown: use an https: URL, a path relative to the diagram (./media/demo.mp4) or a data: URL of a video or a picture`)
          } else if (problem === 'unknown') {
            add('warning', 'media-link', `${bp}/details`,
              `Media "${url}" is neither a video (.mp4, .webm, .mov…), a picture (.png, .jpg, .svg…) nor a YouTube, Vimeo or Loom link; readers show it as a plain link`)
          }
        }
      }
      checkString(block, 'icon', bp, false)
      if (typeof block.icon === 'string' && block.icon.trim().startsWith('<')) {
        const svg = block.icon.trim()
        if (!svg.startsWith('<svg') || !svg.endsWith('</svg>')) {
          error('invalid-value', `${bp}/icon`, '"icon" markup must be one <svg>…</svg> element')
        }
      }
      checkString(block, 'figure', bp, false)
      if (typeof block.figure === 'string') {
        for (const problem of figureProblems(block.figure)) error('invalid-value', `${bp}/figure`, `"figure" ${problem}`)
      }
      checkKnown(block, 'shape', BLOCK_SHAPES, bp)
      // A tone is a name or a colour of the block's own
      if (typeof block.tone === 'string' && block.tone.startsWith('#')) {
        if (!TONE_COLOR_PATTERN.test(block.tone)) {
          add('warning', 'unknown-value', `${bp}/tone`,
            `"tone" colour "${block.tone}" is not "#RGB" or "#RRGGBB"; readers fall back to "neutral"`)
        }
      } else checkKnown(block, 'tone', BLOCK_TONES, bp)
      const area = checkArea(block, bp)
      if (area) {
        const other = placed.find(p => overlap(p.area, area))
        if (other) {
          error('overlap', `${bp}/at`,
            `Blocks "${String(other.id)}" and "${String(block.id)}" overlap at ${overlap(other.area, area)}`)
        }
        placed.push({ id: block.id, area })
      }
      checkMeta(block, bp)
      checkUnknown(block, BLOCK_FIELDS, bp)
      if (block.children !== undefined && block.details !== undefined) {
        error('details-with-children', `${bp}/details`, DETAILS_WITH_CHILDREN(String(block.id)))
      }

      if (typeof block.id === 'string' && block.id !== '') {
        const first = seenIds.get(block.id)
        if (first !== undefined) error('duplicate-id', `${bp}/id`, `Id "${block.id}" is already used at ${first}`)
        else seenIds.set(block.id, bp)
      }
      if (block.children !== undefined) checkBlocks(block.children, `${bp}/children`)
    })
  }

  if (input.blocks === undefined) error('missing-field', '', '"blocks" is required')
  else checkBlocks(input.blocks, '/blocks')

  // Links
  if (input.links !== undefined) {
    if (!Array.isArray(input.links)) {
      error('invalid-type', '/links', '"links" must be an array')
    } else {
      // Index is only reliable when blocks are structurally sound enough to walk.
      const index = Array.isArray(input.blocks) ? buildIndex(input as unknown as TakeSixDocument) : new Map()
      const seenLinkIds = new Map<string, string>()

      input.links.forEach((link, i) => {
        const lp = `/links/${i}`
        if (!isObject(link)) {
          error('invalid-type', lp, 'Link must be an object')
          return
        }
        checkString(link, 'id', lp, false)
        checkString(link, 'from', lp, true)
        checkString(link, 'to', lp, true)
        checkString(link, 'label', lp, false)
        checkString(link, 'description', lp, false)
        checkMeta(link, lp)
        checkUnknown(link, LINK_FIELDS, lp)
        checkKnown(link, 'direction', LINK_DIRECTIONS, lp)
        checkKnown(link, 'style', LINK_STYLES, lp)

        if (typeof link.id === 'string') {
          const first = seenLinkIds.get(link.id)
          if (first !== undefined) error('duplicate-link-id', `${lp}/id`, `Link id "${link.id}" is already used at ${first}`)
          else seenLinkIds.set(link.id, lp)
        }

        const { from, to } = link
        if (typeof from !== 'string' || typeof to !== 'string') return
        const fromEntry = index.get(from)
        const toEntry = index.get(to)
        if (!fromEntry) error('unknown-link-endpoint', `${lp}/from`, `No block with id "${from}"`)
        if (!toEntry) error('unknown-link-endpoint', `${lp}/to`, `No block with id "${to}"`)
        if (from === to) {
          error('self-link', lp, `Link connects block "${from}" to itself`)
        } else if (fromEntry && toEntry && fromEntry.parentId !== toEntry.parentId) {
          add('warning', 'link-never-visible', lp,
            `Link between "${from}" and "${to}" is never shown: only blocks of one level are linked. ` +
            'Link the blocks that contain them, on the level they share')
        }
      })
      if (Array.isArray(input.blocks)) issues.push(...flowIssues(input.blocks, input.links, index))
    }
  }

  // Journeys
  if (input.journeys !== undefined) {
    if (!Array.isArray(input.journeys)) {
      error('invalid-type', '/journeys', '"journeys" must be an array')
    } else {
      const index = Array.isArray(input.blocks) ? buildIndex(input as unknown as TakeSixDocument) : new Map()
      const seenJourneyIds = new Map<string, string>()
      input.journeys.forEach((journey, i) => {
        const jp = `/journeys/${i}`
        if (!isObject(journey)) {
          error('invalid-type', jp, 'Journey must be an object')
          return
        }
        checkString(journey, 'id', jp, true)
        checkString(journey, 'title', jp, true)
        checkString(journey, 'description', jp, false)
        checkMeta(journey, jp)
        checkUnknown(journey, JOURNEY_FIELDS, jp)
        if (typeof journey.id === 'string' && journey.id !== '') {
          const first = seenJourneyIds.get(journey.id)
          if (first !== undefined) error('duplicate-journey-id', `${jp}/id`, `Journey id "${journey.id}" is already used at ${first}`)
          else seenJourneyIds.set(journey.id, jp)
        }
        if (journey.steps === undefined) {
          error('missing-field', jp, '"steps" is required: the screens of the journey, in order')
          return
        }
        if (!Array.isArray(journey.steps)) {
          error('invalid-type', `${jp}/steps`, '"steps" must be an array')
          return
        }
        journey.steps.forEach((step, k) => {
          const sp = `${jp}/steps/${k}`
          if (!isObject(step)) {
            error('invalid-type', sp, 'Step must be an object')
            return
          }
          checkString(step, 'label', sp, false)
          checkString(step, 'notes', sp, false)
          checkMeta(step, sp)
          checkUnknown(step, STEP_FIELDS, sp)
          if (step.duration !== undefined && !(typeof step.duration === 'number' && step.duration > 0 && Number.isFinite(step.duration))) {
            error('invalid-value', `${sp}/duration`, '"duration" must be a positive number of seconds')
          }
          if (step.in !== undefined && step.at !== undefined) {
            error('invalid-value', sp, 'A step has either "in" (the screen inside a block) or "at" (the block\'s level), not both')
            return
          }
          // Neither: the top level
          const key = step.in !== undefined ? 'in' : step.at !== undefined ? 'at' : undefined
          if (!key) return
          checkString(step, key, sp, true)
          const target = step[key]
          if (typeof target === 'string' && target !== '' && !index.has(target)) {
            error('unknown-step-target', `${sp}/${key}`, `No block with id "${target}"`)
          }
        })
      })
    }
  }

  return { valid: !issues.some(i => i.severity === 'error'), issues }
}

/** Formats issues as `path: message` lines, for logs and CLI output. */
export function formatIssues(issues: ValidationIssue[]): string {
  return issues.map(i => `${i.severity} ${i.path || '/'}: ${i.message}`).join('\n')
}
