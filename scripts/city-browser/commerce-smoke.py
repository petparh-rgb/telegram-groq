"""Verify the signed mobile storefront using a synthetic City, no real spending."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(p, engine, fixture):
    runner = getattr(p, engine)
    binary = os.getenv("CITY_CHROMIUM_BINARY") if engine == "chromium" else None
    browser = runner.launch(**({"executable_path": binary} if binary else {}))
    page = browser.new_page(**p.devices["iPhone 13"])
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
    expect(page.locator("#hero-position")).to_contain_text("Ресторан")
    page.locator("#city-wallet-open").tap()
    expect(page.locator(".commerce-balance")).to_have_text(re.compile(r"5\s?000"))
    page.get_by_role("button", name="Магазины", exact=True).tap()
    expect(page.get_by_role("heading", name="Услуги и меню")).to_be_visible()
    dinner = page.locator(".commerce-row").filter(has_text="Ужин на двоих")
    dinner.get_by_role("button", name="+", exact=True).tap()
    page.get_by_role("button", name="Проверить покупку", exact=True).tap()
    expect(page.locator("#commerce-confirm")).to_contain_text("Оплатить покупку")
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        page.get_by_role("button", name="Подтвердить", exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(page.locator("#commerce-status")).to_contain_text("Операция сохранена")
    page.locator("#commerce-nav").get_by_role("button", name="Банк", exact=True).tap()
    expect(page.locator(".commerce-balance")).to_have_text(re.compile(r"3\s?250"))
    expect(page.locator("#commerce-content")).to_contain_text("Ужин на двоих × 1")
    page.get_by_role("button", name="Вещи", exact=True).tap()
    expect(page.locator("#commerce-content")).not_to_contain_text("Ужин на двоих")
    page.get_by_role("button", name="Магазины", exact=True).tap()
    page.locator("#commerce-content").get_by_label("Магазин", exact=True).select_option("online_market")
    flowers = page.locator(".commerce-row").filter(has_text="Авторский букет")
    thumbnail = flowers.locator('[data-gift-art="flowers_order"]')
    expect(thumbnail).to_be_visible()
    path = thumbnail.evaluate("(el) => getComputedStyle(el).backgroundImage.slice(5,-2)")
    assert "city-gift-art" in path, path
    assert page.request.get(path).ok
    page.locator("#commerce-content").get_by_label("Магазин", exact=True).select_option("online_auto")
    vehicle = page.locator(".commerce-row").filter(has_text="Автомобиль бизнес-класса")
    expect(vehicle.locator('[data-gift-art="car_business"]')).to_be_visible()
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"quick-gift"}).ok
    page.locator("#map-tab").tap()
    page.locator("#phone-tab").tap()
    contact=page.locator("#phone-contacts .phone-row").filter(has_text="София")
    contact.get_by_role("button",name="Подарить подарок",exact=True).tap()
    gift=page.locator("#city-quick-gift")
    expect(gift).to_be_visible()
    expect(gift).to_contain_text("Для: София")
    gift.locator(".commerce-row").filter(has_text="Книга").get_by_role("button",name="Выбрать",exact=True).tap()
    expect(gift).to_contain_text("только после принятия")
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        gift.get_by_role("button",name="Подтвердить подарок",exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(gift).to_contain_text("Подарок предложен")
    gift.get_by_role("button",name="Закрыть",exact=True).tap()
    expect(page.locator("#phone-panel")).to_be_visible()
    expect(page.locator("#commerce-panel")).not_to_be_in_viewport()
    page.locator("#map-tab").tap()
    page.locator("#city-wallet-open").tap()
    page.get_by_role("button", name="Магазины", exact=True).tap()
    page.locator("#commerce-content").get_by_label("Магазин", exact=True).select_option("online_market")
    flowers = page.locator(".commerce-row").filter(has_text="Авторский букет")
    flowers.get_by_role("button", name="+", exact=True).tap()
    page.get_by_role("button", name="Проверить покупку", exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        page.get_by_role("button", name="Подтвердить", exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(page.locator("#commerce-status")).to_contain_text("Операция сохранена")
    page.get_by_role("button", name="Банк", exact=True).tap()
    paid_balance = page.locator(".commerce-balance").inner_text()
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"collect-order"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Ресторан")
    page.locator("#city-wallet-open").tap()
    page.get_by_role("button", name="Вещи", exact=True).tap()
    expect(page.locator("#commerce-block")).to_contain_text("Во время истории")
    ready = page.locator(".commerce-row").filter(has_text="Готов к получению")
    expect(ready).to_contain_text("Авторский букет")
    ready.get_by_role("button", name="Получить", exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        page.get_by_role("button", name="Подтвердить", exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(page.locator("#commerce-status")).to_contain_text("Заказ получен")
    expect(page.get_by_role("button", name="Получить", exact=True)).to_have_count(0)
    page.get_by_role("button", name="Банк", exact=True).tap()
    expect(page.locator(".commerce-balance")).to_have_text(paid_balance)
    page.get_by_role("button", name="Магазины", exact=True).tap()
    expect(page.get_by_role("button", name="Проверить покупку", exact=True)).to_be_disabled()
    page.locator("#stories-tab").tap()
    page.locator("#story-list").get_by_role("button", name="Переписка", exact=True).first.tap()
    expect(page.locator("#story-transcript-title")).to_have_text("Разговор с Софией")
    page.locator("#story-quick-gift").tap()
    expect(gift).to_be_visible()
    gift.locator(".commerce-row").filter(has_text="Авторский букет").get_by_role("button", name="Выбрать").tap()
    expect(gift).to_contain_text("прямо в разговоре")
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        gift.get_by_role("button", name="Подтвердить подарок", exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(gift).to_be_hidden()
    lines = page.locator("#story-transcript-messages")
    expect(lines).to_contain_text(re.compile("Спасибо, Макс|Зай, спасибо"))
    page.locator("#story-transcript-refresh").tap()
    expect(lines).to_contain_text("София")
    expect(lines.locator(".story-message")).to_have_count(1)
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"home-keys"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#stories-tab").tap()
    page.locator("#story-list").get_by_role("button", name="Переписка", exact=True).first.tap()
    expect(page.locator("#story-transcript-title")).to_have_text("Разговор дома — София")
    page.locator("#story-quick-gift").tap()
    gift.locator(".commerce-row").filter(has_text="Премиальный автомобиль").get_by_role("button", name="Выбрать ключи").tap()
    expect(gift).to_contain_text("прямо в разговоре")
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        gift.get_by_role("button", name="Подтвердить подарок", exact=True).tap()
    assert response.value.ok, response.value.text()
    assert response.value.json().get("giftReaction")
    expect(gift).to_be_hidden()
    expect(lines).to_contain_text("София берёт ключи")
    page.locator("#story-transcript-refresh").tap()
    expect(lines).to_contain_text("София берёт ключи")
    expect(lines.locator(".story-message").filter(has_text="София берёт ключи")).to_have_count(1)
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"sponsor"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#city-wallet-open").tap()
    page.get_by_role("button", name="Включить игровой режим «Имба»", exact=True).tap()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        page.get_by_role("button", name="Подтвердить", exact=True).tap()
    assert response.value.ok, response.value.text()
    page.get_by_role("button", name="Проекты", exact=True).tap()
    project=page.locator(".commerce-row").filter(has_text="Освещение аллей городского парка")
    expect(project).to_contain_text("Андрей Ветров")
    expect(project).to_contain_text("Ожидает решения")
    project.get_by_role("button",name="Открыть переписку",exact=True).tap()
    expect(page.locator("#city-text-thread")).to_contain_text("650 000 игровых кредитов")
    page.locator("#city-text-draft").fill("Да")
    with page.expect_response(lambda r:r.url.endswith("/city-text-send") and r.request.method=="POST") as response:
        page.locator("#city-text-send").tap()
    assert response.value.ok,response.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("На проект выделено 650 000")
    expect(page.locator("#city-bank-panel")).to_be_hidden()
    page.locator("#map-tab").tap()
    page.locator("#city-wallet-open").tap()
    page.get_by_role("button", name="Проекты", exact=True).tap()
    expect(project).to_contain_text("Бюджет выделен")
    page.get_by_role("button", name="Банк", exact=True).tap()
    expect(page.locator("#commerce-content")).to_contain_text("Спонсор развития города")
    expect(page.locator("#commerce-content")).to_contain_text("Узнаваемость Макса: 18 / 100")
    expect(page.locator("#commerce-content")).to_contain_text("Поддержка проекта")
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"missed-call"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    alert = page.locator("#city-missed-call")
    expect(alert).to_have_text("Пропущенный звонок · София")
    expect(page.locator("#phone-missed-count")).to_have_text("1")
    expect(page.locator("#phone-panel")).to_be_hidden()
    alert.tap()
    expect(page.locator("#phone-recent")).to_contain_text("Пропущен")
    expect(page.locator("#phone-recent")).to_contain_text("София")
    expect(page.locator("#phone-missed-count")).to_be_hidden()
    with page.expect_response(lambda r:r.url.endswith("/city-phone") and r.ok):
        page.reload(wait_until="domcontentloaded")
    expect(page.locator("#city-missed-call")).to_be_hidden()
    expect(page.locator("#phone-missed-count")).to_be_hidden()
    page.locator("#phone-tab").tap()
    row = page.locator("#phone-recent .phone-row").filter(has_text="София")
    expect(page.locator("#phone-recent .phone-row").filter(has_text="Анна").get_by_role("button", name="Перезвонить")).to_have_count(0)
    with page.expect_response(lambda r:r.url.endswith("/city-phone-action") and r.request.method=="POST") as response:
        row.get_by_role("button",name="Перезвонить",exact=True).tap()
    assert response.value.ok, response.value.text()
    expect(page.locator("#dialogue-messages")).to_contain_text("поблагодарить за букет")
    assert page.request.post(origin+"/fixture-state",headers={"X-Fixture-Token":fixture["token"],"X-Fixture-Phase":"city-text"}).ok
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#phone-tab").tap()
    expect(page.locator("#phone-calls-pane")).to_be_visible()
    expect(page.locator("#city-text-inbox")).to_be_hidden()
    expect(page.locator("#city-simulation-status")).to_be_hidden()
    page.locator("#city-text-toggle").tap()
    expect(page.locator("#phone-calls-pane")).to_be_hidden()
    expect(page.locator("#city-bank-panel")).to_be_hidden()
    peer=page.locator("#city-text-peer")
    expect(peer.locator("option").filter(has_text="София")).to_have_count(1)
    peer.select_option(label="София")
    expect(page.locator("#city-text-thread")).not_to_contain_text("Только личное")
    page.locator("#city-text-draft").fill("Привет")
    with page.expect_response(lambda r:r.url.endswith("/city-text-send") and r.request.method=="POST") as response:
        page.locator("#city-text-send").tap()
    assert response.value.ok,response.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("Как ты?")
    expect(page.locator("#city-text-thread .city-text-note")).to_have_count(2)
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#hero-position")).to_contain_text("Прихожая")
    page.locator("#phone-tab").tap()
    page.locator("#city-text-toggle").tap()
    expect(page.locator("#city-text-thread")).to_contain_text("Как ты?")
    expect(page.locator("#city-favors-panel")).to_have_count(0)
    page.locator("#city-text-new").tap()
    peer.select_option(label="Анна")
    expect(page.locator("#city-text-header")).to_contain_text("Анна")
    expect(page.locator("#city-text-avatar .mini-portrait")).to_be_visible()
    page.locator("#city-text-draft").fill("Пригласи Софию на свидание в кафе после тренировки")
    with page.expect_response(lambda r:r.url.endswith("/city-text-send") and r.request.method=="POST") as response:
        page.locator("#city-text-send").tap()
    assert response.value.ok,response.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("Вижу просьбу")
    peer.select_option(label="София")
    expect(page.locator("#phone-bank-open")).to_be_visible()
    page.locator("#phone-shop-open").tap()
    form=page.locator("#city-chat-money-form")
    form.get_by_label("Подарок в магазине").select_option("flowers_order")
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        form.get_by_role("button",name=re.compile("Купить и подарить")).tap()
    assert response.value.ok,response.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("Подарок: Авторский букет")
    expect(page.locator("#city-text-thread")).to_contain_text(re.compile("Спасибо",re.I))
    expect(page.locator("#city-bank-panel")).to_be_hidden()
    page.locator("#city-text-draft").fill("Тебе нужны деньги?")
    with page.expect_response(lambda r:r.url.endswith("/city-text-send") and r.request.method=="POST") as response:
        page.locator("#city-text-send").tap()
    assert response.value.ok,response.value.text()
    with page.expect_response(lambda r:r.url.endswith("/city-commerce-action") and r.request.method=="POST") as response:
        page.locator("#city-chat-money-requests").get_by_role("button",name=re.compile("Перевести")).tap()
    assert response.value.ok,response.value.text()
    expect(page.locator("#city-text-thread")).to_contain_text("Зачислено.")
    expect(page.locator("#city-text-thread")).to_contain_text("Подарок: Авторский букет")
    expect(page.locator("#city-chat-money-requests button")).to_have_count(0)
    page.locator("#phone-bank-open").tap()
    expect(page.locator("#commerce-content")).to_contain_text("Перевод · София")
    page.locator("#city-bank-back").tap()
    expect(page.locator("#city-text-thread")).to_contain_text("Зачислено.")
    assert not issues, issues
    browser.close()
    print(f"{engine}: mobile catalogue, confirmation, debit, receipt and empty inventory passed")


if __name__ == "__main__":
    path = Path(__file__).with_name("fixture.mjs")
    proc = subprocess.Popen(["node", str(path)], stdout=subprocess.PIPE, text=True,
                            env={**os.environ,"CITY_COMMERCE_FIXTURE":"1"})
    try:
        table = json.loads(proc.stdout.readline())
        with sync_playwright() as pw:
            for browser_name in sys.argv[1:] or ["chromium"]:
                exercise(pw, browser_name, table)
    finally:
        proc.terminate()
        proc.wait(timeout=10)
