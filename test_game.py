"""End-to-end Chromium checks: python test_game.py [site URL]."""
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit, urlunsplit, urlencode, parse_qs
import sys
import re

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8751/'

def url(**q):
    u = urlsplit(base)
    return urlunsplit((u.scheme, u.netloc, u.path, urlencode(dict(edition='matchroom', **q)), ''))

def setrule(page, k, v):
    page.locator(f'[data-setting="{k}"][data-value="{v}"]').click()

def value(page, k):
    return page.locator(f'[data-setting="{k}"][aria-pressed="true"]').get_attribute('data-value')

def share(page):
    page.locator('#copy-link').click()
    page.wait_for_function("document.querySelector('.copy-fallback') || document.querySelector('#toast').textContent.includes('copied')")
    if page.locator('.copy-fallback').count():
        return page.locator('.copy-fallback').input_value()
    return page.evaluate('navigator.clipboard.readText()')

def play(page, mode='squad', blind=False, reroll=False, start=True, seeded=False, inline=False, watch=False):
    if start:
        page.locator('#start').click()
    assert page.locator('.slot').count() == 11
    history = []
    for i in range(11):
        if mode == 'slot':
            assert page.locator('#spin').is_disabled()
            page.locator('.slot:not(:disabled)').first.click()
        page.locator('#spin').click()
        opts = page.locator('.option')
        opts.first.wait_for(timeout=3000)
        if reroll and i == 0:
            before = (page.locator('#club').inner_text(), page.locator('#season').inner_text())
            page.locator('#reroll').click()
            opts.first.wait_for()
            assert before != (page.locator('#club').inner_text(), page.locator('#season').inner_text())
            assert page.locator('#reroll').is_hidden()
        history.append((page.locator('#club-meta').inner_text(),page.locator('#club').inner_text(),page.locator('#season').inner_text()))
        badges = page.locator('.option .rating')
        assert badges.count() == (0 if blind else opts.count())
        if i == 0 and not blind and not seeded:
            page.select_option('#sort', 'rating')
            ratings = list(map(int, badges.all_text_contents()))
            assert ratings == sorted(ratings, reverse=True)
        if blind:
            assert page.locator('#sort option[value=rating]').is_disabled()
        opts.first.click()
        if mode == 'squad':
            if inline:
                assert page.locator('.place-role').count() == page.locator('.slot:not(:disabled)').count()
                assert page.locator('.place-role').first.evaluate('(e) => e===document.activeElement')
                page.locator('.place-role').first.click()
            else:
                page.locator('.slot:not(:disabled)').first.click()
        assert page.locator('#counter').inner_text() == f'{i+1} / 11'
        assert page.locator('.slot.filled .rating').count() == (0 if blind else i+1)
    assert len(set(page.locator('.slot.filled strong').all_text_contents())) == 11
    assert page.locator('#squad-strength').is_hidden() == blind
    page.locator('#watch-season' if watch else '#sim').click()
    page.locator('#stage-actions button').first.wait_for(timeout=5000)
    if page.locator('#stage-title').inner_text() == 'Your XI is in':
        page.locator('#stage-actions button').first.click()
    return history

def dismiss_splash(page):
    for _ in range(6):
        if not page.locator('#splash').is_visible():
            return
        btn = page.locator('#splash button', has_text='See the full season')
        if btn.count() and btn.first.is_visible():
            btn.first.click()
        else:
            page.locator('#splash').click(position={'x': 5, 'y': 5})
    assert not page.locator('#splash').is_visible()

def appoint(page):
    page.get_by_role('button', name='Spin for two gaffers').click()
    page.locator('.gaffer-card').first.click()
    page.get_by_role('button', name=re.compile('^Continue with')).click()
    page.get_by_role('button', name='Simulate season →').click()

