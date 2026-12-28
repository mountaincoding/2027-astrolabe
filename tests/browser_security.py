"""Opt-in browser integration checks; no external requests or runtime dependencies.

Install Playwright in a development virtualenv and install Chromium, then run
python tests/browser_security.py. CHROMIUM_EXECUTABLE can select a local browser.
"""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
KEY = "astrolabe:roadmap:v1"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def run(browser, origin):
    context = browser.new_context(viewport={"width": 1440, "height": 1050},
                                  reduced_motion="reduce", accept_downloads=True)
    unexpected_requests = []
    errors = []

    def route_request(route):
        url = urlsplit(route.request.url)
        if f"{url.scheme}://{url.netloc}" != origin:
            unexpected_requests.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    context.route("**/*", route_request)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(origin)
    expect(page.locator("#stops .dial")).to_have_count(4)
    expect(page.locator("#stops .headline").first).to_have_text("maternity leave")
    # Inspect precisely authored text and verify the dialog remains reversible.
    page.locator("#stops .dial").first.click()
    expect(page.locator("#notes-dialog.inspect-ready")).to_be_visible()
    for line in ["first priority of 2027", "spending maternity leave",
                 "creating memories with my son"]:
        expect(page.locator("#notes-dialog").get_by_text(line, exact=True)).to_be_visible()
    page.locator("#notes-close").click()
    expect(page.locator("#notes-dialog")).not_to_be_visible()
    page.locator("#customize").click()
    field = page.locator("#edit-kairos-headline")
    value = "İ" * 15 + "a😀"
    field.fill(value)
    expect(page.locator("#stops .headline").first).to_have_text(value)
    page.wait_for_function("([key,value]) => JSON.parse(localStorage.getItem(key))?.stops[0].headline === value", arg=[KEY,value])
    for rejected in ["<img src=x onerror=alert(1)>", "javascript:alert(1)",
                     "＜script＞", "a\u202eb", "a\u200bb", "SH1T",
                     "😀" * 33, "a" * 2049]:
        field.fill(rejected)
        expect(field).to_have_value(value)
        expect(page.locator("#edit-kairos-headline-error")).not_to_be_empty()
        expect(page.locator("#stops .headline").first).to_have_text(value)
    expect(page.locator("#editor script, #editor img, #editor iframe")).to_have_count(0)
    # Line separators are normalized, and five notes cannot bypass the shared limit.
    note = page.locator("#edit-kairos-notes")
    note.fill("one\u2028two\u2029three\u0085four")
    page.wait_for_function("(key) => JSON.parse(localStorage.getItem(key)).stops[0].notes.length === 4", arg=KEY)
    note.fill("a\u2028b\u2029c\u0085d\ne")
    expect(note).to_have_value("one\ntwo\nthree\nfour")

    note.evaluate("""(element, value) => {
        element.value = value;
        element.dispatchEvent(
            new Event("input", {bubbles: true})
        );
    }""", arg="a\u2028b\u2029c\u0085d\ne")

    expect(note).to_have_value("one\ntwo\nthree\nfour")
    expect(page.locator("#edit-kairos-notes-error")).to_have_text(
        "use up to four lines of 80 characters each"
    )
    expect(note).to_have_attribute("aria-invalid", "true")
    page.get_by_role("button", name="done").click()
    page.reload()
    expect(page.locator("#stops .headline").first).to_have_text(value)

    # Start a real drag, trigger pagehide, and ensure storage was not mutated.
    baseline = page.evaluate("(key) => localStorage.getItem(key)", KEY)
    dial = page.locator("#stops .dial").first
    dial.scroll_into_view_if_needed()
    box = dial.bounding_box()
    x, y = box["x"] + box["width"]/2, box["y"] + box["height"]/2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x+45, y-30, steps=5)
    expect(page.locator("#stops .stop.dragging")).to_have_count(1)
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    page.mouse.up()
    assert page.evaluate("(key) => localStorage.getItem(key)", KEY) == baseline

    # Actual cross-tab event: this tab must not overwrite another tab's edits.
    other = context.new_page()
    other.goto(origin)
    other.locator("#theme").click()
    expect(page.locator("#storage-status")).to_contain_text("another tab changed")
    external = other.evaluate("(key) => localStorage.getItem(key)", KEY)
    page.locator("#theme").click()
    assert page.evaluate("(key) => localStorage.getItem(key)", KEY) == external
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "parchment")
    # Download preview still renders and exports both ratios.
    page.locator("#export").click()
    for ratio in ["9:16", "4:5"]:
        page.locator(f'button[data-ratio="{ratio}"]').click()
        expect(page.locator("#export-status")).to_contain_text(ratio)
        assert page.locator("#wallpaper-preview").evaluate("(c) => c.width > 0 && c.height > 0")
    with page.expect_download() as download:
        page.locator("#download-wallpaper").click()
    assert download.value.suggested_filename.endswith(".png")
    page.locator("#export-dialog button[data-close]").click()

    # Recovery protects future-version and corrupt storage until explicit reset.
    for payload, message in [(json.dumps({"version": 999}), "different version"),
                             ("{malformed", "unreadable")]:
        page.evaluate("([key, payload]) => localStorage.setItem(key,payload)", [KEY, payload])
        page.reload()
        expect(page.locator("#storage-status")).to_contain_text(message)
        page.locator("#theme").click()
        assert page.evaluate("(key) => localStorage.getItem(key)", KEY) == payload
        page.once("dialog", lambda dialog: dialog.dismiss())
        page.locator("#restore").click()
        assert page.evaluate("(key) => localStorage.getItem(key)", KEY) == payload
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#restore").click()
        assert page.evaluate("(key) => localStorage.getItem(key)", KEY) is None
        expect(page.locator("#stops .headline").first).to_have_text("maternity leave")
    assert not errors, errors
    assert not unexpected_requests, unexpected_requests

    # An intentionally attempted network connection is blocked by the actual CSP.
    # Use the reserved .invalid domain, and the route guard above as a second layer.
    result = page.evaluate("""async () => {
      const violation = new Promise(resolve => document.addEventListener(
        'securitypolicyviolation', event => resolve(event.effectiveDirective), {once:true}));
      const rejected = await fetch('https://example.invalid/').then(() => false, () => true);
      return {rejected, directive: await Promise.race([violation,
        new Promise(resolve => setTimeout(() => resolve('none'), 2000))])};
    }""")
    assert result == {"rejected": True, "directive": "connect-src"}, result
    other.close()
    context.close()
    print("Browser checks passed: Unicode, injection rejection, cancelled drag, storage conflict/recovery, export and CSP.")


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        with sync_playwright() as playwright:
            executable = os.environ.get("CHROMIUM_EXECUTABLE")
            options = {"executable_path": executable} if executable else {}
            browser = playwright.chromium.launch(**options)
            try:
                run(browser, f"http://127.0.0.1:{server.server_port}")
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
