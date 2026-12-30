import net from 'node:net'
import { expect, test } from '@playwright/test'

// 192.0.2.1 is reserved for documentation, so nothing is contacted even if the guard is missing.
const outside = ['https://192.0.2.1/', 'http://192.0.2.1/']

test('the browser and the test process cannot reach another host', async ({ page, request, baseURL }) => {
  await page.goto('/privacy.html')
  for (const url of outside) {
    // A new page, since the site's own security policy would refuse the request first.
    const blank = await page.context().newPage()
    await expect(blank.goto(url, { timeout: 5_000 })).rejects.toThrow('ERR_NAME_NOT_RESOLVED')
    await expect(request.get(url, { timeout: 5_000 })).rejects.toThrow('only connect to this machine')
    await expect(fetch(url)).rejects.toThrow()
  }
  expect(() => new net.Socket().connect(5432, 'db.example')).toThrow('only connect to this machine')
  expect((await request.get('/api/health')).status()).toBe(200)
  expect((await fetch(baseURL + '/api/health')).status).toBe(200)
})
