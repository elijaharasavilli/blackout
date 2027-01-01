"""A visitor in a real browser, on a laptop and on a phone.

Needs `pip install playwright` and `playwright install chromium`. Without them these tests are skipped.
The city is drawn without a graphics card here, so the tests move the clock by hand.
"""

import functools
import http.server
import json
import os
import threading
from pathlib import Path

import pytest

playwright = pytest.importorskip("playwright.sync_api")
DOCS = Path(__file__).parent.parent / "docs"
SCREENS = {"laptop": (1366, 768), "phone": (390, 844)}
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@pytest.fixture(scope="module")
def site():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=DOCS))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


@pytest.fixture(scope="module")
def browser():
    with playwright.sync_playwright() as p:
        try:
            b = p.chromium.launch(executable_path=os.environ.get("BLACKOUT_CHROME") or None, args=ARGS)
        except playwright.Error as e:
            pytest.skip(f"no browser: {str(e)[:80]}")
        yield b
        b.close()


class Visitor:
    def __init__(self, browser, site, screen, **how):
        w, h = SCREENS[screen]
        self.context = browser.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, **how)
        self.page, self.site, self.errors, self.asked = self.context.new_page(), site, [], []
        self.page.set_default_timeout(90_000)
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        self.page.on("request", lambda r: self.asked.append(r.url))

    def open(self, path="/index.html?film"):
        self.page.goto(self.site + path)
        if "how" not in path:
            self.page.wait_for_function("!!window.blackout")
            self.page.add_style_tag(content="*{transition:none!important}#veil{display:none}")
            self.wait(1)
        return self

    def wait(self, seconds):
        self.page.evaluate("s=>{for(let i=0;i<s*30;i++)blackout.tick(1/30);blackout.render(0)}", seconds)

    def see(self, js):
        return self.page.evaluate(js)

    def press(self, name):
        self.page.get_by_role("button", name=name, exact=True).locator("visible=true").first.click()

    def outside(self):
        """Every button and text that is not completely on the screen, or is too small for a finger."""
        return self.see("""() => [...document.querySelectorAll('button, a, h1, h2, p')]
            .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.classList.contains('label'))
            .filter((e) => { const r = e.getBoundingClientRect(), small = e.tagName === 'BUTTON' && r.height < 24;
              return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || small); })
            .map((e) => e.textContent.trim().slice(0, 30))""")


@pytest.fixture(params=SCREENS)
def visitor(request, browser, site):
    v = Visitor(browser, site, request.param)
    yield v
    v.context.close()
    assert v.errors == []


def test_first_page(visitor):
    visitor.open()
    for name in ("Show me", "Attack it myself", "Protect it", "Look closer", "Take the helicopter"):
        assert visitor.page.get_by_role("button", name=name, exact=True).first.is_visible()
    assert visitor.outside() == []
    assert visitor.see("document.documentElement.scrollWidth <= innerWidth")
    assert all(u.startswith((visitor.site, "blob:", "data:")) for u in visitor.asked), "the page loads something from another website"


def test_look_closer(visitor):
    v = visitor.open()
    v.press("Look closer")
    v.wait(5)
    seen = set()
    for _ in range(v.see("import('/js/spots.js').then(m=>m.SPOTS.length)")):
        v.page.wait_for_function("!document.querySelector('#spot').classList.contains('off')")
        seen.add(v.page.locator("#spot h2").inner_text())
        assert v.outside() == []
        v.press("Next place")
        v.wait(4)
    assert len(seen) == 14
    v.press("Tokyo")
    v.wait(4)
    v.press("Cut the power")
    v.wait(40)
    assert v.see("blackout.sim.alive('open')") < 0.1
    v.press("Bring back the light")
    v.press("Storm")
    v.wait(3)
    assert v.see("document.querySelector('#rainy2').getAttribute('aria-pressed')") == "true"


def test_break_the_city(visitor):
    v = visitor.open()
    v.press("Attack it myself")
    v.wait(2)
    v.see("blackout.arm('blank')")
    v.see("blackout.pick('power')")
    v.wait(40)
    assert v.see("blackout.sim.alive('open')") < 0.1
    assert v.see("blackout.sim.alive('guarded')") > 0.95
    assert v.outside() == []


def test_story_can_be_skipped(visitor):
    v = visitor.open()
    v.press("Show me")
    v.wait(6)
    assert v.page.locator("#line").inner_text()
    v.press("Skip to the game")
    v.wait(1)
    assert v.see("blackout.mode") == "play"


