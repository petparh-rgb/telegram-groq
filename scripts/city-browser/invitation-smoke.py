"""Exercise the real invitation UI and reducer with synthetic residents."""
import argparse
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--browser", choices=["webkit", "chromium"], default="webkit")
args = parser.parse_args()
fixture = subprocess.Popen(
    ["node", str(Path(__file__).with_name("invitation-fixture.mjs"))],
    stdout=subprocess.PIPE, text=True,
)
try:
    settings = json.loads(fixture.stdout.readline())
    with sync_playwright() as pw:
        browser = getattr(pw, args.browser).launch()
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        page_errors = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        page.route("https://telegram.org/js/telegram-web-app.js*", lambda route: route.fulfill(
            status=200, content_type="application/javascript",
            body=f"window.Telegram={{WebApp:{{initData:{json.dumps(settings['signed'])},ready(){{}},expand(){{}}}}}};",
        ))
        page.goto(settings["url"] + "/city-app")
        expect(page.get_by_text("София приглашает Макса")).to_be_visible()
        page.locator("#meetings-filter").click()
        page.locator("#player-invitations-list").get_by_role("button", name="Принять").click()
        expect(page.locator("#player-invitations-status")).to_contain_text("Встреча запланирована")
        expect(page.locator("#player-invitations-list")).to_contain_text("Ресторан · Запланирована")
        expect(page.locator("#hero-position")).to_have_text("Жилой район")

        page.locator("#all-filter").click()
        page.locator("#characters-tab").click()
        page.locator("#character-cards").get_by_role("button", name="Анна", exact=False).click()
        page.locator("#profile-invite select").select_option("cafe")
        page.locator("#profile-invite").get_by_role("button", name="Пригласить", exact=True).click()
        expect(page.locator("#profile-invite-status")).to_contain_text("Приглашение принято")
        page.reload()
        page.locator("#meetings-filter").click()
        expect(page.locator("#player-invitations-list")).to_contain_text("Макс → Анна")
        expect(page.locator("#player-invitations-list")).to_contain_text("Кафе · Запланирована")
        state = page.request.get(settings["url"] + "/fixture-state", headers={"x-fixture-token": settings["token"]}).json()
        assert [x["action"] for x in state["calls"]] == ["accept", "invite"]
        assert set(state["world"]) == {"city_player_invitations"}
        assert not page_errors, page_errors
        browser.close()
        print(f"{args.browser}: incoming restaurant invitation and outgoing café invitation passed")
finally:
    fixture.terminate()
    fixture.wait(timeout=10)
