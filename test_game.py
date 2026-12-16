from playwright.sync_api import sync_playwright
import sys
base=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8751/'
def match(page,choices=0):
  d=[]
  for i in range(11):
    page.locator('#spin').click()
    opts=page.locator('.option');opts.first.wait_for();d.append(page.locator('#club').inner_text()+' · '+page.locator('#club-meta').inner_text())
    opts.nth(min(i%3 if choices else 0,opts.count()-1)).click()
    assert page.locator('#counter').inner_text()==f'{i+1} / 11'
  assert len(set(page.locator('.slot.filled strong').all_text_contents()))==11
  page.locator('#sim').click();assert page.locator('#fixtures span').count()==38
  vals=[int(v) for v in page.locator('#scorebox strong').all_text_contents()];assert sum(vals[1:4])==38 and 3*vals[1]+vals[2]==vals[0]
  return d,vals
with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox']); context=browser.new_context(permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce'); desk=context.new_page(); errors=[]; desk.on('pageerror',lambda e:errors.append(str(e)))
  desk.goto(base,wait_until='load'); assert desk.locator('.chip').count()==12; assert desk.locator('.slot').count()==11
  desk.select_option('#formation','3-5-2'); assert desk.locator('.row').nth(1).locator('.slot').count()==5
  desk.locator('[data-league=ENG-CH]').click(); assert '11 leagues' in desk.locator('#pool-stats').inner_text()
  desk.locator('#copy-link').click(); desk.wait_for_function("document.getElementById('toast').textContent.includes('Challenge link copied') || document.querySelector('.copy-fallback')")
  link=desk.locator('.copy-fallback').input_value() if desk.locator('.copy-fallback').count() else desk.evaluate('navigator.clipboard.readText()'); assert 'pool=' in link and 'shape=3-5-2' in link
  phone=browser.new_context(**p.devices['iPhone 13'],reduced_motion='reduce').new_page(); phone.on('pageerror',lambda e:errors.append(str(e))); phone.goto(link,wait_until='load'); assert phone.locator('#challenge-banner').is_visible();assert phone.locator('#formation').input_value()=='3-5-2'; assert phone.evaluate('document.body.scrollWidth <= window.innerWidth');
  assert not phone.locator('[data-league=ENG-CH]').get_attribute('aria-pressed')=='true'
  if 'localhost' in base: phone.screenshot(path='mobile.png',full_page=True);desk.screenshot(path='desktop.png',full_page=True)
  d,a=match(desk); f,b=match(phone); assert d==f and a==b,(d,f,a,b)
  phone.locator('#copy-score').tap(); phone.wait_for_function("document.getElementById('toast').textContent.length > 0")
  phone.locator('#reset').tap(); assert phone.locator('#counter').inner_text()=='0 / 11' and not phone.locator('#challenge-banner').is_visible()
  assert not errors,errors
  print('Passed desktop and mobile: 12 leagues, formation, shared draft, 22 picks, 2×38 fixtures, copying and reset.',a)