def test_a_pause_ends_with_its_screen(visitor):
    v = visitor.open()
    v.press("Attack it myself")
    v.wait(2)
    v.press("Pause")
    v.press("More")
    assert v.see("document.querySelector('#more').getAttribute('aria-expanded')") == "true"
    v.press("Start a new evening")
    assert v.see("document.querySelector('#more').getAttribute('aria-expanded')") == "false"
    v.wait(2)
    assert v.see("blackout.sim.t") > 1, "the new evening stands still"
    v.press("Pause")
    v.see("blackout.setMode('visit')")
    v.wait(5)
    v.press("Cut the power")
    v.wait(40)
    assert v.see("blackout.sim.alive('open')") < 0.1, "the power cut does nothing"


def test_the_machine_plays_after_a_pause(visitor):
    v = visitor.open()
    v.press("Attack it myself")
    v.see("fetch('/data/runs.json').then(r=>r.json()).then(d=>import('/js/machine.js').then(()=>{"
          "blackout.machine[false]={moves:[['power','cut'],['water','cut'],['bank','cut']],seconds:10}}))")
    v.wait(1)
    v.press("Pause")
    v.press("More")
    v.press("Watch the machine play")
    v.wait(6)
    assert v.see("Object.keys(blackout.sim.attacks).length") == 3


def test_the_film_can_be_paused(visitor):
    v = visitor.open()
    v.press("Show me")
    v.wait(6)
    v.press("Pause")
    at = v.see("blackout.storyT")
    v.wait(3)
    assert v.see("blackout.storyT") == at
    v.press("Go on")
    v.wait(3)
    assert v.see("blackout.storyT") > at + 2
    assert v.outside() == []


def test_the_name_comes_when_the_camera_is_there(visitor):
    v = visitor.open()
    v.press("Look closer")
    v.wait(5)
    v.press("Back")
    v.wait(1)
    assert v.page.locator("#spot h2").text_content() == "On the way to Dubai"
    v.wait(4)
    assert v.page.locator("#spot h2").text_content() == "The sail, Dubai"


def test_helicopter(visitor):
    v = visitor.open()
    v.press("Take the helicopter")
    v.wait(8)
    v.press("Cut the power")
    v.wait(2)
    v.press("Land and play")
    v.wait(1)
    assert v.see("blackout.mode") == "play"


def test_protect_the_city(visitor):
    v = visitor.open("/index.html?film&evening=2")
    v.press("Protect it")
    v.page.wait_for_selector("#shields button")
    v.wait(4)
    assert v.outside() == []
    assert v.page.locator("#coming li").count() == 6
    v.page.locator("#shields button", has_text="Second AI").click()
    assert v.page.locator("#coins").inner_text() == "3 of 7 coins left"
    v.page.locator("#shields button", has_text="Safety rule").click()
    assert v.page.locator("#shields button:disabled").count() == 4, "no coins left"
    v.press("Start the evening")
    v.wait(20)
    assert v.outside() == []
    v.press("Faster")
    v.wait(12)
    assert v.page.locator("#result").is_visible()
    assert v.page.locator("#result h2").inner_text() == "100 of 100 points"
    assert v.page.locator("#result li").count() == 6
    v.press("Try again")
    v.press("Start the evening")
    v.wait(10)
    v.press("Stop")
    v.press("Another evening")
    v.press("Attack instead")
    v.wait(1)
    assert v.see("blackout.mode") == "play"


def test_nothing_chosen_is_no_points(browser, site):
    v = Visitor(browser, site, "laptop").open("/index.html?film&evening=5#protect")
    v.page.wait_for_selector("#shields button")
    v.press("Start the evening")
    v.wait(64)
    assert v.page.locator("#result h2").inner_text() == "0 of 100 points"
    assert v.page.locator("#result small").count() >= 2, "it explains what would have helped"
    v.context.close()
    assert v.errors == []


def test_quality_switch(browser, site):
    v = Visitor(browser, site, "laptop").open()
    before = v.see("blackout.quality")
    seen = []
    for _ in range(3):
        v.page.locator("#quality").click()
        v.wait(0.1)
        seen.append(v.page.locator("#quality").inner_text())
    assert before is not None and seen == ["Quality: high", "Quality: medium", "Quality: low"]
    v.context.close()
    assert v.errors == []


def test_results_page(visitor):
    v = visitor.open("/how.html")
    v.page.wait_for_function("document.querySelectorAll('#d b').length === 40")
    assert v.page.locator("#t tr").count() == 9
    v.page.wait_for_function("document.querySelectorAll('#p tr').length === 13")
    sums = []
    for name in ("Open city", "Pointsman", "And the rule"):
        v.press(name)
        sums.append(int(v.page.locator("#sum").inner_text().split(" in ")[1].split()[0]))
    assert sums == sorted(sums) and sums[0] < sums[2] < 40
    assert v.see("document.documentElement.scrollWidth <= innerWidth"), "the table is wider than the screen"
    assert "ms" in v.page.locator("#cost").inner_text()


