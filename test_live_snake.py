"""Two independent desktop/phone-sized contexts, real broker, complete Snake and replay.
Run with: uv run --no-project --with playwright python test_live_snake.py <site URL>
"""
import re
import sys
from urllib.parse import urlencode, urlsplit, urlunsplit
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8828/?edition=matchroom'

def text(page, selector, value):
    expect(page.locator(selector)).to_contain_text(value, timeout=17000)

def choose(page, position_first=False, reroll=False):
    if position_first:
        page.locator('#pitch .slot:not(:disabled)').first.click()
    page.locator('#spin').click()
    if reroll:
        page.locator('#reroll').click()
        expect(page.locator('#reroll')).to_be_hidden()
    entry = page.locator('#options .option').first
    name = entry.locator('strong').inner_text(timeout=7000)
    entry.click()
    if not position_first:
        page.locator('#pitch .slot:not(:disabled)').first.click()
    return name

def dismiss_splash(page):
    for _ in range(6):
        if not page.locator('#splash').is_visible(): return
        btn=page.locator('#splash button',has_text='See the full season')
        if btn.count() and btn.first.is_visible(): btn.first.click()
        else: page.locator('#splash').click(position={'x':5,'y':5})
    assert not page.locator('#splash').is_visible()

def standings(page, where):
    return page.locator(f'{where} tbody').inner_text().replace(' (you)','')

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    hd=browser.new_context(viewport={'width':1260,'height':850}, reduced_motion='reduce')
    md=browser.new_context(**pw.devices['iPhone 13'], reduced_motion='reduce')
    h=hd.new_page();g=md.new_page()
    errors=[]
    for p in (h,g):
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.goto(URL, wait_until='domcontentloaded');p.click('#open-live')
    h.click('#live-create');text(h,'#live-status','Your room is open')
    h.click('[data-live-style="snake"]');h.click('#live-seats [data-value="3"]');h.click('#live-settings')
    h.click('[data-setting=mode][data-value=slot]');h.click('#live-settings')
    g.fill('#live-input',h.locator('#live-code').inner_text());g.click('#live-join-button')
    text(g,'#live-style-note','reverses each round')
    for p in (h,g): p.click('#live-ready')
    h.click('#live-start');text(g,'#live-turn','Host is picking');text(g,'#live-players','CPU 1')
    h.click('#live-picks summary');g.click('#live-picks summary')
    assert g.locator('#spin').is_disabled()
    picked_names=set();draft_count={h:0,g:0}
    def pick(p, round_number):
        other=g if p is h else h
        own='Host' if p is h else 'Manager 2'
        text(p,'#live-turn',f'Your turn · Round {round_number} / 11')
        if round_number==1 and p is h:
            p.locator('#pitch .slot:not(:disabled)').first.click();p.click('#spin')
            expect(other.locator('#live-next')).not_to_contain_text('Waiting for a spin')
            name=p.locator('#options strong').first.inner_text(timeout=5000)
            text(other,'#live-next',name)
            p.locator('#options .option').first.click()
        else:
            name=choose(p,True,reroll=(round_number==2 and p is h))
        assert name not in picked_names; picked_names.add(name)
        draft_count[p]+=1
        text(other,f'[data-manager="{own}"]',f'{draft_count[p]}/11')
        text(other,'#live-lineups',name)
    for i in range(1,12):
        for p in ([h,g] if i%2 else [g,h]): pick(p,i)
    for p in (h,g):
        text(p,'#live-turn','All teams are drafted')
        assert len(p.locator('#pitch .filled').all())==11
        entries=p.locator('#live-lineups p').all_text_contents();assert len(entries)==3
        all_names=[n for row in entries for n in row.split(': ',1)[1].split(', ')]
        assert len(all_names)==len(set(all_names))==33
    assert h.locator('#live-lineups').inner_text()==g.locator('#live-lineups').inner_text()
    assert g.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    hostline=g.locator('#live-lineups p').filter(has_text='Host:')
    before=hostline.inner_text(); lineup=before.split(': ',1)[1].split(', ')
    h.click('#swap-positions');h.click('#pitch [data-slot="1"]');h.click('#pitch [data-slot="10"]')
    lineup[1],lineup[10]=lineup[10],lineup[1]
    expect(hostline).to_have_text('Host: '+', '.join(lineup))
    h.click('#watch-season');h.locator('#stage-actions').get_by_role('button',name='Watch the season →').click();text(h,'#watch-meta','Match 0 / 38')
    h.select_option('#watch-speed','4');h.click('#watch-toggle')
    expect(h.locator('#watch-score')).not_to_have_text('Kick-off awaits')
    h.click('#watch-toggle');expect(h.locator('#watch-toggle')).to_have_text('Play')
    y=h.locator('#watch-table .your-xi td').last.inner_text()
    text(g,'#live-results','still in play');assert g.locator('#live-table .your-xi').count()==0
    expect(g.locator('#live-table tr').filter(has_text='Host').locator('td').last).to_have_text(y)
    g.click('#sim');g.get_by_role('button',name='Simulate season →').click();text(g,'#live-results','still in play')
    for _ in range(2):h.click('#watch-next')
    h.click('#watch-skip');text(g,'#live-results','Full time');text(h,'#live-results','Full time')
    assert standings(h,'#live-table')==standings(g,'#live-table')
    for p in (h,g):assert p.locator('#fixtures li').count()==38
    print('Real broker: desktop/phone-size connected, live Position First spin and options synced, round order reversed, reroll, 33 unique picks with empty seat auto-filled, watch pause and partial scores synced, both full 38-match results and room tables agreed.',flush=True)
    # Same seeded XI and January decision: manual match-by-match vs instant.
    base=urlsplit(URL)
    seed=urlunsplit((base.scheme,base.netloc,base.path,urlencode(dict(edition='matchroom',v='3',seed='4cc4',shape='4-3-3',mode='squad',pool='fff',january='1',manager='1')),''))
    finals=[]
    for watch,p in [(True,h),(False,g)]:
        p.goto(seed);p.click('#start')
        for _ in range(11):choose(p)
        p.click('#watch-season' if watch else '#sim')
        p.get_by_role('button',name='Spin for two gaffers').click();p.locator('.gaffer-card').first.click()
        p.get_by_role('button',name=re.compile('^Continue with')).click()
        p.locator('#stage-actions').get_by_role('button',name='Watch the season →' if watch else 'Simulate season →').click()
        if watch:
            for i in range(1,20):p.click('#watch-next')
        p.get_by_role('button',name='Enter the transfer market').click();p.get_by_role('button',name='Spin for a signing').click()
        p.get_by_role('button',name='Continue the season').click()
        if watch:
            text(p,'#watch-meta','Match 19 / 38')
            for i in range(20,39):p.click('#watch-next')
        dismiss_splash(p)
        finals.append((standings(p,'#league-table'),p.locator('#fixtures').inner_text()))
    assert finals[0]==finals[1]
    assert not errors,errors
    print('Seeded solo playback of all 38 fixtures, including the January decision at 19, produced the same final table and every score as instant simulation.')
    browser.close()
