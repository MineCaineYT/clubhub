// Run from the repository root with Node and Playwright. Never contacts the school database.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const url = pathToFileURL(path.resolve('index.html')).href
const titles = ['Теннис', 'Шахматы', 'Китайский язык']
const courses = titles.map((ru, i) => ({
  id:['table','chess','chinese'][i], category:['sport','strategy','language'][i],
  title:{ru, ky:['Стол тенниси','Шахмат','Кытай тили'][i]},
  teacher:'Тренер ' + i, description:{ru:'Описание',ky:'Сүрөттөмө'}
}))
const schedule = Object.fromEntries(courses.map(({id}, i) => [id, {
  days:i === 0 ? 5 : 1, room:{ru:'Зал',ky:'Зал'}, capacity:15,
  start:i === 2 ? '17:10' : '16:10', end:i === 2 ? '18:00' : '17:10'
}]))
async function run() {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined})
  try {
    const p = await browser.newPage({reducedMotion:'reduce'})
    p.setDefaultTimeout(4000)
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    let offline = false
    await p.route(/^https?:/, route => {
      const endpoint = route.request().url().split('clubhub_').pop()
      if (offline) return route.abort()
      if (endpoint === 'catalog') return route.fulfill({json:{data:{courses,schedule,counts:{chinese:15}}}})
      if (endpoint === 'teacher_contact') return route.fulfill({json:{}})
      if (['recent_applications','roster'].includes(endpoint)) return route.fulfill({json:[]})
      errors.push(endpoint)
      return route.abort()
    })
    const nav = i => p.locator('nav button').nth(i).click()
    const count = async n => assert.equal(await p.locator('.course').count(), n)
    await p.goto(url)
    await p.waitForSelector('.course')
    await count(3)
    await p.locator('.search input').fill('Шахмат')
    await count(1)
    await p.locator('.search input').fill('')
    await p.locator('.chips button').nth(1).click()
    await count(1)
    await p.locator('.chips button').first().click()
    for (const button of await p.locator('.bookmark').all()) await button.click()
    await nav(2)
    assert.match(p.url(),/panel=saved/)
    await p.reload()
    await p.waitForSelector('.plan-switch')
    await count(3)
    await p.locator('.plan-switch button').click()
    assert.equal(await p.locator('.overlap').count(),2)
    await p.locator('.filter').click()
    await p.locator('.modal input[type=checkbox]').click()
    assert.match(await p.locator('.modal .primary').innerText(),/\(2\)/)
    await p.locator('.modal .primary').click()
    assert.equal(await p.locator('.school-day button').count(),3)
    await nav(1)
    assert.equal(await p.locator('.school-day button').count(),4)
    await p.locator('.school-day button').first().click()
    await p.getByRole('button',{name:'Записаться',exact:true}).click()
    await p.waitForSelector('[name=given_name]')
    assert.equal(await p.locator('[name=school_class]').getAttribute('placeholder'), '7A, 9B, 11C')
    await p.keyboard.press('Escape')
    await p.locator('.timetable > button').click()
    await p.waitForSelector('.group-rolls')
    await p.goBack()
    await p.waitForSelector('.school-day')
    await nav(3)
    await p.waitForSelector('.recent-apps')
    await nav(4)
    await p.locator('.roster-picker select').selectOption('table')
    await p.locator('.admin-link').click()
    await p.waitForSelector('input[type=password]')
    await nav(0)
    for (const lang of ['ru','ky']) {
      if (lang === 'ky') {
        await p.locator('.theme-button').click()
        await p.locator('.language button').last().click()
      }
      for (const width of [320, 390, 620, 768, 1024, 1080, 1440]) {
        await p.setViewportSize({width,height:850})
        for (const i of [0,1,2,3,4]) {
          await nav(i)
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, lang+' '+width+' panel '+i)
        }
      }
    }
    await nav(2)
    if (await p.locator('.school-day').count()) await p.locator('.plan-switch button').click()
    await p.locator('.bookmark').first().click()
    await count(2)
    offline = true
    await p.goto(url)
    await p.waitForSelector('.warning')
    await p.waitForSelector('.empty .primary')
    offline = false
    await p.locator('.empty .primary').click()
    await p.waitForSelector('.course')
    assert.deepEqual(errors,[])
    console.log('ClubHub browser checks passed')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