def verify_table(page, teams=20):
    dismiss_splash(page)
    assert page.locator('#fixtures li').count() == 38
    assert page.locator('#league-table tbody tr').count() == teams
    assert page.locator('#league-table tbody tr.your-xi').count() == 1
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    for row in page.locator('#league-table tbody tr').all():
        w,d,l,_,pts = map(int, row.locator('td').all_text_contents()[2:])
        assert w+d+l == 38 and w*3+d == pts
    return page.locator('#fixtures li').all_text_contents()

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--no-sandbox'])
    desk = browser.new_context(permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce').new_page()
    phone = browser.new_context(**p.devices['iPhone 13'],reduced_motion='reduce').new_page()
    errors=[]
    for page in (desk,phone):
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url(),wait_until='load')
        assert page.locator('.chip').count() == 12
        assert page.locator('[data-formation]').count() == 12
        page.locator('#how-button').click()
        assert page.locator('#how').get_attribute('open') is not None
        page.locator('#play').click()
        assert page.locator('#setup').evaluate('(e) => e===document.activeElement')
        for difficulty,rr,shown in [('easy','3','1'),('hard','0','0'),('normal','1','1')]:
            setrule(page,'difficulty',difficulty)
            assert (value(page,'rerolls'),value(page,'show')) == (rr,shown)
        assert page.locator('#all').count()==0
        assert page.locator('#leagues .chip[aria-pressed="true"]').count()==1
        assert page.locator('#leagues .chip[aria-pressed="true"]').get_attribute('data-league')=='ENG-PL'
        assert page.locator('#league-pick').input_value()=='ENG-PL'
        assert page.locator('#league-pick option[value="all"]').count()==0
        page.locator('#leagues .chip[data-league="ESP-LL"]').click()
        assert page.locator('#leagues .chip[aria-pressed="true"]').get_attribute('data-league')=='ESP-LL'
        assert page.locator('#league-pick').input_value()=='ESP-LL'
        assert '1 league selected' in page.locator('#pool-stats').inner_text()
        page.select_option('#league-pick','ENG-PL')
        assert '1 league selected' in page.locator('#pool-stats').inner_text()
        page.locator('#eras button',has_text='Modern').click()
        assert '2016/17 → 2025/26' in page.locator('#era-summary').inner_text()
        page.locator('#era-from').focus()
        page.keyboard.press('ArrowRight')
        assert '2017/18 → 2025/26' in page.locator('#era-summary').inner_text()
        setrule(page,'mode','slot')
        history=play(page,'slot',reroll=True)
        assert all(c=='Premier League' and '2017/18'<=y<='2025/26' for c,_,y in history)
        verify_table(page)
    for page in (desk,phone):
        page.goto(url(v='3',seed='47',pool='fff',shape='4-3-3',mode='squad'))
        play(page,inline=True,watch=True)
        assert page.locator('#watch-summary strong').all_text_contents() == ['0','0','0','0','0 · 0 · 0']
        for week in range(1,39):
            page.locator('#watch-next').click()
            if week<38:
                assert page.locator('#watch-feed li').count() == min(week,3)
                assert page.locator('#watch-feed li').first.inner_text().startswith(f'{week} ·')
        verify_table(page)
        assert page.locator('#season-highlights strong').count()==3
    print('Inline placement, ratings strip, all 38 matchdays and final highlights checked on desktop and mobile',flush=True)
    desk.goto(url(),wait_until='load')
    forms=desk.locator('[data-formation]').all_text_contents()
    for i,form in enumerate(forms):
        page=desk if i%2==0 else phone
        page.goto(url(),wait_until='load');page.locator(f'[data-formation="{form}"]').click()
        assert page.locator('#formation-preview .pos').count()==11
        assert page.locator('#shape-description').inner_text()
        play(page);verify_table(page)
    print('12 formations filled and simulated on alternating desktop/mobile; both draft modes checked on both sizes',flush=True)
    desk.goto(url());setrule(desk,'rating','prime');setrule(desk,'title','chill');setrule(desk,'seats','3');setrule(desk,'style','snake');
    desk.locator('#advanced summary').click()
    for k in ('manager','january','europe'):setrule(desk,k,'1')
    link=share(desk); q=parse_qs(urlsplit(link).query)
    assert all(q[k]==[v] for k,v in {'v':'3','rating':'prime','title':'chill','seats':'3','style':'snake','manager':'1','january':'1','europe':'1'}.items())
    outcomes=[]
    blind_link=link.replace('show=1','show=0')
    for page,shown,variant in ((desk,True,link),(phone,False,blind_link)):
        page.goto(variant);assert page.locator('#challenge-banner').is_visible()
        assert page.locator('[data-setting=rating][data-value=prime]').is_disabled()
        draws=play(page,blind=not shown,seeded=True)
        assert 'CPU' in page.locator('#cpu-log').inner_text()
        appoint(page)
        assert '19 matches' in page.locator('#stage-copy').inner_text()
        page.get_by_role('button',name='Enter the transfer market').click()
        page.get_by_role('button',name='Spin for a signing').click()
        page.get_by_role('button',name='Continue the season').wait_for(timeout=5000)
        assert 'DONE DEAL' in page.locator('#stage-extra').inner_text()
        page.get_by_role('button',name='Continue the season').click()
        matches=verify_table(page,3)
        page.get_by_role('button',name='Play the knockouts').click()
        cup=page.locator('#cup li').all_text_contents(); assert 1<=len(cup)<=3
        outcomes.append((draws,matches,cup))
    assert outcomes[0]==outcomes[1], 'Blind mode changed the simulation'
    for page in (desk,phone):
        page.goto(url(v='3',seed='ab5ac',pool='fff',shape='4-3-3',mode='squad',variant='club'))
        hist=play(page);verify_table(page)
        assert len({c for _,c,_ in hist})==1 and len({y for _,_,y in hist})>=2
    desk.goto(url(v='2',seed='74',pool='fff',shape='4-3-3',mode='squad',rules='normal'))
    assert desk.locator('#challenge-banner').is_visible()
    assert desk.locator('#league-pick').input_value()=='saved'
    assert 'All 12 leagues (saved challenge)' in desk.locator('#league-pick').inner_text()
    desk.goto(url(v='3',seed='74',pool='fff',shape='4-3-3',mode='slot',manager='1',january='1'))
    play(desk,'slot');appoint(desk);desk.get_by_role('button',name='Stick with your XI').click();verify_table(desk)
    def day(page,day):
        page.clock.set_fixed_time(f'{day}T12:00:00')
        page.goto(url(),wait_until='load')
        return page.locator('#today').inner_text()
    for page in (desk,phone):
        assert '0 of 1' in day(page,'2026-12-16')
        page.locator('#daily').click()
        assert 'Daily Challenge · 2026-12-16' in page.locator('#challenge-banner').inner_text()
    daily_a=share(desk)
    daily_b=share(phone)
    assert daily_a==daily_b and 'daily=2026-12-16' in daily_a
    play(desk,start=False);verify_table(desk)
    assert '1 of 1' in day(desk,'2026-12-16')
    assert '0 of 1' in day(phone,'2026-12-16')
    assert '0 of 1' in day(desk,'2026-12-17')
    desk.locator('#daily').click()
    assert parse_qs(urlsplit(share(desk)).query)['seed']!=parse_qs(urlsplit(daily_a).query)['seed']
    assert not errors,errors
    print('Challenge sharing, Snake CPU, Prime / Blind parity, club and league scoping, season stages, daily date and device persistence passed',flush=True)
