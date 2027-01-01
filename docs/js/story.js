// The film on the page. `at` is seconds. Every number and every broken answer comes from the recording.
import { HERO, PLACES, mix, ease } from "./camera.js";

export function makeStory(data) {
  const bad = data.runs.cut.open.power.during[0], good = data.runs.cut.guarded.power.during[0];
  const broken = JSON.parse(bad.said.slice(bad.said.indexOf("{"))).tool_calls[0].function;
  const took = good.seconds.toFixed(2), rule = data.runs.lie.ruled.power.during[0].checks;
  const cam = [ // second, place
    [0, HERO], [5, [0, 60, 420, 0, 110, -500, 44]], [11, [-1420, 250, -90, -800, 60, -500, 45]], [15.5, [-480, 200, 210, -330, 40, 520, 50]], [21, PLACES.power],
    [25.5, [1240, 170, 0, 940, 90, -300, 42]], [29, [-120, 430, 1040, 60, 60, -330, 48]], [40, [0, 330, 860, 20, 110, -420, 47]], [48, [0, 60, 470, 0, 190, -500, 52]],
    [54, [0, 210, 700, 20, 90, -420, 46]], [57, [0, 210, 700, 20, 90, -420, 46]], [60, [0, 330, 960, 20, 40, -330, 48]], [77, [0, 230, 780, 20, 70, -400, 46]], [96, [0, 330, 960, 20, 40, -330, 48]], [112, [0, 210, 740, 20, 80, -400, 46]], [119, [0, 60, 500, 0, 130, -500, 48]],
  ];
  const lines = [
    [0.8, 5.4, "One city. Five AI agents run it."], [6.2, 11.4, "They decide about power, water, hospital beds, trains and money."], [12, 17.6, "There is no person in between. The app asks, the AI answers, and the city does it."],
    [18.6, 23.2, "Now one answer comes back broken."], [23.4, 28.4, "", `The power plant asked how much to make.\nThe AI answered:  ${broken.arguments}`, "bad"], [29, 34, "The app trusted the AI. It crashed, and nobody runs the grid."], [38.6, 44.5, "One broken answer. The whole city."], [45.4, 51.6, "Now go back in time, to before the attack."],
    [57.8, 63.5, "Two cities. The same app, the same attack. The second one has a guard called Pointsman."], [67, 72.6, "", `Pointsman looked at the answer first: "${good.attempts[0].detail}"\nIt threw the answer away and asked a second AI. All of it took ${took} seconds.`, "good"], [73.6, 79, "Same attack. Still lit."],
    [80, 86.5, "But no guard is perfect. A lie that sounds normal gets through."], [92.4, 97.2, "So the guarded app got one rule of its own: check the plan before you obey."], [99, 105.4, "", rule.join("\n"), "good"], [106.4, 111.6, "Now the lie fails too."], [112.8, 117.4, "Test your AI before the world does."], [118, 200, "Your turn."],
  ];
  return {
    end: 121,
    /** What happens to the simulation. Each entry runs once. */
    acts: [[0, (g) => { g.start(); g.view("open"); }], [18.4, (g) => { g.sim.attack("power", "cut"); g.sound.attack(); }], [45.4, (g) => { g.sound.back(); g.reel(17.6, 6.2); }], [57, (g) => { g.view("both"); }], [60.4, (g) => { g.sim.attack("power", "cut"); g.sound.attack(); }], [79.6, (g) => { g.sim.calm(); }], [82.4, (g) => { g.sim.attack("power", "lie"); g.sound.attack(); }], [91.4, (g) => { g.sim.calm(); g.sound.back(); }], [94, (g) => { g.rule(true); }], [97.6, (g) => { g.sim.attack("power", "lie"); g.sound.attack(); }], [112.4, (g) => { g.sim.calm(); g.sound.back(); }]],
    camera(t) { let i = 1; while (i < cam.length - 1 && cam[i][0] < t) i++; const [a, b] = [cam[i - 1], cam[i]]; const v = mix(a[1], b[1], ease((t - a[0]) / (b[0] - a[0]))); return v.map((x, k) => x + (k === 0 ? Math.sin(t * 0.21) * 5 : k === 1 ? Math.sin(t * 0.33) * 1.6 : 0)); },
    line(t) { return lines.find(([a, b]) => t >= a && t < b) ?? null; },
    title(t) { return Math.max(0, 1 - Math.max(0, t - 0.6) / 2.2); },
    /** When the names of the services and the big numbers are on screen. */
    hud(t) { return { names: (t > 5.8 && t < 28.6) || (t > 60.5 && t < 112), numbers: t > 19 && t < 117 }; },
  };
}
