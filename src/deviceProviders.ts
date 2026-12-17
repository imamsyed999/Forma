import {
  defaults,
  browserDefaults,
  sonioxDefaults,
  anthropicDefaults,
  openaiDefaults,
  type Settings,
  type Graph,
} from '../shared-code/model'
import type { Options } from '../shared-code/inference'
import { geminiBase, geminiModel, openaiAudio, requestJson, transcribeClip } from '../shared-code/providers'

export const models: Record<string, string[]> = {
  Local: ['', ''],
  Gemini: [geminiBase, geminiModel],
  OpenAI: [openaiDefaults.base, openaiDefaults.model],
  Anthropic: [anthropicDefaults.base, anthropicDefaults.model],
  Compatible: ['', ''],
}
export const speech: Record<string, string[]> = {
  Browser: ['', ''],
  Gemini: [geminiBase, geminiModel],
  OpenAI: [openaiAudio, 'gpt-4o-mini-transcribe'],
  Soniox: [sonioxDefaults.url, sonioxDefaults.sttModel],
  'HTTP transcription': ['', ''],
}

const storageKey = 'forma.providers.v1'
type Input = Settings & { key?: string; speechKey?: string }
type Config = Settings & { key: string; speechKey: string }
const initial: Config = {
  ...defaults,
  ...browserDefaults,
  engine: 'Local',
  base: '',
  model: '',
  key: '',
  speechKey: '',
}
let current = initial
function speechKey(c: Config) {
  return c.speechKey || (c.engine === c.speech && ['Gemini', 'OpenAI'].includes(c.engine) ? c.key : '')
}
function summary(c: Config): Settings {
  const { key, speechKey: secret, ...settings } = c
  return {
    ...settings,
    usesModelKey: !secret && !!speechKey(c),
    hasKey: !!key || settings.engine === 'Compatible',
    hasSpeechKey: !!speechKey(c) || settings.speech === 'HTTP transcription',
  }
}
function endpoint(value: string, preset: string) {
  if (preset && value !== preset) throw Error('Select a custom provider for this endpoint')
  const u = new URL(value)
  if (!preset && (u.protocol !== 'https:' || u.username || u.password || u.origin === location.origin))
    throw Error('Use a separate HTTPS provider endpoint.')
}
function validate(c: Config) {
  if (!Object.hasOwn(models, c.engine) || !Object.hasOwn(speech, c.speech)) throw Error('Unknown provider.')
  if (c.engine !== 'Local') {
    endpoint(c.base, models[c.engine][0])
    if (!c.model.trim() || (!c.key && c.engine !== 'Compatible')) throw Error('Enter a model and API key.')
  }
  if (c.speech !== 'Browser') {
    endpoint(c.url, speech[c.speech][0])
    if (!c.sttModel.trim() || (!speechKey(c) && c.speech !== 'HTTP transcription'))
      throw Error('Enter a speech model and API key.')
  }
}
export function loadSettings() {
  const saved = localStorage.getItem(storageKey)
  try {
    current = saved ? JSON.parse(saved) : initial
    validate(current)
  } catch {
    // A damaged or obsolete credential record must not lock users out of their projects.
    current = initial
  }
  return summary(current)
}
export function saveSettings(input: Input) {
  const { engine, base, model, speech, url, sttModel, language, labels, vocabulary } = input
  const next = {
    engine,
    base,
    model,
    speech,
    url,
    sttModel,
    language,
    labels,
    vocabulary,
    key:
      engine === 'Local'
        ? ''
        : (input.key?.trim() ?? (engine === current.engine && base === current.base ? current.key : '')),
    speechKey:
      speech === 'Browser'
        ? ''
        : (input.speechKey?.trim() ??
          (speech === current.speech && url === current.url ? current.speechKey : '')),
  }
  validate(next)
  localStorage.setItem(storageKey, JSON.stringify(next))
  current = next
  return summary(next)
}
export async function deviceInterpret(
  body: { graph: Graph; text: string; partial?: boolean; focus?: string },
  options: Options = {},
) {
  const c = current
  if (!summary(c).hasKey) throw Error('Set a model key first')
  const { inferWith } = await import('../shared-code/inference')
  return inferWith(
    (job, statement, opts) => requestJson(c, c.key, job, statement, opts),
    body.graph,
    body.text,
    { partial: body.partial, focus: body.focus, ...options },
  )
}
export function deviceTranscriber() {
  const c = current
  return async (file: Blob) => ({ text: await transcribeClip(c, speechKey(c), file) })
}
export function deviceSession() {
  const { url, sttModel: model, language, vocabulary } = current
  if (current.speech !== 'Soniox') throw Error('Configure Soniox speech recognition in Settings.')
  return { url, model, language, vocabulary, key: speechKey(current) }
}
