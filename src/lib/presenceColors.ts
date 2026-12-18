const registry = new Map<string, string>()
let counter = 0

function generateColor(index: number): string {
  // Golden-angle rotation across the hue wheel gives maximally distinct colors
  const hue = (index * 137.508) % 360
  const saturation = 65
  const lightness = 58

  // HSL → RGB
  const s = saturation / 100
  const l = lightness / 100
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + hue / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  const r = Math.round(f(0) * 255)
  const g = Math.round(f(8) * 255)
  const b = Math.round(f(4) * 255)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

export function hashUserId(id: string): string {
  if (!registry.has(id)) {
    registry.set(id, generateColor(counter++))
  }
  return registry.get(id)!
}
