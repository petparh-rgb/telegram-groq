"""Check the real 3D entry point against a synthetic local City session."""
import json
import os
from pathlib import Path
import subprocess
import sys
from playwright.sync_api import expect, sync_playwright

engine = sys.argv[1]
env = dict(os.environ, CITY_GYM_FIXTURE="1")
fixture = subprocess.Popen(
    ["node", str(Path(__file__).with_name("fixture.mjs"))],
    stdout=subprocess.PIPE, text=True, env=env,
)
try:
    info = json.loads(fixture.stdout.readline())
    url = info["url"]
    telegram = "window.Telegram={WebApp:{initData:"+json.dumps(info["signed"])+",ready(){},expand(){}}};"
    with sync_playwright() as p:
        opts = {}
        if engine == "chromium":
            opts["args"] = ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"]
            if os.getenv("CITY_CHROMIUM_BINARY"):
                opts["executable_path"] = os.environ["CITY_CHROMIUM_BINARY"]
        browser = getattr(p,engine).launch(**opts)
        device = dict(p.devices["iPhone 13"])
        device["viewport"] = {"width": 390, "height": 664}
        context = browser.new_context(**device, reduced_motion="reduce")

        def load(context):
            page = context.new_page()
            page.route("https://telegram.org/js/telegram-web-app.js",
                       lambda r:r.fulfill(content_type="application/javascript",body=telegram))
            fetched = []
            page.on("request", lambda r:fetched.append(r.url) if "/city-gym-3d/" in r.url else None)
            page.goto(url+"/city-app",wait_until="domcontentloaded")
            expect(page.locator("#hero-position")).to_contain_text("Тренажёрный зал")
            page.locator("#city-location-open").click()
            expect(page.locator("#city-gym-open")).to_be_visible()
            assert fetched == [], "3D code was fetched before opening the demo"
            return page, fetched

        page, fetched = load(context)
        page_errors = []
        page.on("pageerror", lambda e:page_errors.append(str(e)))
        page.locator("#city-gym-open").click()
        canvas = page.locator("#city-gym-canvas")
        screenshot = os.getenv("CITY_GYM_SCREENSHOT")
        # Linux WebKit may not have a WebGL2 context; the real fallback must still work.
        if engine == "chromium":
            expect(canvas).to_have_attribute("data-view-ready", "true", timeout=25000)
            before=canvas.get_attribute("data-camera-azimuth")
            assert before
            assert 0 < int(canvas.get_attribute("data-draw-calls")) <= 170
            assert 20000 < int(canvas.get_attribute("data-triangles")) < 125000
            page.get_by_role("button", name="Камера вправо").click()
            expect(canvas).not_to_have_attribute("data-camera-azimuth",before)
            page.get_by_role("button", name="Сброс", exact=True).click()
            expect(canvas).to_have_attribute("data-camera-azimuth",before)
            if screenshot: page.screenshot(path=screenshot)
            page.get_by_role("button", name="Обойти Софию").click()
            expect(canvas).not_to_have_attribute("data-camera-azimuth",before)
            page.locator("#city-gym-close").click()
            expect(page.locator("#city-gym-dialog")).to_be_hidden()
            expect(page.locator("#city-location-window")).to_be_visible()
            expect(canvas).not_to_have_attribute("data-view-ready","true")
            assert len(set(fetched)) == 5, fetched
            assert not page_errors, page_errors
        else:
            ready = page.locator("#city-gym-canvas[data-view-ready=true]")
            fallback = page.locator("#city-gym-note:not([hidden])")
            expect(ready.or_(fallback)).to_be_visible(timeout=20000)
            if ready.is_visible():
                page.locator("#city-gym-close").click()
            else:
                expect(page.locator("#city-gym-note")).to_contain_text("Обычный зал")
        page.close()

        # Independently force WebGL2 to be unavailable and check the unchanged 2D fallback.
        context.add_init_script("""(() => {
          const native=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,...args) {
            return type === 'webgl2' ? null : native.call(this,type,...args);
          };
        })()""")
        page,_=load(context)
        page.locator("#city-gym-open").click()
        expect(page.locator("#city-gym-note")).to_contain_text("Обычный зал")
        expect(page.locator("#city-gym-dialog")).to_be_hidden()
        expect(page.locator("#city-location-window")).to_be_visible()
        browser.close()
        print(f"{engine}: 3D gym entry / 2D fallback verified")
finally:
    fixture.terminate()
    fixture.wait(timeout=10)
