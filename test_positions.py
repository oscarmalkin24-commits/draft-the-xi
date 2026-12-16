"""Position sourcing, pitch swaps and seeded season effects on desktop/touch-sized screens."""
import sys
from urllib.parse import urlencode, urlsplit, urlunsplit
from playwright.sync_api import sync_playwright, expect
base=urlsplit(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8859/')
url=urlunsplit((base.scheme,base.netloc,base.path,urlencode(dict(edition='matchroom',v='3',seed='6',pool='1',shape='4-3-3',mode='squad',**{'from':10,'to':10})),''))

def play(page, swap):
    page.goto(url);page.click('#start');page.click('#spin')
    expect(page.locator('#club')).to_have_text('Manchester United')
    player=page.locator('.option-card').filter(has_text='Kobbie Mainoo')
    expect(player.locator('.card-position')).to_have_text('CM / CAM')
    player.locator('button.option').click()
    expect(player.locator('.position-sources')).to_have_text('Recorded this season: Source 1 · Source 2')
    player.locator('.place-role').first.click()
    for _ in range(10):
        page.click('#spin');page.locator('button.option').first.click();page.locator('.place-role').first.click()
    pitch=page.locator('#pitch .slot');rating=page.locator('#squad-strength strong').first
    name=[pitch.nth(i).locator('.name').inner_text() for i in (1,10)]
    original=int(rating.inner_text())
    if swap:
        page.click('#swap-positions');pitch.nth(1).click();pitch.nth(10).click()
        assert [pitch.nth(i).locator('.name').inner_text() for i in (1,10)]==name[::-1]
        assert int(rating.inner_text())<original-4
        for i in (1,10):expect(pitch.nth(i).locator('.slot-fit')).to_contain_text('OOP')
    page.click('#watch-season');page.locator('#stage-actions').get_by_role('button',name='Watch the season →').click();expect(page.locator('#swap-positions')).to_be_hidden()
    for i in range(38):page.click('#watch-next')
    assert page.locator('#fixtures li').count()==38
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    return page.locator('#fixtures li').all_text_contents()

with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']); errors=[]
    for cfg in ({},p.devices['iPhone 13']):
        page=b.new_context(**cfg,reduced_motion='reduce').new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        assert play(page,False)!=play(page,True)
        page.context.close()
    assert not errors,errors
    print('Desktop and touch-sized: Mainoo club-season positions and citations shown; tap-two swap updated slots and lowered ratings; same seed after swap changed full 38-match replay.')
