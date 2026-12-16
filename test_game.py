"""Browser checks for the two-player challenge and both drafting modes."""
from playwright.sync_api import sync_playwright
import os
import sys

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8751/'


def copied(page):
    page.wait_for_function("document.querySelector('.copy-fallback') || document.querySelector('#toast').textContent.includes('copied')")
    fallback = page.locator('.copy-fallback')
    return fallback.input_value() if fallback.count() else page.evaluate('navigator.clipboard.readText()')


def play(page, mode='squad', reroll=False, hidden=False):
    page.locator('#start').click()
    assert page.locator('.slot').count() == 11
    assert not page.locator('#hide-ratings').is_checked()
    if hidden:
        page.locator('#hide-ratings').check()
        assert page.locator('#sort option[value=rating]').is_disabled()
    draws = []
    for i in range(11):
        if mode == 'slot':
            assert page.locator('#spin').is_disabled()
            page.locator('.slot:not(:disabled)').first.click()
        page.locator('#spin').click()
        opts = page.locator('.option')
        opts.first.wait_for()
        if reroll and i == 0:
            before = (page.locator('#club').inner_text(), page.locator('#season').inner_text())
            page.locator('#reroll').click()
            opts.first.wait_for()
            assert before != (page.locator('#club').inner_text(), page.locator('#season').inner_text())
            assert page.locator('#reroll').is_hidden()
        draws.append((page.locator('#club').inner_text(), page.locator('#season').inner_text()))
        badges = page.locator('.option .rating')
        assert badges.count() == (0 if hidden else opts.count())
        picked_rating = None if hidden else opts.first.locator('.rating').inner_text()
        if not hidden and i == 0:
            page.select_option('#sort', 'rating')
            values = list(map(int, badges.all_text_contents()))
            assert values == sorted(values, reverse=True)
            page.locator('#hide-ratings').check()
            assert badges.count() == 0 and page.locator('#sort').input_value() == 'position'
            page.locator('#hide-ratings').uncheck()
            assert opts.first.locator('.rating').inner_text() == picked_rating
        picked_name = opts.first.locator('strong').inner_text()
        opts.first.click()
        if mode == 'squad':
            assert page.locator('#counter').inner_text() == f'{i} / 11'
            page.locator('.slot:not(:disabled)').first.click()
        assert page.locator('#counter').inner_text() == f'{i + 1} / 11'
        assert page.locator('.slot.filled .rating').count() == (0 if hidden else i + 1)
        if picked_rating is not None:
            assert page.locator('.slot.filled').filter(has=page.get_by_text(picked_name,exact=True)).locator('.rating').inner_text() == picked_rating
    if hidden:
        page.locator('#hide-ratings').uncheck()
        assert page.locator('.slot.filled .rating').count() == 11
        page.locator('#hide-ratings').check()
    assert len(set(page.locator('.slot.filled strong').all_text_contents())) == 11
    page.locator('#sim').click()
    assert page.locator('#fixtures li').count() == 38
    assert page.locator('tbody tr').count() == 20
    assert page.locator('tbody tr.your-xi').count() == 1
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    for row in page.locator('tbody tr').all():
        w, d, l, _, pts = map(int, row.locator('td').all_text_contents()[2:])
        assert w + d + l == 38 and w * 3 + d == pts
    return draws, page.locator('#fixtures li').all_text_contents(), page.locator('#scorebox strong').all_text_contents()


with sync_playwright() as p:
    browser = p.chromium.launch(args=['--no-sandbox'])
    desk = browser.new_context(permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce').new_page()
    phone = browser.new_context(**p.devices['iPhone 13'],reduced_motion='reduce').new_page()
    errors=[]
    for page in (desk,phone):
        page.on('pageerror',lambda e:errors.append(str(e)))
    desk.goto(base,wait_until='load')
    assert desk.locator('.chip').count() == 12
    assert desk.locator('#formation option').count() == 6
    desk.locator('[data-league=ENG-CH]').click()
    assert '11 leagues' in desk.locator('#pool-stats').inner_text()
    desk.select_option('#formation','4-2-3-1')
    desk.locator('#copy-link').click()
    link=copied(desk)
    assert 'v=2' in link and 'shape=4-2-3-1' in link
    phone.goto(link,wait_until='load')
    assert phone.locator('#challenge-banner').is_visible()
    assert phone.locator('#formation').input_value() == '4-2-3-1'
    assert phone.locator('#formation').is_disabled()
    assert phone.locator('[data-league=ENG-CH]').get_attribute('aria-pressed') == 'false'
    a=play(desk,reroll=True)
    b=play(phone,reroll=True,hidden=True)
    assert a == b, (a,b)
    phone.locator('#copy-score').tap()
    phone.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    phone.locator('#reset').tap()
    assert phone.locator('#setup').is_visible() and phone.locator('#challenge-banner').is_hidden()
    phone.select_option('#mode','slot')
    phone.select_option('#difficulty','hard')
    phone.select_option('#formation','5-3-2')
    play(phone,mode='slot')
    phone.goto(base+'?v=1&seed=123&pool=fff&shape=3-5-2',wait_until='load')
    assert 'Older mate challenge' in phone.locator('#challenge-banner').inner_text()
    phone.locator('#start').click()
    assert phone.locator('#pitch .row').nth(1).locator('.slot').count() == 5
    if os.getenv('XI_SCREENSHOTS'):
        desk.locator('#reset').click()
        desk.screenshot(path='/tmp/xi-setup.png')
        desk.locator('#start').click();desk.locator('#spin').click()
        desk.locator('.option').first.wait_for();desk.screenshot(path='/tmp/xi-draft.png')
        phone.locator('#spin').click();phone.locator('.option').first.wait_for();phone.screenshot(path='/tmp/xi-phone.png',full_page=True)
    assert not errors, errors
    print('Passed: desktop and mobile layout, 12 leagues, 6 formations, both draft modes, rating badges, rating sorting and hidden ratings across matching challenges, reroll, 33 picks, full 38-match seasons and 20-team tables, identical seeded challenge across devices, copy/reset, and older links.')
