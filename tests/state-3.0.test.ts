import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build'
import { composite, lstar } from '../src/model/color/math'
import { deriveState } from '../src/model/color/state'
import { STATE_ALPHA, STATE_INK } from '../src/model/color/targets'

describe('core 3.0 · 状态叠墨：材料 + 统一 alpha + 按底选墨', () => {
  it('统一 alpha 阶梯：disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%', () => {
    expect(STATE_ALPHA).toEqual({ disabled: 0.035, hover: 0.065, selected: 0.095, pressed: 0.125 })
    expect(STATE_INK).toEqual({ dark: '#000000', light: '#FFFFFF' })
  })

  it('按底选墨：底 L* ≥ 50 用黑墨，否则白墨', () => {
    expect(lstar('#808080')).toBeGreaterThanOrEqual(50)
    expect(deriveState('#808080', 'hover').ink).toBe('#000000')
    expect(lstar('#707070')).toBeLessThan(50)
    expect(deriveState('#707070', 'hover').ink).toBe('#FFFFFF')
  })

  it('solid = 墨叠底，同一 alpha 深浅一致', () => {
    for (const step of ['disabled', 'hover', 'selected', 'pressed'] as const) {
      for (const base of ['#EEEEEE', '#0B0B0B', '#808080', '#707070']) {
        const result = deriveState(base, step)
        expect(result.alpha).toBe(STATE_ALPHA[step])
        expect(result.solid).toBe(composite(result.ink, STATE_ALPHA[step], base))
      }
    }
  })

  it('mix 输出可直接写的 CSS 叠墨配方', () => {
    expect(deriveState('#EEEEEE', 'hover').mix).toBe('color-mix(in oklab, #000000 6.5%, transparent)')
    expect(deriveState('#0B0B0B', 'pressed').mix).toBe('color-mix(in oklab, #FFFFFF 12.5%, transparent)')
  })

  it('树里带材料：state.ink / state.amount / 同侧四态', () => {
    const state = (buildCore().tree.color as Record<string, any>).state
    expect(state.ink.dark.$value.hex).toBe('#000000')
    expect(state.ink.light.$value.hex).toBe('#FFFFFF')
    for (const [step, alpha] of Object.entries(STATE_ALPHA)) {
      expect(state.amount[step].$value).toBeCloseTo(alpha, 4)
      expect(state[step].$value.light.hex).toBe('#000000')
      expect(state[step].$value.dark.hex).toBe('#FFFFFF')
      expect(state[step].$value.light.alpha).toBeCloseTo(alpha, 4)
      expect(state[step].$value.dark.alpha).toBeCloseTo(alpha, 4)
    }
  })
})
