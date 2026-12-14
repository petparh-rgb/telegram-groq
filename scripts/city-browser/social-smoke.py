"""Social feed on an iPhone viewport, using a local signed synthetic world."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(p, engine, fixture):
    runner = getattr(p, engine)
    binary = os.getenv("CITY_CHROMIUM_BINARY") if engine == "chromium" else None
    browser = runner.launch(**({"executable_path": binary} if binary else {}))
    page = browser.new_page(**p.devices["iPhone 13"], ignore_https_errors=True)
    page.set_default_timeout(8_000)
    origin = fixture["url"]
    issues = []
    page.on("pageerror", lambda e: issues.append(str(e)))
    telegram = "window.Telegram={WebApp:{initData:"+json.dumps(fixture["signed"])+",ready(){},expand(){}}};"

    def route(req):
        if req.request.url == "https://telegram.org/js/telegram-web-app.js":
            req.fulfill(content_type="text/javascript", body=telegram)
        elif req.request.url.startswith((origin+"/", "blob:", "data:")):
            req.continue_()
        else:
            req.abort()

    page.route("**/*", route)
    page.goto(origin+"/city-app", wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Жилой район")
    expect(page.locator("#screen-title")).to_have_text("Новоленд")
    page.get_by_role("button", name="Соцсеть", exact=True).tap()
    dialog = page.locator("#city-social-dialog")
    expect(dialog.get_by_role("heading", name="Соцсеть Новоленда")).to_be_visible()
    posts = dialog.locator(".city-social-post")
    anna = posts.filter(has_text="Кофе и передышка")
    expect(anna).to_contain_text("Анна")
    expect(posts.filter(has_text="Между страницами")).to_be_visible()
    expect(posts.filter(has_text="Одна нота")).to_have_count(0)
    expect(posts.filter(has_text="18+ · Ночная редакция")).to_have_count(0)
    assert dialog.bounding_box()["width"] <= page.viewport_size["width"] - 16
    anna.get_by_role("button", name="♡ Нравится").tap()
    expect(anna.get_by_role("button", name="♥ Нравится")).to_have_attribute("aria-pressed", "true")
    dialog.get_by_role("button", name="Обновить ленту", exact=True).tap()
    expect(anna.get_by_role("button", name="♥ Нравится")).to_be_visible()
    anna.get_by_role("button", name="Комментарии (1)", exact=True).tap()
    expect(anna.locator(".city-social-comments").get_by_text(re.compile("^София:"))).to_be_visible()
    anna.get_by_role("textbox", name="Комментарий").fill("Анна, отлично!")
    anna.get_by_role("button", name="Отправить комментарий").tap()
    expect(anna.get_by_text("Макс: Анна, отлично!")).to_be_visible()
    expect(dialog.get_by_role("button", name="Новости города", exact=True)).to_have_count(0)
    dialog.get_by_role("button", name="Закрыть ленту").tap()
    page.get_by_role("button", name="Новости", exact=True).tap()
    news_dialog = page.get_by_role("dialog", name="Новости Новоленда")
    news_posts = news_dialog.locator(".city-social-post")
    expect(news_dialog).to_be_visible()
    expect(dialog).to_be_hidden()
    expect(news_dialog.get_by_role("button", name="Посты Софии")).to_have_count(0)
    expect(news_dialog.get_by_label("Издание", exact=True)).to_be_visible()
    expect(anna).to_have_count(0)
    if os.getenv("CITY_HOLIDAY_FIXTURE") == "1":
        party = news_posts.filter(has=page.get_by_role("heading", name="Новогодняя ночь в клубе", exact=True))
        gallery = party.get_by_role("region", name="Фотогалерея: Новогодняя ночь в клубе")
        expect(gallery.locator("figure")).to_have_count(10)
        expect(party.get_by_text("10 кадров · листайте вправо")).to_be_visible()
        assert gallery.bounding_box()["width"] <= page.viewport_size["width"]
        first, last = gallery.locator("img").first, gallery.locator("img").last
        first.scroll_into_view_if_needed()
        expect(first).not_to_have_js_property("naturalWidth", 0)
        last.scroll_into_view_if_needed()
        expect(last).not_to_have_js_property("naturalWidth", 0)
        assert gallery.evaluate("(el) => el.scrollLeft > 0")
        expect(gallery.locator("figcaption").last).to_have_text("Последний кадр ночи")
        news_dialog.get_by_role("button", name="Закрыть новости").tap()
        page.get_by_role("button", name="Соцсеть", exact=True).tap()
        dialog.get_by_role("button", name="Посты Софии", exact=True).tap()
        editorial = posts.filter(has=page.get_by_role("heading", name="Новый год в красном", exact=True))
        expect(editorial.get_by_text("Постановочная съёмка", exact=True)).to_be_visible()
        profile_gallery = editorial.get_by_role("region", name="Фотогалерея: Новый год в красном")
        expect(profile_gallery.locator("img")).to_have_count(6)
        profile_gallery.locator("img").last.scroll_into_view_if_needed()
        expect(profile_gallery.locator("img").last).not_to_have_js_property("naturalWidth", 0)
        editorial.get_by_role("button", name="♡ Нравится").tap()
        dialog.get_by_role("button", name="Обновить ленту", exact=True).tap()
        expect(editorial.get_by_role("button", name="♥ Нравится")).to_be_visible()
        assert not issues, issues
        browser.close()
        print(f"{engine}: ten holiday gallery photos and horizontal scroll passed")
        return
    shore = news_posts.filter(has_text="Набережная")
    shore.get_by_role("button", name="Комментарии (1)", exact=True).tap()
    expect(shore.get_by_text(re.compile("^Анна:.*воде|^Анна:.*воду|^Анна:.*пешеходная"))).to_be_visible()
    news = news_posts.filter(has_text="Мэрия")
    expect(news).to_contain_text("Городской путеводитель")
    news.get_by_role("button", name="♡ Нравится").tap()
    expect(news.get_by_role("button", name="♥ Нравится")).to_have_attribute("aria-pressed", "true")
    news.get_by_role("button", name="Комментировать", exact=True).tap()
    news.get_by_role("textbox", name="Комментарий").fill("Удобная подсказка")
    news.get_by_role("button", name="Отправить комментарий").tap()
    expect(news.get_by_text("Макс: Удобная подсказка")).to_be_visible()
    news_dialog.get_by_role("button", name="Обновить новости", exact=True).tap()
    expect(news.get_by_text("Макс: Удобная подсказка")).to_be_visible()
    news.get_by_role("button", name="♥ Нравится").tap()
    expect(news.get_by_role("button", name="♡ Нравится")).to_have_attribute("aria-pressed", "false")
    news_dialog.get_by_role("button", name="Закрыть новости").tap()
    page.get_by_role("button", name="Соцсеть", exact=True).tap()
    expect(news).to_have_count(0)
    anna.get_by_role("button", name="Комментарии (2)", exact=True).tap()
    expect(anna.get_by_text("Макс: Анна, отлично!")).to_be_visible()
    dialog.get_by_role("button", name="Посты Софии", exact=True).tap()
    expect(anna).to_have_count(0)
    expect(posts.first).to_contain_text("София")
    gym = posts.filter(has_text="Между подходами")
    gym_photo = gym.get_by_alt_text("София в сюжете поста: Между подходами")
    expect(gym_photo).to_be_visible()
    assert gym_photo.evaluate("(img) => img.naturalWidth >= 1000 && img.naturalWidth > img.naturalHeight")
    assert gym_photo.bounding_box()["width"] <= page.viewport_size["width"]
    dialog.get_by_role("button", name="Показать 18+", exact=True).tap()
    expect(posts.first).to_contain_text("18+ · Ночная редакция")
    expect(posts.filter(has_text="Одна нота").get_by_alt_text(re.compile("София в сюжете поста:"))).to_be_visible()
    night_with_comment = posts.filter(has=page.get_by_role("button", name="Комментарии (1)", exact=True))
    expect(night_with_comment).to_have_count(1)
    night_with_comment.get_by_role("button", name="Комментарии (1)", exact=True).tap()
    expect(night_with_comment.get_by_text(re.compile("^Артём:"))).to_be_visible()
    expect(posts.filter(has_text="Между страницами")).to_have_count(0)
    expect(anna).to_have_count(0)
    expect(dialog.get_by_role("button", name="Скрыть 18+", exact=True)).to_be_visible()
    dialog.get_by_role("button", name="Закрыть ленту").tap()
    expect(dialog).to_be_hidden()
    page.get_by_role("button", name="Соцсеть", exact=True).tap()
    expect(anna).to_be_visible()
    expect(posts.filter(has_text="18+ · Ночная редакция")).to_have_count(0)
    dialog.get_by_role("button", name="Закрыть ленту").tap()
    page.locator("#city-more-toggle").tap()
    page.locator("#settings-tab").tap()
    page.locator("#city-web-pair-request").tap()
    pair = page.locator("#city-web-pair-open")
    expect(pair).to_have_attribute("href", re.compile(r"^/city-web#pair="))
    web = browser.new_page(**p.devices["iPhone 13"], ignore_https_errors=True)
    web.on("pageerror", lambda e: issues.append(str(e)))
    web.route("**/*",route)
    web.goto(origin+pair.get_attribute("href"), wait_until="domcontentloaded")
    expect(web.locator("#hero-position")).to_contain_text("Жилой район")
    web.get_by_role("button", name="Новости", exact=True).tap()
    web_dialog = web.get_by_role("dialog", name="Новости Новоленда")
    web_dialog.get_by_label("Издание", exact=True).select_option("Городской путеводитель")
    web_news = web_dialog.locator(".city-social-post").filter(has_text="Мэрия")
    web_news.get_by_role("button", name="Комментарии (1)").tap()
    expect(web_news.get_by_text("Макс: Удобная подсказка")).to_be_visible()
    web_news.get_by_role("textbox", name="Комментарий").fill("Проверено из браузера")
    web_news.get_by_role("button", name="Отправить комментарий").tap()
    expect(web_news.get_by_text("Макс: Проверено из браузера")).to_be_visible()
    assert not issues, issues
    browser.close()
    print(f"{engine}: mobile feeds, persisted reactions/comments, private mature edition and reopen passed")


if __name__ == "__main__":
    path = Path(__file__).with_name("fixture.mjs")
    with tempfile.TemporaryDirectory() as temp:
        key=Path(temp)/"loopback.pem"
        cert=Path(temp)/"loopback.crt"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1",
                        "-subj","/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1",
                        "-keyout",str(key),"-out",str(cert)],check=True,capture_output=True)
        proc = subprocess.Popen(["node", str(path)], stdout=subprocess.PIPE, text=True,
                                env={**os.environ,"CITY_WEB_FIXTURE":"1","CITY_SOCIAL_FIXTURE":"1",
                                     "CITY_FIXTURE_KEY":str(key),"CITY_FIXTURE_CERT":str(cert)})
        try:
            table = json.loads(proc.stdout.readline())
            with sync_playwright() as pw:
                for browser_name in sys.argv[1:] or ["chromium"]:
                    exercise(pw, browser_name, table)
        finally:
            proc.terminate()
            proc.wait(timeout=10)
