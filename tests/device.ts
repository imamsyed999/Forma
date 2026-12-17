import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'

const base = process.env.TEST_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  const errors: string[] = [],
    calls: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url())
    if (u.origin === new URL(base).origin) {
      if (
        u.pathname.startsWith('/api') ||
        req.method() !== 'GET' ||
        JSON.stringify(req.headers()).includes('demo-key')
      ) {
        errors.push(u.pathname)
        return route.abort()
      }
      return route.continue()
    }
    const gemini = u.hostname === 'generativelanguage.googleapis.com'
    if (!gemini && u.hostname !== 'api.openai.com') {
      errors.push(u.hostname)
      return route.abort()
    }
    const headers = req.headers()
    const body = req.postData() || ''
    if (
      gemini
        ? headers['x-goog-api-key'] !== 'demo-key-google'
        : headers.authorization !== 'Bearer demo-key-openai'
    )
      errors.push('Wrong credential')
    const audio = gemini ? body.includes('inlineData') : u.pathname.endsWith('/audio/transcriptions')
    if (audio && gemini) {
      const data = JSON.parse(body).contents[0].parts[1].inlineData
      if (
        data.mimeType !== 'audio/wav' ||
        Buffer.from(data.data, 'base64').toString('ascii', 0, 4) !== 'RIFF'
      )
        errors.push('Invalid WAV')
    }
    calls.push((gemini ? 'Gemini' : 'OpenAI') + (audio ? ' audio' : ' model'))
    const result = audio
      ? { text: 'Test' }
      : body.includes('live screen designer')
        ? { pages: [], roles: [], crud: [], remove: [], questions: [] }
        : { nodes: [], edges: [], questions: [] }
    const text = JSON.stringify(result)
    await route.fulfill({
      json: gemini
        ? { candidates: [{ content: { parts: [{ text }] } }] }
        : audio
          ? result
          : { choices: [{ message: { content: text } }] },
    })
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
  const selects = page.locator('aside select')
  const model = selects.first(),
    speech = selects.last()
  const status = page.locator('aside [role=status]')
  // Feed a tone through the real AudioWorklet, followed by enough silence to commit a clip.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext()
      const output = audio.createMediaStreamDestination()
      const tone = audio.createOscillator()
      tone.connect(output)
      tone.start(audio.currentTime + 0.25)
      tone.stop(audio.currentTime + 1.25)
      return output.stream
    }
  })
  await page.goto(base)
  await click('Settings')
  assert.equal(await model.inputValue(), 'Local')
  assert.equal(await speech.inputValue(), 'Browser')
  for (const provider of ['Gemini', 'OpenAI']) {
    await model.selectOption(provider)
    await page
      .locator('aside input[type=password]')
      .first()
      .fill(provider === 'Gemini' ? 'demo-key-google' : 'demo-key-openai')
    await speech.selectOption(provider)
    await click('Save & test STT')
    await status.filter({ hasText: 'accepted an audio clip' }).waitFor()
    await click('Save & test AI')
    await status.filter({ hasText: 'Model connected' }).waitFor()
    await page.reload()
    await click('Settings')
    assert.equal(await model.inputValue(), provider)
    assert.equal(await speech.inputValue(), provider)
    assert.equal(await page.locator('aside input[type=password]').first().inputValue(), '')
  }
  assert.deepEqual(calls, [
    'Gemini audio',
    'Gemini model',
    'Gemini model',
    'OpenAI audio',
    'OpenAI model',
    'OpenAI model',
  ])
  await click('Close panel')
  await click('Export')
  const [download] = await Promise.all([page.waitForEvent('download'), click('Project JSON')])
  assert.ok(!(await readFile(await download.path(), 'utf8')).includes('demo-key'))
  await click('Close panel')
  await click('Settings')
  await speech.selectOption('Gemini')
  await page.locator('aside input[type=password]').last().fill('demo-key-google')
  await click('Save settings')
  await status.filter({ hasText: 'Settings saved' }).waitFor()
  await click('Close panel')
  await click('Start speaking')
  await click('Transcript')
  await page.locator('aside').getByText('Test', { exact: true }).waitFor()
  await click('Stop listening')
  assert.deepEqual(calls.slice(6), ['Gemini audio', 'OpenAI model', 'OpenAI model'])
  await click('Close panel')
  await click('Settings')
  await model.selectOption('Local')
  await speech.selectOption('Browser')
  await click('Save settings')
  await status.filter({ hasText: 'Settings saved' }).waitFor()
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage).includes('demo-key'))))
  assert.deepEqual(errors, [])
  console.log(
    'Browser defaults, direct Gemini and OpenAI calls, reload, key removal and export privacy passed.',
  )
} finally {
  await browser.close()
}
