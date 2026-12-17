import { t, useArabic, toggleLanguage } from './lang'
import { useState } from 'react'
import { Mic, Sparkles } from 'lucide-react'
import { api, testMic, browserMode } from './io'
import { empty, openaiSpeechDefaults, type Settings } from '../shared-code/model'
import { deviceOnly } from './device'
import { models, speech as directSpeech } from './deviceProviders'
const speech: Record<string, string[]> = {
  ...directSpeech,
  ...(!deviceOnly
    ? {
        'OpenAI Realtime': [openaiSpeechDefaults.url, openaiSpeechDefaults.sttModel],
        'Custom WebSocket': ['', ''],
      }
    : {}),
}
export function ProviderForm({
  config,
  save,
  notify,
  stats,
}: {
  config: Settings
  save: (s: Settings) => void
  notify: (s: string) => void
  stats: { calls: number; errors: number; ms: number }
}) {
  useArabic()
  const [c, set] = useState<Settings & { key?: string; speechKey?: string }>(config),
    [working, setWork] = useState(false)
  const [status, message] = useState('')
  const patch = (o: Partial<typeof c>) => {
    message('')
    set({ ...c, ...o })
  }
  // The server environment holds the key while this provider and endpoint stay as saved and no key is typed.
  const serverKey = config.serverModel && !c.key && c.engine === config.engine && c.base === config.base
  const serverSpeechKey =
    config.serverSpeech && !c.speechKey && c.speech === config.speech && c.url === config.url
  const useModelKey = c.speech === c.engine && ['OpenAI', 'Gemini'].includes(c.engine)
  const field = (label: string, k: keyof typeof c, ph = '', secret = false) => (
    <label>
      {t(label)}
      <input
        autoComplete="off"
        type={secret ? 'password' : 'text'}
        value={String(c[k] ?? '')}
        onChange={(e) => patch({ [k]: e.target.value })}
        placeholder={t(ph)}
      />
    </label>
  )
  async function apply(test = '') {
    setWork(true)
    message('')
    try {
      const result = await api('settings', c)
      save(result)
      set(result)
      if (test === 'model') {
        const start = performance.now()
        await api('interpret', { graph: empty(), text: 'We have one warehouse.' })
        message(t('Model connected ·') + ' ' + Math.round(performance.now() - start) + ' ' + t('ms'))
      } else if (test === 'speech') message(await testMic(result))
      else {
        message('Settings saved.')
        notify('Settings saved.')
      }
    } catch (e: any) {
      message(e.message)
    } finally {
      setWork(false)
    }
  }
  return (
    <>
      {deviceOnly && (
        <p>
          {t(
            'Forma saves keys, projects and transcripts in this browser. Selected providers receive your requests directly and may retain data or charge for use. Only enter keys on a site you trust.',
          )}
        </p>
      )}
      <hr />
      <h3>
        <Sparkles size={16} /> {t('AI interpretation')}
      </h3>
      <p>
        {config.hasKey
          ? t('Connected configuration ·') +
            ' ' +
            config.model +
            (config.serverModel ? ' · ' + t('server key') : '')
          : t('Local rules are active. Add a model for full AI interpretation.')}
      </p>
      <label>
        {t('Provider')}
        <select
          value={c.engine}
          onChange={(e) => {
            const engine = e.target.value
            patch({ engine, base: models[engine][0], model: models[engine][1], key: '' })
          }}
        >
          {Object.keys(models)
            .filter((m) => deviceOnly || m !== 'Local')
            .map((m) => (
              <option key={m} value={m}>
                {m === 'Compatible' ? t('OpenAI-compatible') : m === 'Local' ? t('Local rules') : m}
              </option>
            ))}
        </select>
      </label>
      {c.engine !== 'Local' && (
        <>
          {(!deviceOnly || c.engine === 'Compatible') &&
            field('Base URL', 'base', 'https://provider.example/v1')}
          {field('Model ID', 'model', 'Model name')}
          {field(
            'API key',
            'key',
            serverKey
              ? 'Provided by the server'
              : config.hasKey && c.key === undefined
                ? '•••••••• (saved)'
                : 'Provider API key',
            true,
          )}
          {config.hasKey && !config.serverModel && c.key === undefined && (
            <button
              className="textButton"
              onClick={() =>
                patch({
                  key: '',
                  ...(deviceOnly ? { engine: 'Local', base: '', model: '' } : {}),
                  ...(config.usesModelKey && c.speechKey === undefined
                    ? { speech: 'Browser', url: '', sttModel: '', speechKey: '' }
                    : {}),
                })
              }
            >
              {t('Clear saved key on save')}
            </button>
          )}
        </>
      )}
      <label>
        {t('Canvas labels')}
        <select value={c.labels} onChange={(e) => patch({ labels: e.target.value })}>
          <option value="Match speaker">{t('Match speaker')}</option>
          <option value="English">{t('English')}</option>
          <option value="Arabic">{t('Arabic')}</option>
        </select>
      </label>
      <hr />
      <h3>
        <Mic size={16} /> {t('Speech recognition')}
      </h3>
      <p>
        {c.speech === 'Browser' || (!deviceOnly && c.speech === config.speech && browserMode(config))
          ? t(
              'Using browser speech recognition where supported. Your browser may send audio to its own speech service.',
            )
          : t('Using') +
            ' ' +
            t(c.speech) +
            (serverSpeechKey ? ' · ' + t('server key') : '') +
            t('. Raw audio is not saved by Forma.')}
      </p>
      <label>
        {t('Speech provider')}
        <select
          value={c.speech}
          onChange={(e) => {
            const name = e.target.value
            patch({ speech: name, url: speech[name][0], sttModel: speech[name][1], speechKey: '' })
          }}
        >
          {Object.keys(speech)
            .filter((m) => !config.serverless || Object.hasOwn(directSpeech, m))
            .map((m) => (
              <option key={m} value={m}>
                {t(m)}
              </option>
            ))}
        </select>
      </label>
      {c.speech !== 'Browser' && (
        <>
          {((!deviceOnly && !['Gemini', 'OpenAI'].includes(c.speech)) || c.speech === 'HTTP transcription') &&
            field('Endpoint', 'url', c.speech === 'HTTP transcription' ? 'https://…' : 'wss://…')}
          {field('Speech model', 'sttModel')}
          {field(
            'Speech API key',
            'speechKey',
            serverSpeechKey
              ? 'Provided by the server'
              : !config.usesModelKey && config.hasSpeechKey && c.speechKey === undefined
                ? '•••••••• (configured)'
                : useModelKey
                  ? 'Defaults to model API key'
                  : c.speech === 'OpenAI Realtime'
                    ? 'Defaults to OpenAI key'
                    : 'Speech provider key',
            true,
          )}
          {config.hasSpeechKey &&
            !config.usesModelKey &&
            !config.serverSpeech &&
            c.speechKey === undefined && (
              <button
                className="textButton"
                onClick={() =>
                  patch(
                    !useModelKey && (deviceOnly || ['Gemini', 'OpenAI'].includes(c.speech))
                      ? { speech: 'Browser', url: '', sttModel: '', speechKey: '' }
                      : { speechKey: '' },
                  )
                }
              >
                {t('Clear speech key on save')}
              </button>
            )}
        </>
      )}
      {field('Language hint (ISO code)', 'language', 'Automatic · e.g. en, ar, fr')}
      <label>
        {t('Project vocabulary')}
        <textarea
          placeholder={t('Bonze Cafe, Jumeirah…')}
          value={c.vocabulary}
          onChange={(e) => patch({ vocabulary: e.target.value })}
        />
      </label>
      {!deviceOnly && (
        <p>
          {t(
            'Keys are encrypted on the server. Custom provider hostnames must be enabled by your server administrator.',
          )}
        </p>
      )}
      <button className="primary" disabled={working} onClick={() => apply()}>
        {t('Save settings')}
      </button>
      <div className="row">
        <button className="btn" disabled={working || c.engine === 'Local'} onClick={() => apply('model')}>
          {t('Save & test AI')}
        </button>
        <button className="btn" disabled={working} onClick={() => apply('speech')}>
          {t('Save & test STT')}
        </button>
      </div>
      {status && <p role="status">{t(status)}</p>}
      <small>
        {t('This session ·')} {stats.calls} {t('model calls ·')} {stats.errors} {t('errors · Last')}{' '}
        {stats.ms} {t('ms')}
      </small>
    </>
  )
}
