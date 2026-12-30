import { Color } from 'three'

export const INK = '#0e1020'
export const INDIGO = '#1c2040'
export const PARCHMENT = '#f4ead2'
export const AMBER = '#ffb547'
export const TEAL = '#4fd1b0'
export const EMBER = '#ff6b57'
export const WOOD = '#8a5a3a'
export const WOOD_DARK = '#4f3226'
export const STONE = '#8d8fa8'
export const STONE_DARK = '#5d5f7d'

export interface HousePalette {
  wall: string
  timber: string
  roof: string
  accent: string
}

export const HOUSE_PALETTES: readonly HousePalette[] = [
  { wall: '#efdcb8', timber: '#5a3828', roof: '#3f7f86', accent: '#e8744f' },
  { wall: '#e9c9b1', timber: '#4a2f3a', roof: '#7a4a86', accent: '#58b7a0' },
  { wall: '#f0e3c8', timber: '#6b4229', roof: '#c25a3e', accent: '#3d8b9a' },
  { wall: '#cfdcc6', timber: '#44382c', roof: '#4c6d4a', accent: '#e8a13f' },
  { wall: '#d5d3e6', timber: '#3a3352', roof: '#4a56a0', accent: '#f0a35a' },
  { wall: '#f2cfa6', timber: '#5c3b22', roof: '#9c3d4a', accent: '#f2d06b' },
]

export const DOOR_COLORS = ['#c2553f', '#3d7f8c', '#c98a35', '#6b5a9e', '#4d8a5f', '#a34a6b', '#40699e'] as const

export type Setting = 'outside' | 'inside' | 'arena'

export interface Mood {
  colors: {
    skyTop: Color
    skyMid: Color
    skyLow: Color
    fog: Color
    hill: Color
    hemiSky: Color
    hemiGround: Color
    sun: Color
    rim: Color
    view: Color
  }
  levels: {
    fogNear: number
    fogFar: number
    hemi: number
    sun: number
    rim: number
    glow: number
    halo: number
    lamp: number
    stars: number
    exposure: number
    bloom: number
    paper: number
    day: number
  }
}

type ColorHexes = Record<keyof Mood['colors'], string>

function mood(colors: ColorHexes, levels: Mood['levels']): Mood {
  const converted = Object.fromEntries(Object.entries(colors).map(([key, hex]) => [key, new Color(hex)]))
  return { colors: converted as Mood['colors'], levels }
}

export const MOODS: Record<Setting, { dark: Mood; light: Mood }> = {
  outside: {
    dark: mood(
      { skyTop: '#080a1e', skyMid: '#232a63', skyLow: '#8a5f8f', fog: '#2c2f5e', hill: '#1a1d42', hemiSky: '#6f82ee', hemiGround: '#2e2446', sun: '#9fb4ff', rim: '#7f9bff', view: '#6d82e8' },
      { fogNear: 26, fogFar: 125, hemi: 0.95, sun: 1.75, rim: 0.42, glow: 2.4, halo: 0.75, lamp: 1, stars: 1, exposure: 1.12, bloom: 0.55, paper: 0.35, day: 0 },
    ),
    light: mood(
      { skyTop: '#1f6fc4', skyMid: '#6db4e4', skyLow: '#ffb14e', fog: '#ffc478', hill: '#b3805c', hemiSky: '#cfdcff', hemiGround: '#a8804c', sun: '#ffb866', rim: '#ffe2ae', view: '#ffe6b0' },
      { fogNear: 38, fogFar: 160, hemi: 1.15, sun: 4.6, rim: 0.28, glow: 1.15, halo: 0.14, lamp: 0.12, stars: 0, exposure: 1.05, bloom: 0.16, paper: 0.1, day: 1 },
    ),
  },
  inside: {
    dark: mood(
      { skyTop: '#0b0d1c', skyMid: '#0b0d1c', skyLow: '#0b0d1c', fog: '#0b0d1c', hill: '#0b0d1c', hemiSky: '#8d90e0', hemiGround: '#5a3a34', sun: '#ffd2a0', rim: '#7f9bff', view: '#6d86f5' },
      { fogNear: 30, fogFar: 90, hemi: 1.05, sun: 1.5, rim: 0.22, glow: 2.2, halo: 0.55, lamp: 1, stars: 0, exposure: 1.12, bloom: 0.45, paper: 0.42, day: 0 },
    ),
    light: mood(
      { skyTop: '#d9c39b', skyMid: '#d9c39b', skyLow: '#d9c39b', fog: '#d9c39b', hill: '#d9c39b', hemiSky: '#fff3dc', hemiGround: '#c09a6a', sun: '#ffdca6', rim: '#fff0cf', view: '#fff1c8' },
      { fogNear: 40, fogFar: 120, hemi: 1.7, sun: 2.5, rim: 0.16, glow: 1.2, halo: 0.14, lamp: 0.25, stars: 0, exposure: 1.1, bloom: 0.14, paper: 0.14, day: 1 },
    ),
  },
  arena: {
    dark: mood(
      { skyTop: '#0a0817', skyMid: '#0a0817', skyLow: '#0a0817', fog: '#140e26', hill: '#0a0817', hemiSky: '#7a6ae0', hemiGround: '#5a2430', sun: '#c9b4ff', rim: '#ff7a5a', view: '#ff8a5c' },
      { fogNear: 22, fogFar: 70, hemi: 1.0, sun: 1.7, rim: 0.5, glow: 2.4, halo: 0.7, lamp: 1.25, stars: 0, exposure: 1.12, bloom: 0.6, paper: 0.35, day: 0 },
    ),
    light: mood(
      { skyTop: '#b99a86', skyMid: '#b99a86', skyLow: '#b99a86', fog: '#b99a86', hill: '#b99a86', hemiSky: '#ffe9d4', hemiGround: '#a06a58', sun: '#ffd0a0', rim: '#ffd2a8', view: '#ffd2a0' },
      { fogNear: 34, fogFar: 100, hemi: 1.45, sun: 2.5, rim: 0.3, glow: 1.4, halo: 0.25, lamp: 0.5, stars: 0, exposure: 0.98, bloom: 0.2, paper: 0.14, day: 1 },
    ),
  },
}

export function copyMood(source: Mood): Mood {
  const colors = Object.fromEntries(Object.entries(source.colors).map(([key, color]) => [key, color.clone()]))
  return { colors: colors as Mood['colors'], levels: { ...source.levels } }
}

export function blendMood(out: Mood, from: Mood, to: Mood, t: number): void {
  for (const key of Object.keys(out.colors) as (keyof Mood['colors'])[])
    out.colors[key].lerpColors(from.colors[key], to.colors[key], t)
  for (const key of Object.keys(out.levels) as (keyof Mood['levels'])[])
    out.levels[key] = from.levels[key] + (to.levels[key] - from.levels[key]) * t
}
