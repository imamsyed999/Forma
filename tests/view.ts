import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
try {
  const p = await b.newPage()
  p.on('console', (m) => console.log(m.text().slice(0, 200)))
  p.on('pageerror', (m) => console.log(m.toString()))
  await p.goto('http://127.0.0.1:3000')
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(900)
    const scale = await p
      .locator('.react-flow__viewport')
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
    assert.equal(await p.locator('.pct').innerText(), Math.round(scale * 100) + '%')
    console.log(width, height, scale)
    await p.screenshot({ path: '/tmp/view' + width + '.png' })
  }
} finally {
  await b.close()
}
