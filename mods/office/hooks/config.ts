import type { PluginOptions } from 'claude-code'

export const DEFAULT_DIR = '/Users/jakkaphan.c/code/custom-claude'
export type Config = { officeDir: string; port: number; statusLine: boolean }

export function config(o: PluginOptions): Config {
  const port = Number(o.port)
  return {
    officeDir: String(o.officeDir || DEFAULT_DIR).trim().replace(/\/+$/, '') || '/',
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 8765,
    statusLine: o.statusLine !== 'off',
  }
}
