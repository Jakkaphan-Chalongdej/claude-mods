import type { PluginOptions } from 'claude-code'

export type Config = { maskEmail: boolean; blockImages: boolean; allowPaths: string[] }

export function config(o: PluginOptions): Config {
  return {
    maskEmail: o.maskEmail !== 'off',
    blockImages: o.blockImages === 'on',
    allowPaths: String(o.allowPaths ?? '').split(',').map(s => s.trim()).filter(Boolean),
  }
}
