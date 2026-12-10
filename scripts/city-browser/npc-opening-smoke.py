"""Signed iPhone-shaped browser test for autonomous resident openings."""
import json
import os
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def exercise(pw, engine):
    path = Path(__file__).with_name("fixture.mjs")
    proc = subprocess.Popen(["node", str(path)], stdout=subprocess.PIPE, text=True,
                            env={**os.environ, "CITY_NPC_OPENING_FIXTURE": "1"})
    try:
        fixture = json.loads(proc.stdout.readline())
        browser = getattr(pw, engine).launch()
        page = browser.new_page(**pw.devices["iPhone 13"])
        origin = fixture["url"]
        issues = []
        page.on("pageerror", lambda e: issues.append(str(e)))
        telegram = "window.Telegram={WebApp:{initData:"+json.dumps(fixture["signed"])+",ready(){},expand(){}}};"

        def route(req):
            url = req.request.url
            if url == "https://telegram.org/js/telegram-web-app.js":
                req.fulfill(content_type="text/javascript", body=telegram)
            elif url.startswith((origin+"/", "blob:", "data:")):
                req.continue_()
            else:
                req.abort()

        def state(phase=None):
            hdr = {"x-fixture-token": fixture["token"]}
            if phase:
                r = page.request.post(origin+"/fixture-state", headers={**hdr, "x-fixture-phase": phase})
            else:
                r = page.request.get(origin+"/fixture-state", headers=hdr)
            assert r.ok
            return r.json()

        page.route("**/*", route)
        page.goto(origin+"/city-app", wait_until="domcontentloaded")
        screen = page.locator("#city-location-window")
        panel = page.locator("#city-npc-panel")
        page.locator("#city-location-open").tap()
        expect(screen).to_be_visible()
        expect(panel).to_be_hidden()
        assert state()["npcStories"] == []
        state("npc-one")
        page.locator("#city-location-refresh").tap()
        expect(panel).to_be_visible()
        expect(panel).to_contain_text("Привет, Макс! У тебя есть минутка?")
        assert state()["npcActive"] is None
        assert len(state()["npcStories"][0]["messages"]) == 1
        page.locator("#city-npc-later").tap()
        expect(panel).to_be_hidden()
        expect(screen).to_be_visible()
        page.locator("#city-location-refresh").tap()
        expect(panel).to_be_hidden()
        assert len(state()["npcStories"]) == 1
        state("npc-two")
        page.locator("#city-location-refresh").tap()
        expect(panel).to_be_visible()
        page.locator("#city-npc-text").fill("Да, конечно")
        page.locator("#city-npc-send").tap()
        expect(panel).to_contain_text("Да, давай поговорим.")
        expect(screen).to_be_visible()
        records = state()["npcStories"]
        assert len(records) == 2
        assert [m["role"] for m in records[1]["messages"]] == ["assistant", "user", "assistant"]
        assert records[1]["messages"][1]["text"] == "Да, конечно"
        assert state()["npcActive"] == records[1]["id"]
        assert not issues, issues
        browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in sys.argv[1:] or ["chromium"]:
            exercise(pw, engine)
