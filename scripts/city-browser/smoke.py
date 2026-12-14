"""Browser smoke test using only a synthetic loopback fixture; no production credentials."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(p, engine, fixture):
    runner = getattr(p, engine)
    opts = {"executable_path": os.environ["CITY_CHROMIUM_BINARY"]} if engine == "chromium" and os.getenv("CITY_CHROMIUM_BINARY") else {}
    browser = runner.launch(**opts)
    device = dict(p.devices["iPhone 13"])
    if custom_viewport := os.getenv("CITY_TEST_VIEWPORT"):
        width, height = (int(value) for value in custom_viewport.split("x"))
        device["viewport"] = {"width": width, "height": height}
    context = browser.new_context(**device)
    page = context.new_page()
    reduced = os.getenv("CITY_REDUCED_MOTION") == "1"
    if reduced:
        page.emulate_media(reduced_motion="reduce")
    page.add_init_script("""(() => {
      const animate = Element.prototype.animate;
      const approaches = [];
      document.addEventListener("load", event => {
        const image = event.target;
        if (image.id === "city-location-background" && image.naturalWidth > 0) {
          image.setAttribute("data-test-decoded", image.getAttribute("src"));
        }
      }, true);
      Element.prototype.animate = function(frames, options) {
        if (this.getAttribute("data-approaching") === "true") {
          approaches.push({name:this.getAttribute("aria-label"),
            actors:[...document.querySelectorAll('#city-cast-layer button')].map(button => ({
              title:button.getAttribute('aria-label'), moving:button.getAttribute('data-approaching') === 'true',
            })), final:frames.at(-1).transform,
            stepAnimations:[...this.querySelectorAll('.city-cast-step-left,.city-cast-step-right')].map(leg => getComputedStyle(leg).animationName),
          });
          document.documentElement.setAttribute("data-test-approaches", JSON.stringify(approaches));
        }
        return animate.call(this, frames, options);
      };
    })()""")

    page.set_default_timeout(9_000)
    issues = []
    page.on("pageerror", lambda e: issues.append(str(e)))
    origin = fixture["url"]
    telegram = "window.Telegram={WebApp:{initData:" + json.dumps(fixture["signed"]) + ",ready(){},expand(){}}};"

    def route(req):
        if req.request.url == "https://telegram.org/js/telegram-web-app.js":
            req.fulfill(content_type="text/javascript", body=telegram)
        elif req.request.url.startswith((origin + "/", "blob:", "data:")):
            req.continue_()
        else:
            req.abort()

    page.route("**/*", route)
    def state(phase=None):
        headers = {"x-fixture-token": fixture["token"]}
        if phase:
            headers["x-fixture-phase"] = phase
            response = context.request.post(origin + "/fixture-state", headers=headers)
        else:
            response = context.request.get(origin + "/fixture-state", headers=headers)
        assert response.ok
        return response.json()

    def move_result(status):
        return page.expect_response(lambda r: r.url.endswith("/city-move") and r.status == status)

    state("club_closed")
    page.goto(origin + "/city-app", wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Жилой район")
    expect(page.locator("#sofia-city-status")).to_be_visible()
    expect(page.locator("#sofia-city-location")).to_contain_text("Дом / Кухня")
    expect(page.locator("#journal")).to_be_hidden()
    page.locator("#city-more-toggle").tap()
    expect(page.locator("#journal")).to_be_visible()
    expect(page.locator("#settings-tab")).to_be_visible()
    page.locator("#city-more-close").tap()
    expect(page.locator("#city-more-panel")).to_be_hidden()
    expect(page.locator(".city-quick-menu")).to_be_visible()
    expect(page.locator("#calendar")).to_be_visible()
    page.locator("#show-map").tap()
    expect(page.locator("#city-map-window")).to_be_visible()
    page.locator("#map-scale").tap()
    page.locator('#map [role="button"][aria-label^="Стрип-клуб"]').tap()
    expect(page.locator("#city-map-route-text")).to_contain_text("Вход с 22:00 до 06:00")
    expect(page.locator("#city-map-step")).to_be_hidden()
    # Selection is visual only, even when the point is two steps away.
    page.locator('#map [role="button"][aria-label^="Банк"]').tap()
    expect(page.locator("#city-map-route-text")).to_contain_text("Жилой район → Центр города → Банк")
    if page.viewport_size["height"] >= 560:
        step = page.locator("#city-map-step").bounding_box()
        assert step and step["y"] + step["height"] <= page.viewport_size["height"] + 2, step

    assert state()["moves"] == []
    state("reject")
    with move_result(409):
        page.locator("#city-map-step").tap()
    expect(page.locator("#city-map-route-text")).to_contain_text("Переход не подтверждён")
    assert state()["location"] == "residential"
    state("first")
    with move_result(200):
        page.locator("#city-map-step").tap()
    expect(page.locator("#city-map-step")).to_have_text("Перейти: Банк")
    assert state()["moves"] == ["center"]
    page.locator("#city-map-close").tap()
    page.locator("#city-location-open").tap()
    expect(page.locator("#city-full-location-title")).to_have_text("Центр города")
    expect(page.locator("#city-location-background")).to_have_attribute("data-test-decoded", re.compile("^blob:"))
    assert page.locator("#city-location-background").get_attribute("src").startswith("blob:")
    page.locator("#city-location-map").tap()
    page.locator("#city-map-destinations").get_by_role("button", name="Банк", exact=True).tap()
    with move_result(200):
        page.locator("#city-map-step").tap()
    expect(page.locator("#city-map-window")).to_be_hidden()
    window = page.locator("#city-location-window")
    expect(window).to_be_visible()
    expect(page.locator("#city-full-location-title")).to_have_text("Банк")

    assert state()["moves"] == ["center", "bank"]
    offer = window.locator(".invite")
    expect(offer).to_contain_text("София обращается к Максу")
    assert state()["meetCount"] == 0
    offer.get_by_role("button", name="Не сейчас").tap()
    expect(offer).to_have_count(0)
    page.locator("#city-location-refresh").tap()
    expect(offer).to_have_count(0)
    assert state()["meetCount"] == 0
    bounds = window.bounding_box()
    viewport = page.viewport_size
    assert abs(bounds["width"] - viewport["width"]) <= 2 and abs(bounds["height"] - viewport["height"]) <= 2, (bounds, viewport)
    # Simulate the visual viewport a zoomed iPhone exposes while Safari
    # retains the original layout viewport. Controls must stay inside it.
    resized = window.evaluate("""dialog => {
      const viewport = window.visualViewport;
      const vw = dialog.clientWidth, vh = dialog.clientHeight;
      const viewportBefore = Object.getOwnPropertyDescriptor(window, "visualViewport");
      if (!viewport) return null;
      const fake = {width:vw-24,height:vh-18,offsetLeft:12,offsetTop:9};
      Object.defineProperty(window,"visualViewport",{configurable:true,value:fake});
      window.dispatchEvent(new Event("resize"));
      const button=dialog.querySelector("#city-location-map").getBoundingClientRect();
      const bounds=dialog.getBoundingClientRect();
      if(viewportBefore)Object.defineProperty(window,"visualViewport",viewportBefore);
      else delete window.visualViewport;
      window.dispatchEvent(new Event("resize"));
      return {bounds:{x:bounds.x,y:bounds.y,w:bounds.width,h:bounds.height},right:button.right,expected:fake};
    }""")
    assert resized and abs(resized["bounds"]["x"]-12)<=2 and abs(resized["bounds"]["w"]-resized["expected"]["width"])<=2, resized
    assert resized["right"] <= resized["bounds"]["x"]+resized["bounds"]["w"]+2, resized

    background = page.locator("#city-location-background")
    expect(background).to_have_attribute("data-test-decoded", re.compile("/city-venue-art/bank-"))
    src = background.get_attribute("src")
    assert "/city-venue-art/bank-" in src
    cast = page.locator("#city-cast-layer")
    quiet = page.locator("#city-quiet-presence")
    expect(quiet).to_have_text("София заполняет бланк.")
    venue_condition = page.locator("#city-venue-condition")
    expect(venue_condition).to_have_text("У стойки: Сейчас очередь.")
    assert state()["meetCount"] == 0
    expect(cast.get_by_role("button", name="Поговорить: София")).to_be_visible()
    expect(cast.get_by_role("button", name="Поговорить: Анна")).to_have_count(0)
    expect(cast.locator("svg")).to_have_count(1)
    expect(cast.locator(".city-cast-step-left,.city-cast-step-right")).to_have_count(2)
    expect(cast.locator("img, image, rect")).to_have_count(0)
    figure = cast.locator("svg")
    feet = lambda box: box["y"] + box["height"] * 178 / 188
    original = figure.bounding_box()
    assert original["height"] > 60
    wardrobe = page.locator("#city-sofia-look")
    expect(wardrobe).to_have_count(1)
    expect(wardrobe.locator("optgroup")).to_have_count(6)
    expect(wardrobe.locator("option[value^='wardrobe-v2-']")).to_have_count(25)
    expect(wardrobe.locator("optgroup[label='Дом'] option[value='wardrobe-v2-home-satin-black-lace']")).to_have_count(1)
    wide = viewport["width"] > viewport["height"] and viewport["height"] <= 520
    # The current bank plate uses an architectural floor rather than a fixed
    # percentage of the screen. Check the screen-space contact after cropping.
    expect(window).to_have_attribute("data-architectural-plate", "bank")
    dims = background.evaluate("img => [img.naturalWidth, img.naturalHeight]")
    art_height = dims[1] * max(viewport["width"] / dims[0], viewport["height"] / dims[1])
    y_offset = (viewport["height"] - art_height) / 2
    floor = min(y_offset + art_height * .795, viewport["height"] - 41) / viewport["height"]
    assert abs(feet(original) / viewport["height"] - floor) < .02, (original, viewport)
    actions_box = page.locator(".city-location-lower").bounding_box()
    if wide:
        assert actions_box["x"] + actions_box["width"] < original["x"], (actions_box, original)
    else:
        assert actions_box["y"] > original["y"] + original["height"], (actions_box, original)

    state("second")
    page.locator("#city-location-refresh").tap()
    expect(cast.get_by_role("button", name="Поговорить: София")).to_have_count(0)
    expect(cast.get_by_role("button", name="Поговорить: Анна")).to_be_visible()
    expect(quiet).to_be_hidden()
    expect(venue_condition).to_be_hidden()
    expect(background).to_have_attribute("src", src)
    # The same calibrated floor is used for any resident in the same room.
    assert abs(feet(figure.bounding_box()) / viewport["height"] - floor) < .02
    state("reject_meet")
    page.locator("#city-location-refresh").tap()
    expect(cast.get_by_role("button", name="Поговорить: София")).to_be_visible()
    expect(window).to_have_attribute("data-location-depth", "hall")
    # Adding someone to the same floor does not resize Sofia or move her feet.
    group_sofia = cast.get_by_role("button", name="Поговорить: София").locator("svg").bounding_box()
    group_anna = cast.get_by_role("button", name="Поговорить: Анна").locator("svg").bounding_box()
    assert abs(original["height"] - group_sofia["height"]) < 1, (original, group_sofia)
    assert abs(feet(group_sofia) - feet(group_anna)) < 2, (group_sofia, group_anna)
    with page.expect_response(lambda r: r.url.endswith("/city-meet") and r.status == 409):
        cast.get_by_role("button", name="Поговорить: Анна").tap()
    expect(page.locator("#city-location-meet-note")).to_have_text("Собеседник уже не в этой комнате.")
    assert json.loads(page.locator("html").get_attribute("data-test-approaches") or "[]") == []
    expect(window).to_be_visible()
    state("together")
    page.locator("#city-location-refresh").tap()
    expect(offer).to_contain_text("Анна обращается к Максу")
    with page.expect_response(lambda r: r.url.endswith("/city-meet") and r.status == 200):
        offer.get_by_role("button", name="Ответить").tap()
    expect(window).to_be_hidden()
    expect(page.locator("#stories-panel")).to_be_visible()
    assert state()["meetCount"] == 1
    expect(page.locator("#story-nearby-speaker")).to_contain_text("Анна")
    motions = json.loads(page.locator("html").get_attribute("data-test-approaches") or "[]")
    if reduced:
        assert motions == []
    else:
        assert len(motions) == 1 and motions[0]["name"] == "Поговорить: Анна", motions
        assert {actor["title"]: actor["moving"] for actor in motions[0]["actors"]} == {"Поговорить: Анна": True, "Поговорить: София": False}, motions
        assert "scale(1.22)" in motions[0]["final"]
        assert motions[0]["stepAnimations"] == ["city-cast-step-left","city-cast-step-right"], motions

    state("room-hop")
    page.locator("#map-tab").tap()
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#city-location-open").tap()
    expect(page.locator("#city-full-location-title")).to_have_text("Прихожая")
    window.evaluate("""el => el.addEventListener("close",()=>el.dataset.closedDuringRoomHop="1")""")
    page.locator("#city-room-toggle").tap()
    page.locator("#city-room-list").get_by_role("button",name="Гостиная",exact=True).tap()
    expect(page.locator("#city-full-location-title")).to_have_text("Гостиная")
    expect(venue_condition).to_be_hidden()
    expect(window).to_be_visible()
    expect(page.locator("#city-map-window")).to_be_hidden()
    assert state()["moves"][-2:]==["home","homeliving"]
    page.locator("#city-room-toggle").tap()
    page.locator("#city-room-list").get_by_role("button",name="Спальня",exact=True).tap()
    expect(page.locator("#city-full-location-title")).to_have_text("Спальня")
    assert state()["moves"][-2:]==["home","homebedroom"]
    assert window.get_attribute("data-closed-during-room-hop") is None
    page.locator("#city-room-toggle").tap()
    page.locator("#city-room-list").get_by_role("button",name="Кухня",exact=True).tap()
    expect(page.locator("#city-full-location-title")).to_have_text("Кухня")
    expect(quiet).to_have_text("София заваривает чай.")
    expect(page.locator("#city-npc-panel")).to_be_hidden()
    expect(venue_condition).to_be_hidden()
    home_button=page.locator("#city-home-sofia")
    expect(home_button).to_have_text("Поговорить с Софией")
    for room in ["Ванная","Балкон"]:
        page.locator("#city-room-toggle").tap()
        page.locator("#city-room-list").get_by_role("button",name=room,exact=True).tap()
        expect(page.locator("#city-full-location-title")).to_have_text(room)
        expect(home_button).to_have_text("Позвать Софию")
    with page.expect_response(lambda r:r.url.endswith("/city-meet") and r.request.headers.get("x-city-location")=="homebalcony" and r.status==200):
        home_button.tap()
    expect(window).to_be_hidden()
    expect(page.locator("#stories-panel")).to_be_visible()
    assert state()["meetCount"] == 2
    state("room-hop")  # Release the fixture scene before the shared incoming-call tests.

    assert not issues, issues
    browser.close()
    print(f"{engine}: mobile navigation, denied move, full-screen background, confirmed silhouettes and tap passed")


if __name__ == "__main__":
    fixture_script = Path(__file__).with_name("fixture.mjs")
    proc = subprocess.Popen(["node", str(fixture_script)], stdout=subprocess.PIPE, text=True)
    try:
        table = json.loads(proc.stdout.readline())
        with sync_playwright() as pw:
            for browser_name in sys.argv[1:] or ["chromium"]:
                exercise(pw, browser_name, table)
                if not os.getenv("CITY_TEST_VIEWPORT"):
                    from incoming_phone_smoke import exercise as ring_exercise
                    ring_exercise(pw, browser_name, table)
    finally:
        proc.terminate()
        proc.wait(timeout=10)
