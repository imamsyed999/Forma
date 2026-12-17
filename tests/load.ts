import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { sample } from '../shared-code/model'
const b = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const p = sample()
  const nodes = Array.from({ length: 300 }, (_, i) => ({
    ...p.nodes[0],
    id: 'n' + i,
    name: 'Process ' + i,
    kind: 'process',
    x: (i % 20) * 355,
    y: Math.floor(i / 20) * 260,
  }))
  const edges = Array.from({ length: 500 }, (_, i) => ({
    ...p.edges[0],
    id: 'e' + i,
    fields: [],
    name: 'Feeds',
    from: 'n' + (i % 280),
    to: 'n' + ((i + (i < 280 ? 20 : 21)) % 300),
  }))
  await page.route('**/api/init', (route) =>
    route.fulfill({
      json: {
        project: {
          id: 'stress',
          name: 'Stress test',
          rev: 1,
          graph: { nodes, edges, questions: [], log: [] },
        },
        config: {},
        list: [],
        user: { name: 'Test' },
        guest: true,
      },
    }),
  )
  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3000')
  await page.locator('.entity').first().waitFor()
  if (await page.locator('[aria-label="Saved on this device"]').count()) {
    await page.getByRole('button', { name: 'Bonze Cafe' }).click()
    await page.locator('input[type=file][accept=".json"]').setInputFiles({
      name: 'stress.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ name: 'Stress test', graph: { nodes, edges, questions: [], log: [] } }),
      ),
    })
  }
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.entity, .chip').length === 300 &&
      document.querySelectorAll('.react-flow__edge').length === 500,
    undefined,
    { timeout: 16000 },
  )
  console.log('Canvas mounted 300 nodes and 500 connections.')
  await page.getByTitle('Zoom in').click()
  await page.waitForTimeout(900)
  await page.getByTitle('Fit canvas (0)').click()
  await page.waitForTimeout(900)
  assert.deepEqual(errors, [])
  console.log('Stress interactions completed')
} finally {
  await b.close()
}
