import type { Config } from './db.js'
import { anthropicDefaults } from '../shared-code/model.js'
const host = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
export const isSoniox = (url: string) => /(^|\.)soniox\.com$/.test(host(url))
/**
 * Which workspaces may fall back to the provider keys in the server environment
 * (ANTHROPIC_API_KEY, SONIOX_API_KEY). SERVER_KEYS=all (default) | team | off.
 * The keys never leave the server; a guest only gets the results of calls made with them.
 */
export function serverKeysAllowed(owner: string) {
  const mode = (process.env.SERVER_KEYS || 'all').trim().toLowerCase()
  return mode === 'all' || (mode === 'team' && owner === 'team')
}
/** Models the server's Anthropic key pays for: SERVER_MODELS (comma-separated), default Claude Haiku 5.5. */
export const serverModels = () =>
  (process.env.SERVER_MODELS || anthropicDefaults.model)
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean)
const serverAnthropic = (c: Config) =>
  !c.key &&
  !!c.shared &&
  !!process.env.ANTHROPIC_API_KEY &&
  c.engine === 'Anthropic' &&
  host(c.base) === 'api.anthropic.com'
/** Key for the language model: the workspace's own key, else the server's Anthropic key for an allowed model. */
export function llmKey(c: Config) {
  if (c.key) return c.key
  return serverAnthropic(c) && serverModels().includes(c.model) ? (process.env.ANTHROPIC_API_KEY ?? '') : ''
}
/** Why the server's Anthropic key cannot be used for this configuration, when the model is the reason. */
export function modelRefused(c: Config) {
  if (serverAnthropic(c) && !serverModels().includes(c.model))
    return 'The server key covers ' + serverModels().join(', ') + ' only. Choose it or enter your own key.'
}
/** Key for speech recognition: the workspace's speech key, else the server's Soniox key, else a shared OpenAI key. */
export function sttKey(c: Config) {
  if (c.speechKey) return c.speechKey
  if (c.speech === 'Soniox') return c.shared && isSoniox(c.url) ? (process.env.SONIOX_API_KEY ?? '') : ''
  if (c.speech === c.engine && ['OpenAI', 'Gemini'].includes(c.engine)) return c.key
  return c.engine === 'OpenAI' && c.speech === 'OpenAI Realtime' ? c.key : ''
}
export const llmReady = (c: Config) => !!llmKey(c) || c.engine === 'Compatible'
export const speechReady = (c: Config) =>
  !!sttKey(c) || ['Custom WebSocket', 'HTTP transcription'].includes(c.speech)
/** True when the server environment, not the workspace, supplies the key. */
export const serverModel = (c: Config) => !c.key && !!llmKey(c)
export const serverSpeech = (c: Config) => !c.speechKey && c.speech === 'Soniox' && !!sttKey(c)
