const { chromium } = require('playwright');
const path = require('path');
const dir = __dirname;
(async () => {
  const b = await chromium.launch();
  const url = 'file://' + path.join(dir, 'card.html');
  for (const ed of ['standard', 'christmas']) {
    const p = await b.newPage({ viewport: { width: 600, height: 408 }, deviceScaleFactor: 1875 / 600 });
    await p.goto(url);
    await p.evaluate(e => { if (e === 'christmas') document.body.classList.add('xmas'); }, ed);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    await p.pdf({ path: path.join(dir, `Aiken-Web-Refresh-4x6-${ed}.pdf`), width: '6.25in', height: '4.25in', printBackground: true, preferCSSPageSize: true });
    const pages = await p.$$('.page');
    const sides = ['front', 'back'];
    for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(dir, `${ed}-${sides[i]}-bleed.png`) });
    await p.close();
  }
  await b.close();
  console.log('rendered');
})();
