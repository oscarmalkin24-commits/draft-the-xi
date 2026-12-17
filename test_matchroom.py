"""Two-device Matchroom test, using the public PeerJS service and disposable rooms.
Usage: uv run --no-project --with playwright python test_matchroom.py <url> [artifacts-dir]
"""
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, urlencode
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8894/?edition=matchroom'
artifacts = Path(sys.argv[2]) if len(sys.argv) > 2 else None
if artifacts:
    artifacts.mkdir(parents=True, exist_ok=True)

def capture(page, name):
    if artifacts:
        page.screenshot(path=artifacts / f'{name}.png', animations='disabled')

def picks(page, choice=0):
    for i in range(11):
        page.click('#spin')
        options=page.locator('#options .option')
        options.nth(0).wait_for()
        options.nth(min(choice,options.count()-1)).click()
        page.locator('#pitch .slot:not(:disabled)').first.click()
        expect(page.locator('#counter')).to_have_text(f'{i+1} / 11')
    expect(page.locator('#chem-title')).to_contain_text('Chemistry')
    expect(page.locator('#chem-detail')).to_contain_text('11/11 players')

def kickoff(page, watch=False):
    page.click('#watch-season' if watch else '#sim')
    page.locator('#stage-actions button').first.click()

def review(page):
    for _ in range(6):
        if not page.locator('#splash').is_visible(): break
        button=page.locator('#splash button',has_text='See the full season')
        if button.count() and button.first.is_visible(): button.first.click()
        else: page.locator('#splash').click(position={'x':4,'y':4})
    expect(page.locator('#results')).to_be_visible()

def table(page):
    return [[text.replace(' (you)','') for text in row.locator('td').all_text_contents()]
            for row in page.locator('#mini-table tbody tr').all()]

with sync_playwright() as p:
    browser=p.chromium.launch()
    desktop=browser.new_context(viewport={'width':1240,'height':880},reduced_motion='reduce').new_page()
    phone=browser.new_context(**p.devices['iPhone 13'], reduced_motion='reduce').new_page()
    errors=[]
    for page in (desktop,phone):
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(base,wait_until='domcontentloaded')
    desktop.click('#mp-mini')
    expect(desktop.locator('#live-status')).to_contain_text('Your mini-league is open',timeout=18000)
    code=desktop.locator('#live-code').inner_text()
    phone.click('#open-live')
    phone.fill('#live-input',code)
    phone.click('#live-join-button')
    expect(phone.locator('#live-title')).to_have_text('Mini-league lobby',timeout=18000)
    for page,name in [(desktop,'Test Gaffer'),(phone,'Test Winger')]:
        page.fill('#mini-name',name)
        page.click('#mini-name-form button')
        expect(page.locator('#live-status')).to_have_text(f'Nickname set: {name}')
        page.click('#live-ready')
    expect(desktop.locator('#live-players')).to_contain_text('Test Winger')
    desktop.click('#live-start')
    expect(phone.locator('#room')).to_be_visible(timeout=18000)
    picks(desktop);picks(phone,1)
    phone.locator('#chem-panel').scroll_into_view_if_needed()
    capture(phone,'matchroom-chemistry-mobile')
    kickoff(desktop,watch=True)
    for _ in range(8):
        desktop.click('#watch-next')
        if desktop.locator('#watch-event').is_visible():
            break
    expect(desktop.locator('#watch-event')).to_be_visible()
    expect(desktop.locator('#watch-feed .event-line').first).to_be_visible()
    expect(desktop.locator('#mini-hint')).to_contain_text('1 / 2 XIs locked')
    kickoff(phone)
    review(phone)
    expect(phone.locator('#season-events')).to_be_visible()
    phone.locator('#season-events summary').click()
    expect(phone.locator('#event-recap li')).to_have_count(4)
    expect(phone.locator('#run-trophies [data-trophy=debut]')).to_contain_text('New · First Whistle')
    expect(desktop.locator('#mini-table tbody tr')).to_have_count(2)
    expect(phone.locator('#mini-table tbody tr')).to_have_count(2)
    assert table(desktop)==table(phone)
    assert {row[1] for row in table(phone)}=={'Test Gaffer','Test Winger'}
    assert all(row[2]=='2' for row in table(phone))
    expect(phone.locator('#mini-fixtures li')).to_have_count(2)
    phone.locator('#mini-fixture-wrap summary').click()
    phone.locator('#mini-results').scroll_into_view_if_needed()
    capture(phone,'matchroom-mini-league-mobile')
    assert phone.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    desktop.click('#watch-skip')
    review(desktop)
    expect(desktop.locator('#event-recap li')).to_have_count(4)
    # Room summary must agree with the season computed from each client's game.
    for page,name in [(desktop,'Test Gaffer'),(phone,'Test Winger')]:
        row=page.get_by_role('table',name='Live room season comparison').get_by_role('row').filter(has_text=name)
        expect(row.locator('td').nth(4)).to_have_text(page.locator('#scorebox strong').first.inner_text())
    phone.goto(base,wait_until='domcontentloaded')
    phone.click('#open-trophies')
    expect(phone.locator('#career-trophies [data-trophy=debut]')).to_contain_text('Unlocked · First Whistle')
    capture(phone,'matchroom-trophies-mobile')
    phone.get_by_role('button',name='Close',exact=True).click()
    # Replaying with a January signing must not rewrite already broadcast first-half fixtures.
    u=urlsplit(base)
    phone.goto(urlunsplit((u.scheme,u.netloc,u.path,urlencode(dict(edition='matchroom',v='3',seed='74',pool='fff',shape='4-3-3',mode='squad',january='1',chemistry='1',events='1')),'')))
    phone.click('#start');picks(phone);kickoff(phone,watch=True)
    first=[]
    for _ in range(18):
        phone.click('#watch-next')
        # The full-time fixture list starts with the same match label and score.
        first.append(phone.locator('#watch-feed li').first.text_content())
    phone.click('#watch-next')
    phone.get_by_role('button',name='Enter the transfer market').click()
    phone.locator('#stage-actions button').first.click()
    phone.get_by_role('button',name='Continue the season').click()
    phone.click('#watch-skip');review(phone)
    final=phone.locator('#fixtures li').all_text_contents()[:18]
    assert first==final, [(i,a,b) for i,(a,b) in enumerate(zip(first,final),1) if a!=b]
    assert not errors, errors
    print('Two-device mini-league, names and home/away fixtures, chemistry UI, season events, January replay parity, season score sync, and persistent achievements passed',flush=True)
    browser.close()
