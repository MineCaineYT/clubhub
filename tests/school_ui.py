"""Browser regression check. Run from the repository root with Chromium, Playwright and openpyxl."""

import http.server, threading, json, shutil, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from openpyxl import load_workbook

srv = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), http.server.SimpleHTTPRequestHandler
)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/" % srv.server_port
entries = json.loads(open("supabase/school-catalog.sql").read().split("$items$")[1])
courses = [
    dict(id=e["id"], grades=[7] if i == 0 else [8, 9], **e["info"])
    for i, e in enumerate(entries)
]
schedule = {e["id"]: e["slot"] for e in entries}
courses[0]["teacher"] = courses[1]["teacher"] = "Тест Первый"
schedule[courses[1]["id"]]["days"] = 2
courses[0]["room"] = dict(ru="Кабинет 204",ky="204-кабинет")
courses[1]["room"] = dict(ru="204",ky="204")
data = dict(
    courses=courses,
    schedule=schedule,
    contacts=[],
    accounts=[],
    queue=[],
    students=[
        dict(
            id="test",
            surname="=1+1",
            name="Тест",
            grade="7А",
            clubs=[c["id"] for c in courses[:2]],
        )
    ],
)
rows = [
    dict(
        club=courses[0]["id"],
        receipt="ticket",
        status="pending",
        submitted="2026-01-01T10:01:10Z",
    )
]
calls = []
errors = []


def rpc(r):
    name = r.request.url.split("clubhub_")[-1]
    params = r.request.post_data_json
    result = {}
    calls.append(name)
    if name == "catalog":
        result = {
            "data": {
                "counts": {},
                "courses": courses,
                "schedule": schedule,
                "categories": [],
            }
        }
    if name == "admin":
        result = {"data": data, "revision": 1}
    if name == "roster":
        result = ([dict(name="Тест", surname="Тестов", grade="7A")]
                  if params["target"] == courses[0]["id"] else [])
    if name == "submit":
        result = {"error": "duplicate"}
    if name == "recent_applications":
        result = [
            dict(name="Тест", surname="Тестов", club=x["club"], status=x["status"])
            for x in rows
        ]
    if name == "delete_subject":
        result = {"error": "linked"}
    if name == "telegram_available":
        result = True
    if name == "telegram_link":
        result = {"bot":"club_test_bot","code":"a"*32}
    if name == "status":
        result = rows
    if name == "withdraw":
        assert params["ticket"] == "ticket"
        rows[0]["status"] = "removed"
        result = {"ok": True}
    if name == "archive_subject":
        assert params["access_key"] == "stub"
        for c in courses:
            if c["id"].startswith("school-english"):
                c["archived"] = True
        result = dict(
            courses=courses, schedule=schedule, revision=2, id=params["course_id"]
        )
    r.fulfill(json=result, headers={"Access-Control-Allow-Origin": "*"})


