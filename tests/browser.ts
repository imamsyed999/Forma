import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { stat } from 'node:fs/promises'
const base = process.env.TEST_URL || 'http://127.0.0.1:3000'
const b = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-fake-device-for-media-stream'],
})
const p = await b.newPage({ viewport: { width: 1366, height: 850 }, permissions: ['microphone'] })
p.setDefaultTimeout(6500)
const errors: string[] = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text().slice(0, 200))
})
p.on('response', (r) => {
  if (r.status() >= 400) console.error(r.status(), r.url())
})
const btn = (name: string) => p.getByRole('button', { name, exact: true })
const click = (name: string) => btn(name).first().click()
const close = () => click('Close panel')
const input = p.getByLabel('Describe a requirement')
const enter = async (s: string) => {
  await input.fill(s)
  await input.press('Enter')
  await p.waitForSelector('[title="Saved"]')
}
try {
  await p.addInitScript(`(()=>{
 class Recognition{
 start(track){
 if(track.kind!=='audio'||track.readyState!=='live') throw Error('Expected live microphone')
 window.testTrack=track
 const event=(text,isFinal)=>({resultIndex:0,results:[{0:{transcript:text},isFinal}]})
 setTimeout(()=>this.onresult?.(event('Add a manager',false)),100)
 setTimeout(()=>this.onresult?.(event('Add a manager',true)),900)
 }
 stop(){this.onend?.()}
 }
 Object.assign(window,{SpeechRecognition:Recognition})
 })()`)
  await p.goto(base)
  await p.locator('.entity').first().waitFor()
  assert.equal(await p.locator('.entity').count(), 4)
  const x = await p.locator('.entity.v2 h2').first().boundingBox()
  await enter('Actually, the second branch receives only 5 kg of sweets.')
  await p.locator('.v2 .field b').getByText('5 kg').waitFor()
  assert.deepEqual(await p.locator('.entity.v2 h2').first().boundingBox(), x)
  await click('Undo (Ctrl Z)')
  await p.locator('.v2 .field b').getByText('10 kg').waitFor()
  await click('Redo (Ctrl Shift Z)')
  await p.waitForSelector('[title="Saved"]')
  await p.reload()
  await p.locator('.v2 .field b').getByText('5 kg').waitFor()
  console.log('saved, reload, undo and redo passed')
  await click('Transcript')
  await p
    .locator('aside')
    .getByText(/actually, the second/i)
    .waitFor()
  await close()
  if (await p.locator('[aria-label="Saved on this device"]').count()) {
    assert.equal(await btn('Share').count(), 0)
    await enter('The second branch receives 8 kg of sweets.')
  } else {
    await click('Share')
    await click('Create viewer link')
    const link = await p.getByLabel('Link', { exact: true }).inputValue()
    const watch = await b.newPage()
    watch.setDefaultTimeout(6000)
    await watch.goto(link)
    await watch.locator('.v2 .field b').getByText('5 kg').waitFor()
    assert.equal(await watch.getByText('Transcript').count(), 0)
    await close()
    await enter('The second branch receives 8 kg of sweets.')
    await watch.locator('.v2 .field b').getByText('8 kg').waitFor()
    await click('Share')
    await click('Revoke viewer access')
    await watch.getByText('This link is no longer active.').waitFor()
    await close()
    console.log('viewer streaming and revocation passed')
  }
  await click('Export')
  for (const name of ['Markdown (.md)', 'Project JSON', 'PNG image', 'SVG image']) {
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), click(name)])
    const file = await download.path()
    if (name === 'PNG image') await download.saveAs('/tmp/forma-export.png')
    console.log(name, (await stat(file)).size)
  }
  await close()
  await click('Details for Downtown')
  await p.getByText('Delivery from', { exact: false }).first().click()
  await p.locator('aside fieldset input').nth(2).fill('9 kg')
  await p.locator('aside fieldset input').nth(2).blur()
  await close()
  await p.locator('.branch.v1 .field b').getByText('9 kg').waitFor()
  await click('Auto layout')
  await p.waitForTimeout(1300)
  assert.equal(await p.getByText(/Automatic layout unavailable/).count(), 0)
  await click('Settings')
  await p.getByText('AI interpretation', { exact: true }).waitFor()
  await click('Save settings')
  await p.locator('aside').getByText('Settings saved.').waitFor()
  await close()
  await click('Bonze Cafe')
  await click('New project')
  await p.getByText('Describe your system', { exact: true }).waitFor()
  await enter('We have three coffee shop branches.')
  await enter('The central kitchen supplies sweets to every branch.')
  await enter('Every morning we send 10 kilograms of sweets and 20 liters of milk to each branch.')
  await p.waitForTimeout(1000)
  assert.equal(await p.locator('.entity').count(), 4)
  assert.equal(await p.locator('.field b').getByText('20 L').count(), 3)
  await p.screenshot({ path: '/tmp/typed.png' })
  await click('Add card (A)')
  await p.locator('.grid').getByText('Warehouse').click()
  await p.locator('aside input').first().fill('Warehouse North')
  await p.locator('aside input').first().blur()
  await close()
  await p.locator('.entity h2').getByText('Warehouse North').waitFor()
  await click('Version history')
  await click('Replay session')
  await click('End replay')
  await click('Start speaking')
  await p.locator('.draft').first().waitFor()
  await p.locator('.draft').first().waitFor({ state: 'detached' })
  await click('Stop listening')
  assert.equal(await p.evaluate(() => (window as any).testTrack.readyState), 'ended')
  await p.waitForSelector('[title="Saved"]')
  await click('Transcript')
  await p.locator('aside').getByText('Add a manager').waitFor()
  await close()
  await click('Play demo')
  await p.getByText(/walkthrough · 1/i).waitFor()
  await p.getByText(/walkthrough · 5/i).waitFor({ timeout: 19000 })
  await p.waitForTimeout(900)
  await p.screenshot({ path: '/tmp/full.png' })
  await click('End demo')
  assert.equal(await p.locator('.entity, .chip').count(), 7)
  console.log(
    'speech events, session replay, manual edits, typed input, provider form, auto layout, demo passed',
  )
  assert.deepEqual(errors, [])
} catch (e) {
  await p.screenshot({ path: '/tmp/failure.png' })
  console.error(errors)
  throw e
} finally {
  await b.close()
}
