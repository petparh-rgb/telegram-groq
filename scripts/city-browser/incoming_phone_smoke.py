"""Incoming-call controls over a native location dialog, using fake calls only."""
import json
import os
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def exercise(p, engine, fixture):
    runner = getattr(p, engine)
    path = os.getenv("CITY_CHROMIUM_BINARY") if engine == "chromium" else None
    browser = runner.launch(**({"executable_path": path} if path else {}))
    for width, height in [(390, 844), (844, 390)]:
        context = browser.new_context(**{**p.devices["iPhone 13"], "viewport": {"width": width, "height": height}})
        page = context.new_page()
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        status = ""
        origin = fixture["url"]
        person = {"id": "99b2b099-9d7a-4bf1-84ad-6ae826d25461", "name": "Дарья Лебедева"}
        call_id = "ffffffff-bbbb-4ccc-addd-eeeeeeeeeeee"
        city_call = dict(id=call_id, direction="incoming", name=person["name"], characterId=person["id"])
        def handle(route):
            nonlocal status
            url = route.request.url
            if url == "https://telegram.org/js/telegram-web-app.js":
                route.fulfill(content_type="text/javascript", body="window.Telegram={WebApp:{initData:"+json.dumps(fixture["signed"])+",ready(){},expand(){}}};")
            elif url == origin+"/city-phone":
                route.fulfill(json={
                    "contacts": [person], "blocked": False,
                    "live": [{**city_call, "status": status}] if status in ("ringing", "active") else [],
                    "recent": [{**city_call, "status": status}] if status == "declined" else [],
                    "dialogue": {"callId": call_id, "messages": [{"speaker": "character", "text": "Подведём итоги года?"}]} if status == "active" else None,
                })
            elif url == origin+"/city-phone-action":
                assert route.request.headers.get("x-phone-id") == call_id
                assert status == "ringing"
                status = {"accept": "active", "decline": "declined"}[route.request.headers["x-phone-action"]]
                route.fulfill(json={"ok": True})
            elif url.startswith((origin+"/", "blob:", "data:")):
                route.continue_()
            else:
                route.abort()
        page.route("**/*", handle)
        page.goto(origin+"/city-app", wait_until="domcontentloaded")
        page.locator("#city-location-open").tap()
        place = page.locator("#city-location-window")
        expect(place).to_be_visible()
        ring = page.locator("#city-incoming-call")
        for action in ("decline", "accept"):
            status = "ringing"
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            expect(ring).to_be_visible()
            expect(ring).to_contain_text(person["name"])
            expect(ring.locator("#city-ring-avatar > div")).to_be_visible()
            assert (ring.bounding_box()["width"] <= width)
            ring.locator("#city-call-"+action).tap()
            expect(ring).to_be_hidden()
            if action == "decline":
                expect(place).to_be_visible()
            else:
                expect(place).to_be_hidden()
                expect(page.locator("#call-name")).to_have_text(person["name"])
                expect(page.locator("#dialogue-messages")).to_contain_text("Подведём итоги года?")
        assert not errors, errors
        context.close()
    browser.close()
    print(engine+": portrait and landscape, ring over full-screen location, accept and decline")


if __name__ == "__main__":
    with subprocess.Popen(["node", str(Path(__file__).with_name("fixture.mjs"))], stdout=subprocess.PIPE, text=True) as proc:
        try:
            fixture = json.loads(proc.stdout.readline())
            with sync_playwright() as p:
                for engine in sys.argv[1:] or ["chromium"]:
                    exercise(p, engine, fixture)
        finally:
            proc.terminate()
