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
        expect(page.locator("#hero-position")).to_have_text("Жилой район")
        page.locator("#phone-tab").click()
        page.locator("#city-text-toggle").click()
        page.locator("#city-text-peer").select_option(label="София")
        expect(page.locator("#city-text-thread")).to_contain_text("Макс, увидимся?")
        page.locator("#city-text-draft").fill("Во сколько встретимся?")
        page.locator("#city-text-send").click()
        expect(page.locator("#city-text-thread")).to_contain_text("Зову тебя встретиться")
        page.locator("#city-text-draft").fill("Да, давай")
        page.locator("#city-text-send").click()
        expect(page.locator("#city-text-thread")).to_contain_text("Договорились")
        page.locator("#map-tab").click()
        page.locator("#meetings-filter").click()
        expect(page.locator("#player-invitations-list")).to_contain_text("Ресторан · Запланирована")
        expect(page.locator("#player-invitations-list").get_by_role("button", name="Принять")).to_have_count(0)

        page.locator("#characters-tab").click()
        page.locator("#character-cards").get_by_role("button", name="Анна", exact=False).click()
        page.locator("#profile-invite").get_by_role("button", name="Написать", exact=True).click()
        expect(page.locator("#city-text-peer")).to_have_value("22345678-1234-1234-1234-123456789abc")
        page.locator("#city-text-draft").fill("Давай встретимся в кафе")
        page.locator("#city-text-send").click()
        expect(page.locator("#city-text-thread")).to_contain_text("Договорились")
        page.reload()
        page.locator("#meetings-filter").click()
        expect(page.locator("#player-invitations-list")).to_contain_text("Макс → Анна")
        expect(page.locator("#player-invitations-list")).to_contain_text("Кафе · Запланирована")
        state = page.request.get(settings["url"] + "/fixture-state", headers={"x-fixture-token": settings["token"]}).json()
        assert [x["message"] for x in state["calls"]] == ["Во сколько встретимся?", "Да, давай", "Давай встретимся в кафе"]
        assert state["calls"][0]["replyTo"] != state["calls"][1]["replyTo"]
        assert set(state["world"]) == {"city_player_invitations", "city_text_inbox"}
        for visit in ["stale", "fresh"]:
            changed = page.request.post(settings["url"] + "/fixture-visit", headers={
                "x-fixture-token": settings["token"], "x-fixture-visit": visit,
            })
            assert changed.status == 204
            page.reload()
            expect(page.locator("#hero-position")).to_have_text("Ресторан")
            page.locator("#meetings-filter").click()
            meetings = page.locator("#player-invitations-list")
            join = meetings.get_by_role("button", name="Начать встречу")
            if visit == "stale":
                expect(meetings).to_contain_text("Ожидаем подтверждения прибытия")
                expect(join).to_have_count(0)
            else:
                expect(join).to_be_enabled()
        assert not page_errors, page_errors
        browser.close()
        print(f"{args.browser}: invitations, reminders and the arrival check passed")
finally:
    fixture.terminate()
    fixture.wait(timeout=10)
