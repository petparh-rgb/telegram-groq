"""Verify the story phone without touching the live City or a real wallet."""
import json
import os
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(driver, fixture):
    origin = fixture["url"]
    browser = getattr(driver, sys.argv[1]).launch()
    ctx = browser.new_context(**driver.devices["iPhone 13"])
    page = ctx.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    telegram = "window.Telegram={WebApp:{initData:"+json.dumps(fixture["signed"])+",ready(){},expand(){}}};"

    def route(r):
        if r.request.url == "https://telegram.org/js/telegram-web-app.js":
            r.fulfill(content_type="text/javascript", body=telegram)
        elif r.request.url.startswith((origin+"/", "blob:", "data:")):
            r.continue_()
        else:
            r.abort()

    page.route("**/*",route)
    headers={"X-Fixture-Token":fixture["token"]}
    state=lambda:ctx.request.get(origin+"/fixture-state",headers=headers).json()
    page.goto(origin+"/city-app",wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Жилой район")

    expect(page.locator("#city-background-title")).to_contain_text("Фоновое население")
    page.locator("#city-background-title").tap()
    expect(page.locator("#city-background-counts")).to_contain_text("На работе")
    page.locator("#city-business-open").tap()
    expect(page.locator("#commerce-content")).to_contain_text("кадровые решения доступны только дома")
    expect(page.locator(".commerce-row").filter(has_text="Цветочный бизнес").get_by_role("button",name="Купить",exact=True)).to_be_disabled()
    expect(page.locator(".commerce-row").filter(has_text="Бизнес-центр")).to_contain_text("В собственности Макса")
    page.locator("#city-bank-back").tap()

    def talk(question, goal, proposal=None):
        page.locator("#stories-tab").tap()
        page.locator("#story-list").get_by_role("button",name="Переписка",exact=True).first.tap()
        expect(page.locator("#story-career-phone")).to_be_hidden()
        page.locator("#story-draft").fill(question)
        page.locator("#story-send").tap()
        expect(page.locator("#story-transcript-messages")).to_contain_text(goal)
        if proposal:
            expect(page.locator("#story-career-phone")).to_be_hidden()
            page.locator("#story-draft").fill(proposal)
            page.locator("#story-send").tap()
            expect(page.locator("#story-transcript-messages")).to_contain_text("Мне очень приятно")
        page.locator("#story-career-phone").tap()
        expect(page.locator("#story-career-store")).to_be_visible()

    def buy():
        with page.expect_response(lambda r:r.url.endswith("/city-story-action") and r.request.post_data_json["action"]=="purchase_career") as result:
            page.locator("#story-career-buy").tap()
        assert result.value.ok, result.value.text()
        expect(page.locator("#story-career-store")).to_contain_text("Оплачено")
        expect(page.locator("#story-transcript")).to_be_visible()
        expect(page.locator("#story-transcript-finish")).to_be_visible()

    def close():
        with page.expect_response(lambda r:r.url.endswith("/city-story-action") and r.request.post_data_json["action"]=="finish") as result:
            page.locator("#story-transcript-finish").tap()
        assert result.value.ok, result.value.text()
        expect(page.locator("#hero-position")).to_be_visible()

    talk("София, о чём ты мечтаешь?", "мечтаю о своём модельном агентстве", "Хочешь, я куплю тебе это агентство?")
    expect(page.locator("#story-career-buy")).to_have_text("Купить и подарить Софии")
    assert state()["expenses"]==0
    buy()
    after_payment=state()
    assert after_payment["expenses"]==18_000_000 and "agency" not in after_payment["career"]
    close()
    assert "agency" in state()["career"] and "foundation" not in state()["career"]

    assert ctx.request.post(origin+"/fixture-state",headers={**headers,"X-Fixture-Phase":"career-second"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    talk("Что насчёт фонда?", "Открытые двери")
    expect(page.locator("#story-career-buy")).to_have_text("Открыть фонд для Софии")
    buy()
    assert state()["expenses"]==23_000_000 and "foundation" not in state()["career"]
    close()
    assert state()["career"]["foundation"]["budget"]==5_000_000
    assert ctx.request.post(origin+"/fixture-state",headers={**headers,"X-Fixture-Phase":"career-business"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#stories-tab").tap()
    page.locator("#story-list").get_by_role("button",name="Переписка",exact=True).first.tap()
    page.locator("#story-business-phone").tap()
    shop=page.locator(".commerce-row").filter(has=page.get_by_text("Цветочный бизнес · флористика",exact=True))
    shop.get_by_role("button",name="Купить",exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.post_data_json["action"]=="buy_business") as bought:
        page.get_by_role("button",name="Подтвердить",exact=True).tap()
    assert bought.value.ok,bought.value.text()
    assert bought.value.request.post_data_json["storyId"]
    expect(shop).to_contain_text("В собственности Макса")
    shop.get_by_label("Житель для Цветочный бизнес · флористика").select_option(label="София")
    shop.get_by_role("button",name="Нанять",exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.post_data_json["action"]=="business_staff") as hired:
        page.get_by_role("button",name="Подтвердить",exact=True).tap()
    assert hired.value.ok,hired.value.text()
    shop.get_by_role("button",name="Уволить",exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.post_data_json["action"]=="business_staff") as fired:
        page.get_by_role("button",name="Подтвердить",exact=True).tap()
    assert fired.value.ok,fired.value.text()
    expect(shop.get_by_role("button",name="Уволить",exact=True)).to_have_count(0)
    page.locator("#city-bank-back").tap()
    expect(page.locator("#story-transcript")).to_be_visible()
    assert ctx.request.post(origin+"/fixture-state",headers={**headers,"X-Fixture-Phase":"career-memory"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#sofia-city-reputation")).to_contain_text("известность 3 / 100")
    expect(page.locator("#sofia-city-reputation")).to_contain_text("уважение 6 / 100")
    page.locator("#phone-tab").tap()
    page.locator("#city-text-toggle").tap()
    page.locator("#city-text-peer").select_option(label="София")
    expect(page.locator("#city-text-thread")).to_contain_text("выделили средства на проект «Кружки после школы»")
    page.locator("#city-text-draft").fill("Кто тебе подарил агентство?")
    with page.expect_response(lambda r:r.url.endswith("/city-text-send") and r.request.method=="POST") as result:
        page.locator("#city-text-send").tap()
    assert result.value.ok, result.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("«Линия» теперь моя")
    assert not errors,errors
    browser.close()


if __name__=="__main__":
    script=Path(__file__).with_name("fixture.mjs")
    process=subprocess.Popen(["node",str(script)],stdout=subprocess.PIPE,text=True,env={**os.environ,"CITY_CAREER_FIXTURE":"1"})
    try:
        fixture=json.loads(process.stdout.readline())
        with sync_playwright() as driver:
            exercise(driver,fixture)
    finally:
        process.terminate()
        process.wait(timeout=10)
