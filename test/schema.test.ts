import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BLOCK_SHAPES, BLOCK_TONES, LINK_DIRECTIONS, LINK_STYLES, MAX_BLOCKS_PER_LEVEL, MAX_FIGURE_LENGTH, readArea, SCHEMA_URL, TONE_COLOR_PATTERN } from '../src/index.js'

const schema = JSON.parse(readFileSync(new URL('../schema/takesix-1.3.schema.json', import.meta.url), 'utf8'))

// The JSON Schema is hand-written for editors and agents; keep it in sync
// with the constants the validator uses.
describe('JSON Schema', () => {
  it('matches the library constants', () => {
    expect(schema.$id).toBe(SCHEMA_URL)
    expect(schema.$defs.blocks.maxItems).toBe(MAX_BLOCKS_PER_LEVEL)
    expect(schema.$defs.block.required).toContain('at')
    expect(schema.$defs.link.properties.direction.enum).toEqual(LINK_DIRECTIONS)
    expect(schema.$defs.link.properties.style.enum).toEqual(LINK_STYLES)
    expect(schema.$defs.block.properties.shape.enum).toEqual(BLOCK_SHAPES)
    expect(schema.$defs.block.properties.tone.anyOf[0].enum).toEqual(BLOCK_TONES)
    expect(schema.$defs.block.properties.tone.anyOf[1].pattern).toBe(TONE_COLOR_PATTERN.source)
    expect(schema.$defs.block.properties.figure.maxLength).toBe(MAX_FIGURE_LENGTH)
    // A block opens into blocks or into text
    expect(schema.$defs.block.not.required).toEqual(['children', 'details'])
    // A step points at a block in one of two ways, or at the top level
    expect(Object.keys(schema.$defs.step.properties)).toEqual(['in', 'at', 'label', 'duration', 'notes', 'meta'])
    expect(schema.$defs.step.not.required).toEqual(['in', 'at'])
  })

  it('accepts the same "at" syntax as the validator, apart from corner order', () => {
    const pattern = new RegExp(schema.$defs.area.pattern)
    for (const at of ['A1', 'F6', 'A1:C2', 'B2:B2', 'G1', 'A7', 'a1', 'A1:B2:C3', 'A10']) {
      expect(pattern.test(at), at).toBe(typeof readArea(at) !== 'string')
    }
    // A pattern cannot compare corners: the validator rejects this one
    expect(pattern.test('C2:A1')).toBe(true)
  })
})
