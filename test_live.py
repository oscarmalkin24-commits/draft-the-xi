"""Live-match browser check. Requires Internet access to the public PeerJS service.

Usage: uv run --no-project --with playwright python test_live.py <site-url>
Uses disposable peer rooms; no credentials or real player data.
"""
import sys
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8769/?edition=matchroom'

def click(page, selector):
    page.locator(selector).click()

def room(page):
    page.goto(url, wait_until='domcontentloaded')
    click(page, '#open-live')

def await_text(page, selector, text):
    expect(page.locator(selector)).to_contain_text(text, timeout=18000)

def ready(page):
    click(page, '#live-ready')
    expect(page.locator('#live-ready')).to_have_attribute('aria-pressed', 'true')

def pick(page, index=0):
    click(page, '#spin')
    choices=page.locator('#options .option')
    choices.first.wait_for()
    (choices.nth(index) if choices.count()>index else choices.first).click()
    page.locator('#pitch .slot:not(:disabled)').first.click()
    return page.locator('#pitch .slot.filled strong').all_text_contents()

def dismiss_splash(page):
    for _ in range(6):
        if not page.locator('#splash').is_visible(): return
        btn=page.locator('#splash button',has_text='See the full season')
        if btn.count() and btn.first.is_visible(): btn.first.click()
        else: page.locator('#splash').click(position={'x':5,'y':5})
    assert not page.locator('#splash').is_visible()

def comparison(page):
    return [[value.replace(' (you)','') for value in row.locator('td').all_text_contents()]
            for row in page.locator('#live-table tbody tr').all()]

with sync_playwright() as p:
    browser=p.chromium.launch()
    hd=browser.new_context(viewport={'width':1260,'height':850}, reduced_motion='reduce', permissions=['clipboard-read','clipboard-write'])
    md=browser.new_context(**p.devices['iPhone 13'], reduced_motion='reduce')
    invite_context=browser.new_context(reduced_motion='reduce')
    h=hd.new_page();m=md.new_page();friend=invite_context.new_page()
    errors=[]
    for page in (h,m,friend): page.on('pageerror',lambda err: errors.append(str(err)))
    room(h);click(h,'#live-create');await_text(h,'#live-status','Your room is open')
    code=h.locator('#live-code').inner_text();assert len(code)==9
    click(h,'#live-copy');assert h.evaluate('navigator.clipboard.readText()')==code.replace('–','')
    click(h,'#live-share');invite=h.evaluate('navigator.clipboard.readText()');assert invite.endswith('#room='+code.replace('–',''))
    click(h,'#live-seats [data-value="4"]');click(h,'#live-cpu')
    room(m);m.fill('#live-input',code.lower());click(m,'#live-join-button')
    await_text(m,'#live-players','Manager 2 (you)');await_text(h,'#live-players','Manager 2')
    assert m.evaluate('document.documentElement.scrollWidth===window.innerWidth')
    click(m,'[data-live-shape="4-4-2"]');await_text(h,'[data-manager="Manager 2"]','4-4-2')
    friend.goto(invite);await_text(friend,'#live-players','Manager 3 (you)');await_text(h,'#live-count','4 / 4')
    click(friend,'#live-exit');await_text(h,'#live-count','3 / 4');friend.close();assert not errors,errors
    click(h,'#live-settings');click(h,'#setup [data-setting="rating"][data-value="prime"]');await_text(m,'#live-rules','Prime OVR')
    click(h,'#setup #leagues .chip[data-league="ESP-LL"]');await_text(m,'#live-rules','La Liga')
    click(h,'#live-settings');await_text(h,'#live-players','Not ready');assert h.locator('#live-start').is_disabled()
    if len(sys.argv)>2:
        h.evaluate('window.scrollTo(0,0)');m.evaluate('window.scrollTo(0,0)')
        h.screenshot(path=str(Path(sys.argv[2])/'xi-lobby-desktop.png'),full_page=True)
        m.screenshot(path=str(Path(sys.argv[2])/'xi-lobby-phone.png'),full_page=True)
    ready(h);ready(m);expect(h.locator('#live-start')).to_be_enabled();click(h,'#live-start')
    expect(m.locator('#room')).to_be_visible();await_text(h,'#live-players','CPU 1')
    await_text(m,'#shape','4-4-2');await_text(h,'#rating-label','Prime OVR')
    hp=pick(h);await_text(m,'[data-manager="Host"]','1/11');await_text(m,'[data-manager="Host"]',hp[0]);
    mp=pick(m,1);await_text(h,'[data-manager="Manager 2"]','1/11');await_text(h,'[data-manager="Manager 2"]',mp[0]);
    for i in range(10): pick(h,i%2);pick(m,(i+1)%2)
    await_text(h,'[data-manager="Manager 2"]','11/11');await_text(m,'[data-manager="Host"]','11/11');
    click(h,'#sim');click(m,'#sim')
    h.get_by_role('button',name='Simulate season →').click();m.get_by_role('button',name='Simulate season →').click()
    await_text(h,'#live-results','Full time');await_text(m,'#live-results','Full time')
    expect(h.locator('#live-table tbody tr')).to_have_count(3);assert comparison(h)==comparison(m)
    for page,name in ((h,'Host'),(m,'Manager 2')):
        dismiss_splash(page)
        expected=page.locator('#scorebox strong').first.inner_text()
        assert next(r[-1] for r in comparison(page) if r[0]==name)==expected
        assert page.locator('#fixtures li').count()==38
    click(m,'#live-exit');await_text(h,'[data-manager="Manager 2"]','Disconnected');m.close()
    print('Live broker: room code (desktop → iPhone viewport), invite URL (third independent context), formation, Prime and single-league rules synced, readiness, CPU, two complete 11-pick drafts, matching live table, 38 fixtures each, disconnect shown.')
    external=browser.new_context(reduced_motion='reduce', permissions=['clipboard-read','clipboard-write']).new_page()
    external.route('**/vendor/peerjs-*.js',lambda route: route.abort())
    room(external);click(external,'#live-create');await_text(external,'#live-status','couldn’t load')
    click(external,'#live-fallback');expect(external.locator('#copy-link')).to_be_focused()
    click(external,'#copy-link');await_text(external,'#toast','Challenge link copied');assert re.search(r'v=3',external.evaluate('navigator.clipboard.readText()'))
    print('Unavailable connection: shows failure and offers an intact separate-device challenge link.');assert not errors,errors
    browser.close()