with sync_playwright() as w, tempfile.TemporaryDirectory() as temp:
    b = w.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page(viewport={"width": 1440, "height": 940}, color_scheme="dark")
    p.set_default_timeout(6000)
    p.on("pageerror", lambda e: (print("error", e, e.stack[:380]), errors.append(e)))
    p.route("**/rest/v1/**", rpc)
    p.add_init_script(
        "sessionStorage.setItem('clubhub-demo.session.v1','stub');localStorage.setItem('clubhub.myApplications','[\"ticket\"]')"
    )
    loc = p.locator

    def check_layout(label):
        for width in (1440, 320, 390, 850):
            p.set_viewport_size(dict(width=width, height=940))
            p.wait_for_timeout(120)
            diff = p.evaluate("document.documentElement.scrollWidth-innerWidth")
            assert diff == 0, (label, width, diff)
            if label in ("timetable", "ky-six-days"):
                table = loc(".week-table")
                assert table.evaluate("el => el.scrollHeight === el.clientHeight"), (label, width)
                if width < 400:
                    assert table.evaluate("el => el.scrollWidth > el.clientWidth")

        p.set_viewport_size(dict(width=1440, height=940))

    p.add_init_script("""
      window.notifications = [];
      Object.defineProperty(window,'Notification',{value:class {
       static permission='granted';
       static async requestPermission(){return 'granted'}
       constructor(title,options){window.notifications.push(options.body)}
      }})
      Object.defineProperty(navigator,'serviceWorker',{value:{
        register:async()=>({active:true,showNotification:async(_,opts)=>window.notifications.push(opts.body)})
      }})
    """)
    p.goto(url)
    assert loc(".poster.back img").get_attribute("loading")=="eager"
    assert loc('.course-button img[src*="/tog.webp"]').first.get_attribute("loading")=="eager"
    loc(".level-select").wait_for()
    for language, enrolled, duplicate in [
        ("ru", "Ты уже записан в этот кружок.", "Заявка уже подана."),
        ("ky", "Сен бул ийримге мурун эле катталгансың.", "Өтүнмө берилген."),
    ]:
        loc(".language button").nth(int(language == "ky")).click()
        loc(".course-button").first.click()
        loc(".modal button.primary").first.click()
        form = loc(".school-apply")
        form.locator("[name=given_name]").fill("тЕСТов")
        form.locator("[name=family_name]").fill("Тест")
        form.locator("[name=school_class]").fill("7A")
        submitted = calls.count("submit")
        form.locator("button.primary").click()
        form.get_by_text(enrolled, exact=True).wait_for()
        assert calls.count("submit") == submitted
        form.locator("[name=given_name]").fill("Другой")
        form.locator("button.primary").click()
        form.get_by_text(duplicate).wait_for()
        assert calls.count("submit") == submitted + 1
        p.keyboard.press("Escape")
    loc(".language button").first.click()
    check_layout("catalog")
    loc(".level-select").select_option("7")
    assert loc(".course-button").count() == 1
    loc("nav").get_by_text("Расписание").click()
    loc(".lesson").first.wait_for()
    picker = loc(".week-picker button")
    for i in range(4):
        picker.nth(i).click()
        assert picker.nth(i).get_attribute("aria-pressed") == "true"
        expected = [
            c for c in courses if schedule[c["id"]]["days"] & (1 << i)
        ]
        expected.sort(key=lambda c: (schedule[c["id"]]["start"], schedule[c["id"]]["end"]))
        assert loc(".week-day").count() == 1
        assert loc(".lesson h3").all_inner_texts() == [c["title"]["ru"] for c in expected]
        assert int(picker.nth(i).locator("small").inner_text()) == len(expected)
    check_layout("week")
    loc(".week-filters select").select_option("7")
    assert loc(".lesson").count() == 1
    picker.first.click()
    assert loc(".lesson").count() == 0
    loc(".day-empty button").click()
    assert loc(".lesson").count() == 2
    loc(".week-filters select").select_option("")
    assert loc(".week-table thead button").count() == 4
    check_layout("timetable")
    assert loc(".lesson .warning").filter(has_text="Пересечение").count()
    loc(".week-filters input").check()
    assert not loc(".lesson .warning").filter(has_text="Пересечение").count()
    assert loc(".lesson .warning").filter(has_text="Занят преподаватель").count()
    loc(".week-filters input").uncheck()
    loc(".lesson button").first.click()
    loc(".week-tools button").nth(1).click()
    assert loc(".lesson").count() >= 2
    p.reload()
    loc(".week-tools button").nth(1).click()
    assert loc(".lesson").count() >= 2
    loc("nav").get_by_text("Заявки").click()
    loc(".alert-settings button").click()
    loc(".device-requests summary").click()
    loc(".device-row").get_by_text("Решение в Telegram").click()
    loc(".device-row a").wait_for()
    assert loc(".device-row a").get_attribute("href")=="https://t.me/club_test_bot?start="+"a"*32
    loc(".device-row").get_by_text("Отозвать").click()
    loc("dialog .secondary").click()
    assert "withdraw" not in calls
    loc(".device-row").get_by_text("Отозвать").click()
    loc("dialog .primary").click()
    loc(".ch-removed").wait_for()
    loc(".status-update").wait_for()
    loc(".status-update button").last.click()
    rows[0]["status"]="approved"
    p.evaluate('window.dispatchEvent(new Event("clubhub:submitted"))')
    p.wait_for_function('window.notifications.length>0')
    assert p.evaluate('window.notifications[0]')=="Заявка · Одобрено"
    print("public OK")
    p.route("**/report.js*", lambda route: route.abort())
    p.goto(url + "?panel=admin")
    loc(".admin-tabs").get_by_text("Статистика").click()
    assert loc(".metrics strong").first.inner_text() == "1"
    check_layout("stats")

    def export(name):
        with p.expect_download() as event:
            loc(".download-row button").first.click()
        path = Path(temp) / (name + ".xlsx")
        event.value.save_as(path)
        sheet = load_workbook(path).active
        print(name, sheet.max_row, list(sheet.values)[1])
        if name == "roster":
            assert sheet.max_row == 3 and sheet["C2"].data_type == "s"

    export("report")
    loc(".admin-tabs").get_by_text("Ученики").click()
    export("roster")
    with p.expect_download() as event:
        loc(".download-row button").last.click()
    csv = event.value.path().read_text(encoding="utf-8-sig")
    assert "'=1+1" in csv and len(csv.splitlines()) == 3
    loc(".group-rolls select").first.select_option(index=1)
    with p.expect_download() as event:
        loc(".download-row button").last.click()
    assert len(event.value.path().read_text(encoding="utf-8-sig").splitlines()) == 2
    # Empty groups still provide a printable template without leaking other groups.
    loc(".group-rolls select").first.select_option(index=3)
    for button in loc(".download-row button").all():
        with p.expect_download() as event:
            button.click()
        result = event.value
        path = Path(temp) / result.suggested_filename
        result.save_as(path)
        if path.suffix == ".xlsx":
            assert load_workbook(path).active.max_row == 1
        else:
            assert len(path.read_text(encoding="utf-8-sig").splitlines()) == 1
    loc(".group-rolls select").first.select_option(index=1)
    loc(".group-rolls li button").first.click()
    p.keyboard.press("Escape")
    assert "remove_student" not in calls
    loc(".admin-tabs").get_by_text("Кружки").click()
    loc(".cm-family-head").first.click()

    loc(".cm-group-body").get_by_text("Удалить весь кружок").click()
    loc("dialog .secondary").click()
    assert "delete_subject" not in calls
    loc(".cm-group-body").get_by_text("Удалить весь кружок").click()
    loc("dialog .primary").click()
    loc(".cm [role=alert]").wait_for()
    assert "delete_subject" in calls
    loc(".cm-group button").first.click()
    weekdays = loc(".cm-weekdays button")
    assert weekdays.all_text_contents() == ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]
    check_layout("weekdays")
    for button in weekdays.all()[4:]:
        assert button.get_attribute("aria-pressed") == "false"
        button.click()
        assert button.get_attribute("aria-pressed") == "true"
    loc("[name=start]").fill("1659")
    assert loc("[name=start]").input_value() == "16:59"
    loc(".cm-head button").click()
    loc(".cm-family-head").nth(2).click()
    loc(".cm-group-body").get_by_text("В архив весь кружок").click()
    loc("dialog .primary").click()
    loc(".cm .info").wait_for()
    assert "archive_subject" in calls
    p.evaluate(
        "window.logins=[]; new MutationObserver(()=>{if(document.querySelector('.credential-panel'))window.logins.push(1)}).observe(document.body,{childList:true,subtree:true})"
    )
    loc(".cm .link-button").first.click()
    loc(".group-rolls .chips button").last.click()
    assert loc(".group-rolls").get_by_text("Конфликт преподавателя",exact=False).count()>0
    assert loc(".group-rolls").get_by_text("Конфликт кабинетов",exact=False).count()>0
    loc(".back-courses").click()
    loc(".cm-family-head").first.wait_for()
    assert not p.evaluate("window.logins.length")
    loc(".language button").last.click()
    check_layout("ky-admin")
    loc("nav button").nth(2).click()
    loc(".week-grid").wait_for()
    picker.nth(3).click()
    assert loc(".week-day").get_attribute("aria-label") == "Бейшемби"
    check_layout("ky-week")
    schedule[courses[0]["id"]]["days"] |= 48
    p.reload()
    picker.nth(5).wait_for()
    assert picker.count()==7
    picker.last.click()
    assert loc(".week-table thead button").count()==6
    check_layout("ky-six-days")
    assert not errors
    print("PASS")
