"""Verifies private Safari-style entry against a TLS loopback fixture."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(driver, engine, fixture):
    runner = getattr(driver, engine)
    env_binary = os.getenv("CITY_CHROMIUM_BINARY")
    opts = {"executable_path": env_binary} if engine == "chromium" and env_binary else {}
    browser = runner.launch(**opts)
    origin = fixture["url"]
    telegram = "window.Telegram={WebApp:{initData:" + json.dumps(fixture["signed"]) + ",ready(){},expand(){}}};"
    errors = []

    def make_page():
        context = browser.new_context(**driver.devices["iPhone 13"], ignore_https_errors=True)
        page = context.new_page()
        page.set_default_timeout(9_000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        def route(r):
            if r.request.url == "https://telegram.org/js/telegram-web-app.js":
                r.fulfill(content_type="text/javascript", body=telegram)
            elif r.request.url.startswith((origin + "/", "blob:", "data:")):
                r.continue_()
            else:
                r.abort()
        page.route("**/*",route)
        return context,page

    tc,tg = make_page()
    wc,web = make_page()
    web_headers=[]
    web.on("request",lambda request: web_headers.append(request.headers) if request.url.startswith(origin+"/city-api") else None)
    web.goto(origin + "/city-web",wait_until="domcontentloaded")
    expect(web.locator("#city-web-gate-status")).to_contain_text("пока нет входа")
    expect(web.locator("#city-shell")).to_be_hidden()
    assert web_headers == []
    manifest_link=web.locator('link[rel="manifest"]')
    expect(manifest_link).to_have_attribute("href","/city-web/manifest.webmanifest")
    manifest=wc.request.get(origin+manifest_link.get_attribute("href")).json()
    assert manifest["display"]=="standalone" and manifest["start_url"]=="/city-web"
    tg.goto(origin + "/city-app",wait_until="domcontentloaded")
    expect(tg.locator("#hero-position")).to_contain_text("Жилой район")
    tg.locator("#city-more-toggle").tap()
    tg.locator("#settings-tab").tap()
    expect(tg.locator("#city-web-pair-settings")).to_be_visible()
    tg.locator("#city-web-pair-request").tap()
    pair = tg.locator("#city-web-pair-open")
    expect(pair).to_have_attribute("href",re.compile(r"^/city-web#pair=[A-Za-z0-9_-]+$"))
    path=pair.get_attribute("href")
    web.goto(origin+path,wait_until="domcontentloaded")
    expect(web.locator("#hero-position")).to_contain_text("Жилой район")
    expect(web.locator("#city-web-gate")).to_be_hidden()
    assert web.url == origin + "/city-web"
    assert web_headers and all("x-telegram-init-data" not in h for h in web_headers)
    cookies=wc.cookies()
    assert len(cookies)==1 and cookies[0]["name"].startswith("__Host-"),cookies
    assert cookies[0]["httpOnly"] and cookies[0]["secure"] and cookies[0]["sameSite"]=="Strict",cookies
    web.locator("#show-map").tap()
    web.locator("#city-map-destinations").get_by_role("button",name="Центр города",exact=True).tap()
    with web.expect_response(lambda r:r.url.endswith("/city-move") and r.status==200):
        web.locator("#city-map-step").tap()
    expect(web.locator("#city-full-location-title")).to_have_text("Центр города")
    tg.locator("#map-tab").tap()
    expect(tg.locator("#hero-position")).to_contain_text("Центр города")
    # Create one fictional resident through the browser; it must appear in both
    # authorized surfaces, with vector character art and no image fetch.
    web.locator("#city-location-close").tap()
    web.locator("#characters-tab").tap()
    expect(web.locator("#city-resident-open")).to_be_visible()
    sofia_card=web.locator("#character-cards button").filter(has_text="София")
    expect(sofia_card.locator("img.city-cutout")).to_be_visible()
    expect(sofia_card.locator("img.city-cutout")).to_have_js_property("naturalWidth", 848)
    expect(sofia_card.locator("img.city-cutout")).to_have_attribute("src",re.compile("^blob:"))

    sofia_card.tap()
    expect(web.locator("#profile-age")).to_have_text("23")
    expect(web.locator("#profile-photo img")).to_have_attribute("src",re.compile(r"^/city-civic-art/sofia-studio-[a-f0-9]{20}\.webp$"))
    expect(web.locator("#profile-photo img")).not_to_have_js_property("naturalWidth", 0)
    web.locator("#profile-back").tap()

    for name,prefix in [("Алина","alina"),("Виктория","victoria")]:
        web.locator("#character-cards button").filter(has_text=name).tap()
        expect(web.locator("#profile-look option")).to_have_count(3)
        expect(web.locator("#profile-photo img")).to_be_visible()
        for suffix in ["gym","evening"]:
            look=prefix+"-"+suffix
            with web.expect_response(lambda r:r.url.endswith("/city-character-cutout") and r.request.headers.get("x-city-outfit-look")==look and r.status==200):
                web.locator("#profile-look").select_option(look)
            expect(web.locator("#profile-photo img")).to_have_attribute("src",re.compile("^blob:"))
            expect(web.locator("#profile-photo img")).not_to_have_js_property("naturalWidth", 0)
        web.locator("#profile-back").tap()

    web.locator("#city-resident-open").tap()
    expect(web.locator("#city-resident-dialog")).to_be_visible()
    web.locator("#city-resident-name").fill("Тестовый житель")
    web.locator("#city-resident-profession").fill("Смотритель")
    web.locator("#city-resident-personality").fill("Спокойный и внимательный")
    with web.expect_response(lambda r:r.url.endswith("/city-character-create") and r.status==201):
        web.locator("#city-resident-submit").tap()
    expect(web.locator("#city-resident-dialog")).to_be_hidden()
    expect(web.locator("#profile-name")).to_have_text("Тестовый житель")
    expect(web.locator("#profile-photo svg")).to_be_visible()
    expect(web.locator("#profile-photo img")).to_have_count(0)
    tg.locator("#refresh").tap()
    tg.locator("#characters-tab").tap()
    card=tg.locator("#character-cards button").filter(has_text="Тестовый житель")
    expect(card).to_be_visible()
    expect(card.locator("svg")).to_be_visible()
    expect(card.locator("img")).to_have_count(0)

    web.locator("#stories-tab").tap()
    archived_row = web.locator("#story-list .entry").filter(has_text="Вечер без Софии")
    expect(archived_row.get_by_role("button", name="Продолжить")).to_have_count(0)
    archived_row.get_by_role("button", name="Читать переписку").tap()
    expect(web.locator("#story-send-row")).to_be_hidden()
    stage=web.locator("#city-story-stage")
    expect(stage).to_be_visible()
    expect(stage.locator("#city-story-stage-place")).to_have_text("Ресторан")
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("src",re.compile("^blob:"))
    expect(stage.locator(".story-stage-person")).to_have_count(4)
    expect(stage.get_by_role("img",name="Анна в полный рост").locator("img.city-cutout")).to_be_visible()
    expect(stage.get_by_role("img",name="Артём в полный рост").locator("img.city-cutout")).to_be_visible()
    expect(stage.get_by_role("img",name="Тестовый житель в полный рост").locator("svg")).to_have_count(1)
    assert stage.locator("#city-story-stage-cast").evaluate("(el) => el.scrollWidth > el.clientWidth")
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()

    web.locator("#story-list .entry").filter(has_text="Разговор дома").get_by_role("button",name="Переписка").tap()
    transcript=web.locator("#story-transcript")
    expect(transcript).to_have_attribute("data-full","")
    expect(stage).to_be_visible()
    extent=stage.evaluate("""el => {
      const r=el.getBoundingClientRect(),v=window.visualViewport;
      return [r.width-v.width,r.height-v.height];
    }""")
    assert all(abs(n)<3 for n in extent),extent
    expect(web.locator("#story-draft")).to_be_visible()
    web.locator("#story-draft").fill("Черновик остаётся")
    web.locator("#story-full-chat-toggle").tap()
    expect(web.locator("#story-conversation")).to_be_hidden()
    expect(web.locator("#story-draft")).to_have_value("Черновик остаётся")
    # Safari may retain a panned viewport after dismissal of the keyboard.
    # Recover the same live scene in normal document flow, keeping the draft.
    web.evaluate("""() => {
      document.activeElement?.blur();
      const viewport=window.visualViewport;
      const previous=Object.getOwnPropertyDescriptor(window,"visualViewport");
      Object.defineProperty(window,"visualViewport",{configurable:true,value:{
        width:320,height:710,offsetLeft:28,offsetTop:300,scale:1.15
      }});
      viewport.dispatchEvent(new Event("scroll"));
      if(previous)Object.defineProperty(window,"visualViewport",previous);
      else delete window.visualViewport;
    }""")
    expect(transcript).not_to_have_attribute("data-full","")
    expect(web.locator("#story-full-toggle")).to_have_text("Во весь экран")
    expect(web.locator("#story-conversation")).to_be_visible()
    expect(web.locator("#story-draft")).to_have_value("Черновик остаётся")
    expect(stage).to_have_attribute("data-composition","home-sofia")
    expect(stage).to_have_attribute("data-depth","hall")
    expect(stage.locator(".hall-far")).to_have_attribute("src",re.compile("^blob:"))
    expect(stage.locator(".hall-near")).to_have_attribute("src",re.compile("^blob:"))
    stage.evaluate("""el => {
      const r=el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent("pointermove",{pointerType:"mouse",clientX:r.right-8}));
    }""")
    depth=stage.evaluate("""el=>[...el.querySelectorAll(".hall-far,.hall-near")].map(x=>getComputedStyle(x).getPropertyValue(x.className==="hall-far"?"--hall-far":"--hall-near"))""")
    assert float(depth[0].removesuffix("px"))<float(depth[1].removesuffix("px")),depth
    stage.dispatch_event("pointerleave")
    stage.evaluate("""el => {
      el.dispatchEvent(new PointerEvent("pointerdown",{pointerId:6,pointerType:"touch",clientX:80}));
      el.dispatchEvent(new PointerEvent("pointermove",{pointerId:6,pointerType:"touch",clientX:25}));
    }""")
    assert float(stage.evaluate("el=>el.style.getPropertyValue('--hall-near')").removesuffix("px"))<0
    stage.dispatch_event("pointercancel")
    expect(stage.locator("#city-story-stage-place")).to_have_text("Прихожая")
    expect(stage.locator(".story-stage-person img.city-cutout")).to_be_visible()
    layout=stage.evaluate("""el => {
      const box=el.getBoundingClientRect(), a=el.querySelector(".story-stage-person");
      const sprite=a.getBoundingClientRect(), img=a.querySelector("img");
      return {x:(sprite.x+sprite.width/2-box.x)/box.width,
              height:sprite.height/box.height, footing:(sprite.bottom-box.top)/box.height,
              label:getComputedStyle(el.querySelector(".story-stage-label")).top, light:getComputedStyle(img).filter,
              grounded:getComputedStyle(a,"::before").backgroundImage, softShadow:getComputedStyle(a,"::after").backgroundImage};
    }""")
    assert .55 < layout["x"] < .66 and .81 < layout["height"] < .88 and .90 < layout["footing"] < .94, layout
    assert layout["label"]=="8px",layout
    assert "sepia" in layout["light"] and "radial-gradient" in layout["grounded"] and "radial-gradient" in layout["softShadow"],layout
    expect(web.locator("#story-draft")).to_be_visible()
    web.locator("#story-draft").fill("Привет, София!")
    # Simulate the visual viewport with a keyboard without hiding the layout viewport.
    web.evaluate("""() => {
      const viewport = window.visualViewport;
      const fake = {width:340,height:345,offsetLeft:17,offsetTop:54,scale:1};
      Object.defineProperty(window,"visualViewport",{configurable:true,value:fake});
      viewport.dispatchEvent(new Event("resize"));
    }""")
    expect(web.locator("html")).to_have_attribute("data-story-keyboard","")
    compose=web.locator("#story-send-row").evaluate("el => { const r=el.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom}; }")
    assert compose["left"]>=17 and compose["right"]<=357 and compose["bottom"]<=395, compose
    expect(web.locator(".bottom")).to_be_hidden()
    with web.expect_response(lambda r:r.url.endswith("/city-story-message") and r.status==200):
        web.locator("#story-send").tap()
    web.evaluate("""() => { delete window.visualViewport;window.dispatchEvent(new Event("resize")); }""")
    expect(web.locator("html")).not_to_have_attribute("data-story-keyboard","")
    if os.getenv("CITY_HALL_VISUAL_SCREENSHOT"):
        stage.screenshot(path=os.environ["CITY_HALL_VISUAL_SCREENSHOT"])
    before_src=stage.locator("#city-story-stage-bg").get_attribute("src")
    assert wc.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"bedroom"}).ok
    with web.expect_response(lambda r:r.url.endswith("/city-story-backdrop") and r.request.headers.get("x-story-location")=="homebedroom" and r.status==200):
        web.locator("#story-transcript-refresh").tap()
    expect(stage.locator("#city-story-stage-place")).to_have_text("Спальня")
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("src",re.compile("^blob:"))
    assert stage.locator("#city-story-stage-bg").get_attribute("src")!=before_src
    assert stage.get_attribute("data-composition") is None and stage.get_attribute("data-depth") is None
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()
    assert stage.get_attribute("data-composition") is None
    assert stage.get_attribute("data-depth") is None

    def reopen_bedroom(phase):
        assert wc.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":phase}).ok
        web.locator("#story-list .entry").filter(has_text="Разговор дома").get_by_role("button",name="Переписка").tap()
        expect(stage.locator("#city-story-stage-place")).to_have_text("Спальня")

    reopen_bedroom("bedroom_duo")
    expect(stage).to_have_attribute("data-layout","bedroom-duo")
    expect(stage.locator(".story-stage-person img.city-cutout")).to_have_count(2)
    transcript=web.locator("#story-transcript")
    was_full=transcript.get_attribute("data-full") is not None
    if not was_full:
        web.locator("#story-full-toggle").tap()
    expect(transcript).to_have_attribute("data-full","")
    conversation=web.locator(".story-conversation")
    if not conversation.is_visible():
        web.locator("#story-full-chat-toggle").tap()
    expect(conversation).to_be_visible()
    layout=stage.evaluate("""el => {
      const rect = node => node.getBoundingClientRect();
      return {cast: [...el.querySelectorAll('.story-stage-person')].map(rect),
        feet: [...el.querySelectorAll('.story-stage-person img.city-cutout')].map(rect),
        floor:rect(el.querySelector('.story-stage-cast')),
        room:rect(el), top:rect(document.querySelector('.story-top')),
        chat:rect(document.querySelector('.story-conversation')),
        composer:rect(document.querySelector('#story-send-row'))};
    }""")
    first, second=layout["cast"]
    assert abs(first["bottom"]-second["bottom"]) <= 2, layout
    # The two cutouts use the bedroom-specific foreground, rather than the
    # generic room inset (whose higher specificity used to leave them floating).
    room=layout["room"]
    assert .95 < (layout["floor"]["bottom"]-room["top"])/room["height"] < .99, layout
    assert all((foot["bottom"]-room["top"])/room["height"] > .87 for foot in layout["feet"]), layout
    assert abs(layout["feet"][0]["bottom"]-layout["feet"][1]["bottom"]) <= 2, layout
    assert min(first["height"],second["height"]) >= 100, layout
    assert layout["top"]["bottom"] <= layout["room"]["top"]+1, layout
    assert layout["room"]["bottom"] <= layout["chat"]["top"]+1, layout
    assert layout["chat"]["bottom"] <= layout["composer"]["top"]+1, layout
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()
    reopen_bedroom("bedroom_duo_seated")
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-dmitry-seated")
    expect(stage.locator(".story-stage-person")).to_have_count(0)
    assert stage.locator(".story-stage-bg").evaluate("img => getComputedStyle(img).objectFit")=="contain"
    if os.getenv("CITY_DUO_VISUAL_SCREENSHOT"):
        transcript.screenshot(path=os.environ["CITY_DUO_VISUAL_SCREENSHOT"])
    if not was_full:
        web.locator("#story-full-toggle").tap()
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()

    reopen_bedroom("bedroom_composed")
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-seated")
    expect(stage.locator(".story-stage-person")).to_have_count(0)
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("alt","София в домашней одежде сидит на кровати")
    web.locator("#story-draft").fill("Во что ты одета?")
    with web.expect_response(lambda r:r.url.endswith("/city-story-message") and r.status==200) as outfit_response:
        web.locator("#story-send").tap()
    assert outfit_response.value.request.post_data_json["sofiaOutfitView"] == {
        "locationId": "homebedroom", "key": "homebedroom-sofia-seated"
    }
    assert outfit_response.value.request.post_data_json["sceneOutfitView"] == {
        "locationId": "homebedroom", "composition": "homebedroom-sofia-seated", "people": []
    }
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-seated")

    initial_view=web.viewport_size
    for width,height in [(initial_view["width"],initial_view["height"]),(1200,780),(1200,410)]:
        web.set_viewport_size({"width":width,"height":height})
        framing=stage.evaluate("""el=>{
          const img=el.querySelector("img"), css=getComputedStyle(el), imageStyle=getComputedStyle(img);
          return {fit:imageStyle.objectFit,frameRatio:css.aspectRatio,height:el.offsetHeight,
                  imageWidth:img.naturalWidth,imageHeight:img.naturalHeight};
        }""")
        assert framing["fit"]=="contain" and framing["frameRatio"]=="4 / 3",framing
        assert framing["height"] <= min(height*.68,560)+1,framing
        assert framing["imageWidth"]>0 and framing["imageHeight"]>0,framing
    web.set_viewport_size(initial_view)
    assert stage.get_attribute("data-depth") is None
    if os.getenv("CITY_BEDROOM_VISUAL_SCREENSHOT"):
        stage.screenshot(path=os.environ["CITY_BEDROOM_VISUAL_SCREENSHOT"])
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()
    assert stage.get_attribute("data-framing") is None

    reopen_bedroom("bedroom_pair")
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-artem")
    expect(stage.locator(".story-stage-person")).to_have_count(0)
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("alt","София на кровати и Артём в кресле в спальне")
    if os.getenv("CITY_PAIR_VISUAL_SCREENSHOT"):
        stage.screenshot(path=os.environ["CITY_PAIR_VISUAL_SCREENSHOT"])
    web.locator("#story-draft").fill("София и Артём целуются.")
    with web.expect_response(lambda r:r.url.endswith("/city-story-message") and r.status==200):
        web.locator("#story-send").tap()
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-artem-kiss")
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("alt","София и Артём обнимаются и целуются")

    for text,key in [
        ("София и Артём садятся рядом на краю кровати.", "bed-edge"),
        ("София и Артём целуются у окна.", "window-kiss"),
        ("София положила голову на грудь Артёма.", "sofia-rests"),
        ("Артём положил голову на грудь Софии.", "artem-rests"),
        ("Артём отстраняется от Софии.", ""),
    ]:
        web.locator("#story-draft").fill(text)
        with web.expect_response(lambda r:r.url.endswith("/city-story-message") and r.status==200):
            web.locator("#story-send").tap()
        expect(stage).to_have_attribute("data-framing","homebedroom-sofia-artem"+("-"+key if key else ""))

    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()

    reopen_bedroom("bedroom_trio")
    expect(stage).to_have_attribute("data-framing","homebedroom-sofia-artem-vlad")
    expect(stage.locator(".story-stage-person")).to_have_count(0)
    expect(stage.locator("#city-story-stage-bg")).to_have_attribute("alt","София, Артём и Влад разговаривают в спальне")
    web.locator("#story-transcript-back").tap()
    expect(stage).to_be_hidden()

    with web.expect_response(lambda r:r.url.endswith("/city-story-backdrop") and
                             r.request.headers.get("x-story-location")=="homebedroom" and
                             not r.request.headers.get("x-story-composition") and r.status==200):
        reopen_bedroom("bedroom_corrupt")
    expect(stage.locator(".story-stage-person")).to_have_count(1)
    expect(stage.locator(".story-stage-person")).to_be_visible()
    assert stage.get_attribute("data-framing") is None
    assert stage.get_attribute("data-depth") is None

    assert wc.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"street-story"}).ok
    web.locator("#story-transcript-refresh").tap()
    expect(stage).to_have_attribute("data-layout","residential-single")
    street=stage.evaluate("""el => {
      const a=el.querySelector(".story-stage-person").getBoundingClientRect(), b=el.getBoundingClientRect();
      return [(a.left+a.width/2-b.left)/b.width,a.height/b.height,(a.bottom-b.top)/b.height];
    }""")
    assert .26<street[0]<.30 and .57<street[1]<.63 and .80<street[2]<.85,street

    assert wc.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"post-shower"}).ok
    web.locator("#story-transcript-refresh").tap()
    expect(stage).to_have_attribute("data-framing","homebathroom-sofia-shower-front")
    selector=web.get_by_role("combobox",name="Ракурс после душа")
    expect(selector).to_be_visible()
    for hand in ("side","back"):
        key="homebathroom-sofia-shower-"+hand
        with web.expect_response(lambda r:r.url.endswith("/city-story-backdrop") and r.request.headers.get("x-story-composition")==key and r.status==200):
            selector.select_option(key)
        expect(stage).to_have_attribute("data-framing",key)
    assert wc.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"street-story"}).ok
    web.locator("#story-transcript-refresh").tap()
    expect(selector).to_be_hidden()
    expect(stage).to_have_attribute("data-layout","residential-single")

    web.goto(origin+"/city-web?view=chat",wait_until="domcontentloaded")
    web.locator("#stories-tab").tap()
    web.locator("#story-list .entry").filter(has_text="Разговор дома").get_by_role("button",name="Переписка").tap()
    expect(web.locator("#story-transcript")).not_to_have_attribute("data-full","")
    expect(web.locator("#story-draft")).to_be_visible()
    web.locator("#story-full-toggle").tap()
    expect(web.locator("#story-transcript")).to_have_attribute("data-full","")

    web.locator("#story-full-toggle").tap()
    rc,replayed=make_page()
    replayed.goto(origin+path,wait_until="domcontentloaded")
    expect(replayed.locator("#city-web-paste-status")).to_contain_text("уже использован или истёк")
    expect(replayed.locator("#city-shell")).to_be_hidden()
    assert not rc.cookies()
    # Recreate an installed app's cookie jar; a fresh authorized link can be
    # pasted without navigating outside the standalone window.
    pc, pasted = make_page()
    pasted.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true});")
    pasted.goto(origin+manifest["start_url"],wait_until="domcontentloaded")
    expect(pasted.locator("#city-web-gate-status")).to_contain_text("пока нет входа")
    expect(pasted.get_by_label("Код доступа")).to_be_visible()
    expect(pasted.get_by_role("button", name="Войти в Новоленд")).to_be_visible()
    pasted.locator("#city-web-paste-submit").tap()
    expect(pasted.locator("#city-web-paste-status")).to_contain_text("Сначала вставь")
    pasted.locator("#city-web-paste").fill("https://unrelated.test/city-web#pair="+"x"*43)
    pasted.locator("#city-web-paste-submit").tap()
    expect(pasted.locator("#city-web-paste-status")).to_contain_text("нет кода входа")

    # Simulate the iPhone Telegram webview refusing clipboard writes.
    tg.locator("#city-more-toggle").tap()
    tg.locator("#settings-tab").tap()
    tg.evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});")
    tg.locator("#city-web-pair-request").tap()
    tg.locator("#city-web-pair-copy").tap()
    fallback=tg.locator("#city-web-pair-code")
    expect(fallback).to_be_visible()
    code=fallback.input_value()
    assert re.fullmatch(r"[A-Za-z0-9_-]{43}",code)
    pasted.locator("#city-web-paste").fill(code)
    with pasted.expect_response(lambda r:r.url.endswith("/city-web-exchange") and r.status==200):
        pasted.locator("#city-web-paste-submit").tap()
    expect(pasted.locator("#hero-position")).to_contain_text("Центр города")
    pasted.reload(wait_until="domcontentloaded")
    expect(pasted.locator("#hero-position")).to_contain_text("Центр города")
    assert pasted.url==origin+"/city-web"
    expect(pasted.locator("#city-web-install-guide")).to_be_hidden()
    web.locator("#city-more-toggle").tap()
    web.locator("#settings-tab").tap()
    web.locator("#city-web-logout").tap()
    expect(web.locator("#city-web-gate-status")).to_contain_text("пока нет входа")
    assert wc.request.get(origin+"/city-api").status==401
    assert not errors,errors
    browser.close()
    print(f"{engine}: standalone entry, signed pairing, same city as Telegram, one-time proof and logout passed")


if __name__=="__main__":
    with tempfile.TemporaryDirectory() as temp:
        key=Path(temp)/"loopback.pem"
        cert=Path(temp)/"loopback.crt"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1",
                        "-subj","/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1",
                        "-keyout",str(key),"-out",str(cert)],check=True,capture_output=True)
        fixture_env={**os.environ,"CITY_WEB_FIXTURE":"1","CITY_FIXTURE_KEY":str(key),"CITY_FIXTURE_CERT":str(cert)}
        proc=subprocess.Popen(["node",str(Path(__file__).with_name("fixture.mjs"))],stdout=subprocess.PIPE,text=True,env=fixture_env)
        try:
            fixture=json.loads(proc.stdout.readline())
            with sync_playwright() as driver:
                exercise(driver,sys.argv[1] if len(sys.argv)>1 else "chromium",fixture)
        finally:
            proc.terminate()
            proc.wait(timeout=10)
