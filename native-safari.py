"""Exercise the actual Settings shortcut in native Safari on the isolated runner."""
import base64
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path("safari-evidence")
OUT.mkdir(exist_ok=True)
WEB = "http://127.0.0.1:4173"
CORE = "http://127.0.0.1:50080"
TOKEN = "two-modes-browse-e2e-token"


def driver(method, path, data=None):
    request = urllib.request.Request(
        "http://127.0.0.1:4444" + path, method=method,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=40) as response:
        return json.load(response)["value"]


def wait(script, message):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if js(script):
            return
        time.sleep(0.2)
    raise AssertionError(message)


def js(script):
    return driver("POST", session + "/execute/sync", {"script": script, "args": []})


def screenshot(name):
    png = base64.b64decode(driver("GET", session + "/screenshot"))
    (OUT / (name + ".png")).write_bytes(png)


def element(css):
    result = driver("POST", session + "/element", {"using": "css selector", "value": css})
    return session + "/element/" + result["element-6066-11e4-a52e-4f735466cecf"]


def record(name, data):
    (OUT / (name + ".json")).write_text(json.dumps(data, ensure_ascii=False, indent=2))


def state():
    return js("""return {
        path: location.pathname, queryKeys: [...new URLSearchParams(location.search).keys()],
        endpoint: document.querySelector('#connection-origin')?.value,
        headings: [...document.querySelectorAll('h1,h2,h3')].map(h => h.textContent.trim()).slice(0,15),
        alerts: [...document.querySelectorAll('[role=alert]')].map(e=>e.innerText),
        dialogs: [...document.querySelectorAll('[role=dialog]')].map(d=>d.getAttribute('aria-label')
          || document.getElementById(d.getAttribute('aria-labelledby'))?.textContent)
    }""")


opened = driver("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})
session = "/session/" + opened["sessionId"]
try:
    with urllib.request.urlopen(WEB + "/site.webmanifest", timeout=10) as response:
        shortcuts = json.load(response)["shortcuts"]
    path = next(item["url"] for item in shortcuts if item["short_name"] == "Settings")
    driver("POST", session + "/url", {"url": urllib.parse.urljoin(WEB, path)})
    wait("return !!document.querySelector('#connection-token')", "Connection form missing")
    support = js("""return {ua:navigator.userAgent, launchQueue:'launchQueue' in window,
        beforeInstallPrompt:'onbeforeinstallprompt' in window, overlay:'windowControlsOverlay' in navigator,
        badge:typeof navigator.setAppBadge, installVisible:[...document.querySelectorAll('button')]
          .some(b=>b.offsetWidth && b.textContent.trim()==='Install app')}""")
    record("platform", {"capabilities": opened["capabilities"], "features": support})
    assert opened["capabilities"]["browserName"].lower() == "safari" and not support["installVisible"]
    screenshot("safari-browser")
    assert state()["endpoint"] == CORE, "Fixture origin does not match the displayed server"
    driver("POST", element("#connection-token") + "/value", {"text": TOKEN})
    assert js("return document.querySelector('#connection-token').value.length") == len(TOKEN)
    driver("POST", element("button[type=submit]") + "/click", {})
    wait("return !!document.querySelector('[role=dialog] input[aria-label=\"Search settings\"]')", "Settings search missing after Connect")
    assert "desktop" not in state()["queryKeys"]
    screenshot("safari-settings")
    record("results", {"shortcut": path, "settings": state(), "launcherSettings": True})
except Exception:
    record("failure-state", state())
    screenshot("safari-failure")
    raise
finally:
    driver("DELETE", session)
