import { test } from '@japa/runner'
import { PAGE_IDS, type PageId } from '../types/zine.js'
import {
  A4_H_MM,
  A4_W_MM,
  IMPOSED_PAGE_IDS,
  IMPOSITION_SLOTS,
  PAGE_H,
  PAGE_W,
  PANEL_H_MM,
  PANEL_W_MM,
  READING_SPREADS,
  clampToPage,
  getFacingPageId,
  getImposedGroupTransform,
  getPageSide,
  getRotatedBounds,
  mmToUnits,
  ptToUnits,
  unitsToMm,
  unitsToPt,
} from '../utils/zine_layout.js'

test.group('zineLayout', () => {
  test('defines an 8-panel A4 landscape grid matching the physical fold', ({ assert }) => {
    assert.equal(A4_W_MM, 297)
    assert.equal(A4_H_MM, 210)
    assert.closeTo(PANEL_W_MM, 74.25, 1e-6)
    assert.closeTo(PANEL_H_MM, 105, 1e-6)
    assert.closeTo(PAGE_H / PAGE_W, 105 / 74.25, 1e-6)

    assert.lengthOf(IMPOSED_PAGE_IDS, 8)
    assert.deepEqual(new Set(IMPOSED_PAGE_IDS), new Set(PAGE_IDS))

    // Top row is printed upside down in reverse order (p6..p3); bottom row is upright (back, cover, p1, p2).
    const topRow = IMPOSED_PAGE_IDS.filter((id) => IMPOSITION_SLOTS[id].row === 0).sort(
      (a, b) => IMPOSITION_SLOTS[a].col - IMPOSITION_SLOTS[b].col
    )
    const bottomRow = IMPOSED_PAGE_IDS.filter((id) => IMPOSITION_SLOTS[id].row === 1).sort(
      (a, b) => IMPOSITION_SLOTS[a].col - IMPOSITION_SLOTS[b].col
    )
    assert.deepEqual(topRow, ['p6', 'p5', 'p4', 'p3'])
    assert.deepEqual(bottomRow, ['back-cover', 'front-cover', 'p1', 'p2'])
    for (const id of topRow) assert.equal(IMPOSITION_SLOTS[id].rotation, 180)
    for (const id of bottomRow) assert.equal(IMPOSITION_SLOTS[id].rotation, 0)
  })

  test('maps every panel onto its exact A4 grid cell without gaps or overlap', ({ assert }) => {
    for (const pageId of IMPOSED_PAGE_IDS) {
      const slot = IMPOSITION_SLOTS[pageId]
      const transform = getImposedGroupTransform(slot)
      const bounds = getRotatedBounds({
        x: transform.x,
        y: transform.y,
        width: 74.25,
        height: 105,
        rotation: transform.rotation,
      })

      assert.closeTo(bounds.left, slot.col * 74.25, 1e-8)
      assert.closeTo(bounds.right, (slot.col + 1) * 74.25, 1e-8)
      assert.closeTo(bounds.top, slot.row * 105, 1e-8)
      assert.closeTo(bounds.bottom, (slot.row + 1) * 105, 1e-8)
    }
  })

  test('computes rotated bounds accurately for cardinal and diagonal angles', ({ assert }) => {
    const box = { x: 100, y: 200, width: 300, height: 150, rotation: 0 }
    assert.deepEqual(getRotatedBounds(box), { left: 100, right: 400, top: 200, bottom: 350 })

    const at90 = getRotatedBounds({ ...box, rotation: 90 })
    assert.closeTo(at90.left, -50, 1e-8)
    assert.closeTo(at90.right, 100, 1e-8)
    assert.closeTo(at90.top, 200, 1e-8)
    assert.closeTo(at90.bottom, 500, 1e-8)

    const diag = 100 * Math.SQRT1_2
    const at45 = getRotatedBounds({ x: 0, y: 0, width: 100, height: 100, rotation: 45 })
    assert.closeTo(at45.left, -diag, 1e-8)
    assert.closeTo(at45.right, diag, 1e-8)
    assert.closeTo(at45.top, 0, 1e-8)
    assert.closeTo(at45.bottom, 2 * diag, 1e-8)
  })

  test('clamps page coordinates safely including NaN and infinities', ({ assert }) => {
    assert.equal(clampToPage(-1500, 1000), -1000)
    assert.equal(clampToPage(500, 1000), 500)
    assert.equal(clampToPage(2500, 1000), 2000)
    assert.equal(clampToPage(-Infinity, 1000), -1000)
    assert.equal(clampToPage(Infinity, 1000), 2000)
    assert.equal(clampToPage(Number.NaN, 1000), 0)
  })

  test('converts consistently between page units, millimetres, and typographic points', ({
    assert,
  }) => {
    assert.closeTo(unitsToMm(PAGE_W), 74.25, 1e-10)
    assert.closeTo(unitsToMm(PAGE_H), 105, 1e-10)
    assert.closeTo(mmToUnits(74.25), PAGE_W, 1e-10)
    assert.closeTo(mmToUnits(25.4), ptToUnits(72), 1e-10)
    assert.closeTo(unitsToPt(mmToUnits(25.4)), 72, 1e-10)
  })

  test('maps reading spreads, facing pages, and page sides', ({ assert }) => {
    const flattened = READING_SPREADS.flat().filter((pageId): pageId is PageId => pageId !== null)
    assert.deepEqual(flattened, [...PAGE_IDS])

    assert.isNull(getFacingPageId('front-cover'))
    assert.isNull(getFacingPageId('back-cover'))
    assert.equal(getFacingPageId('p1'), 'p2')
    assert.equal(getFacingPageId('p2'), 'p1')
    assert.equal(getPageSide('front-cover'), 'right')
    assert.equal(getPageSide('p1'), 'left')
    assert.equal(getPageSide('back-cover'), 'left')
  })
})