def test_sound_starts_only_when_you_want(visitor):
    v = visitor.open()
    assert v.see("!blackout.sound.ac"), "nothing may be prepared before the first click"
    v.page.locator(".ears").click()
    v.press("Attack it myself")
    assert v.see("!blackout.sound.on")
    v.press("Sound off")
    v.wait(1)
    assert v.see("blackout.sound.on")
    v.press("Sound on")
    assert v.see("!blackout.sound.on")


def test_sound_choice_is_kept(visitor):
    v = visitor.open()
    v.press("Attack it myself")
    assert v.see("blackout.sound.on"), "the switch on the first page is on"
    v.press("Sound on")
    v.open()
    assert not v.page.locator("#ears").is_checked()


def test_keyboard_and_mouse(browser, site):
    v = Visitor(browser, site, "laptop").open()
    v.press("Look closer")
    v.wait(1)
    v.page.keyboard.press("ArrowRight")
    v.page.keyboard.press("ArrowRight")
    assert v.see("blackout.spot") == 2
    v.wait(4)
    before = v.see("blackout.eye.view()")
    v.page.mouse.move(700, 300)
    v.page.mouse.down()
    v.page.mouse.move(900, 320)
    v.page.mouse.up()
    v.page.mouse.wheel(0, -400)
    v.wait(1)
    after = v.see("blackout.eye.view()")
    assert abs(before[0] - after[0]) + abs(before[2] - after[2]) > 5
    v.context.close()
    assert v.errors == []


def test_calm_for_people_who_want_less_movement(browser, site):
    v = Visitor(browser, site, "laptop", reduced_motion="reduce").open()
    v.press("Look closer")
    v.wait(5)
    a = v.see("blackout.eye.view()")
    v.wait(10)
    assert v.see("blackout.eye.view()") == a, "the camera drifts"
    v.context.close()
    assert v.errors == []


LISTEN = """async (plan) => {
  const { Sound } = await import('/js/sound.js'), rate = 22050, secs = plan.length * 4, part = rate * 4;
  const ac = new OfflineAudioContext(2, rate * secs, rate), S = new Sound();
  S.build(ac); S.on = true; S.out.gain.value = 1;
  const calm = { alive: 1, tense: 0, storm: 0, ride: false, split: false, two: [1, 1], eye: [0, 300, 900], right: [1, 0],
    trains: 0, fountain: 1, power: 1, rail: [0, 0] };
  for (let i = 0; i < secs * 5; i++) {
    const t = i / 5, now = () => { const { shot, ...w } = plan[Math.floor(t / 4)]; S.update({ ...calm, ...w }); if (shot && t % 4 === 0) S[shot[0]](...shot.slice(1)); };
    if (i) ac.suspend(t).then(() => { now(); ac.resume(); }); else now();
  }
  const b = await ac.startRendering(), ears = [b.getChannelData(0), b.getChannelData(1)];
  return plan.map((_, i) => {
    const [l, r] = ears.map((d) => { let s = 0, p = 0; for (let k = i * part; k < (i + 1) * part; k++) { s += d[k] ** 2; p = Math.max(p, Math.abs(d[k])); } return [Math.sqrt(s / part), p]; });
    return { left: l[0], right: r[0], peak: Math.max(l[1], r[1]) };
  });
}"""


def test_the_sound_itself(browser, site):
    v = Visitor(browser, site, "laptop")
    v.page.goto(site + "/how.html")
    plan = [{}, {}, {"storm": 1, "shot": ["thunder", -0.9, 1]}, {"alive": 0, "power": 0, "fountain": 0, "shot": ["dark", 0]}]
    plan += [{"alive": 0, "power": 0, "fountain": 0}] * 2 + [{"eye": [560, 12, 700], "right": [1, 0], "alive": 0}]
    calm, _, storm, _, _, dark, fountain = v.page.evaluate(LISTEN, plan)
    print(json.dumps([calm, storm, dark, fountain]))
    assert calm["left"] > 0.01, "too quiet to hear"
    assert max(calm["peak"], storm["peak"], dark["peak"]) < 0.98, "too loud, it breaks up"
    assert storm["left"] > storm["right"] * 1.15, "thunder on the left must be louder on the left"
    assert dark["left"] < storm["left"] / 2, "the dark city must be quiet"
    v.context.close()
    assert v.errors == []
