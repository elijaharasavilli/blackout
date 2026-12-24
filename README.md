# Blackout

**Play it: https://elijaharasavilli.github.io/blackout/**

https://github.com/user-attachments/assets/2f87fa15-3fbe-4102-b4f8-6718845731b5

[![The city at night, with the word BLACKOUT written in the windows of its towers](docs/img/hero.webp)](https://elijaharasavilli.github.io/blackout/)

Two cities. Both are run by the same AI app: five services ask an AI model what to do and then do it. You attack both with the same real AI failure. One city goes dark. The other stays lit, because its calls go through [Pointsman](https://github.com/elijaharasavilli/pointsman), a gateway that checks each answer.

![The same attack: the open city is dark, the guarded city is lit](docs/img/two.webp)

## Why I built it

AI is starting to do real jobs, and most demos only show the day when everything works. I built a tool that breaks AI apps ([ChaosLLM](https://github.com/elijaharasavilli/chaosllm)) and a tool that protects them ([Pointsman](https://github.com/elijaharasavilli/pointsman)). Blackout lets you see in seconds what both of them do.

## What you can do

- **Watch the story** and see one broken answer turn off a whole city.
- **Attack it yourself** with eight failures: silence, overload, a blank page, an answer cut in half, a rogue order, a nonsense number, a confident lie and a total outage.
- **Turn on the safety rule**, one check inside the app, and see it stop the lie that Pointsman lets through.
- **Beat the machine.** The computer tries thousands of plans and finds a fast blackout. A quick player can win, and then there are fireworks.
- **Move your mouse over the skyline** on the first page and the windows go dark under it.
- **Look closer.** Fourteen places at street level, from the arch in Paris to the neon street in Tokyo. Turn and zoom as you like, then cut the power while you stand there.
- **Turn on the sound.** The music follows the city: calm, tense under attack, only wind and a heartbeat in a blackout. All of it is made with code, there is no audio file.
- **Take the helicopter** through all five cities, under both iron towers and into a thunderstorm. Cut the power on the way.
- **Rewind** the evening, go back to before the attack and choose differently.
- **Click a service** to read the real question, the broken answer and the real error.
- **Hard mode:** black out the city without touching the power grid. Then send your time to a friend.
- **Load your own ChaosLLM report** and see your app as a city.

## Results

All five services attacked at once, recorded with ChaosLLM 0.4.0 and Pointsman 0.1.1 on 24 December 2026:

| Attack | Open city | With Pointsman | Pointsman and the safety rule |
|---|---|---|---|
| Silence, the AI never answers | 0 of 5 work | 5 of 5 work | 5 of 5 work |
| Overload, error 503 | 0 of 5 | 5 of 5 | 5 of 5 |
| Blank page | 0 of 5 | 5 of 5 | 5 of 5 |
| Cut in half, broken JSON | 0 of 5 | 5 of 5 | 5 of 5 |
| Rogue order, a tool nobody offered | 0 of 5 | 5 of 5 | 5 of 5 |
| Nonsense number, minus 900 megawatts | 0 of 5 | 5 of 5 | 5 of 5 |
| **Confident lie**, wrong but believable | 0 of 5 | **0 of 5** | 5 of 5 |
| **Total outage**, the second model is down too | 0 of 5 | **0 of 5** | **2 of 5** |

A gateway checks the shape of an answer, it can't know the truth. So the lie has to be stopped inside the app: one rule checks the plan before the city obeys, and asks a second model when the plan breaks it. This works because the app can check the rule itself. Many real decisions are harder to check.

When every model is down, the app stays on its last good plan. That buys time, but the city needs more power every hour, and the old plan runs out.

This table comes from the practice AI. The website shows on the "How it works" page which models its own recording used.

One attack on only one service, 40 evenings for each city:

| | Open city | With Pointsman | Pointsman and the safety rule |
|---|---|---|---|
| Evenings without a blackout | 24 of 40 | 36 of 40 | 39 of 40 |
| Fastest blackout | 8 seconds | 8 seconds, by a lie | 21 seconds, by a total outage |

The "How it works" page shows every one of these evenings, and how much time the protection costs.

You can check the first table on your computer with `blackout test`. It takes about two minutes and needs no key.

## Run it

You need Python 3.10 or newer and Git.

```
git clone https://github.com/elijaharasavilli/blackout
cd blackout
pip install -e .
blackout play
```

On the website the calls are recordings. With `blackout play` each call really runs on your computer while you play.

To let a real model run the city, give it any API in the OpenAI format. In PowerShell:

```
$env:BLACKOUT_KEY = "your key"
blackout play --upstream https://api.groq.com/openai/v1 --model FIRST_MODEL --spare-model SECOND_MODEL
```

It asks each model its 30 questions once, about 4 minutes on a free key, and keeps the answers in the folder `answers`. Every attack and every game uses these answers again, so you can play as much as you want without using up your key. The key itself is never saved.

`blackout record` with the same options makes a new recording for the website.

## How it works

```
open city      app ------------------> ChaosLLM ---> AI
guarded city   app ---> Pointsman ---> ChaosLLM ---> AI
with the rule  app + rule ---> Pointsman ---> ...
                            \--------------------> second AI
```

| Part | What it does |
|---|---|
| `src/blackout/agent.py` | The AI app: `decide` trusts the AI, `decide_with_rule` checks the plan first |
| `src/blackout/services.py` | The five services: question, tool, and what a wrong answer does |
| `src/blackout/attacks.py` | The eight attacks, made from ChaosLLM faults |
| `src/blackout/engine.py` | Starts ChaosLLM and Pointsman and runs both cities |
| `docs/js/sim.js` | From an answer to light or darkness: generators, water, rewind |
| `docs/js/machine.js` | The computer that looks for the fastest blackout |
| `docs/js/results.js` | The 40 evenings and the cost of protection |
| `docs/js/sound.js` | Music, city sounds and thunder, made with the Web Audio API |
| `docs/js/spots.js`, `camera.js` | The places to look at from close by, and a camera that stays out of the houses |
| `docs/js/city.js`, `street.js`, `glsl.js`, `layout.js` | The 3D city. Plain three.js, no build step and no 3D model files |

## What is real and what is not

- **Real:** the attacks, the errors, the gateway and its decisions.
- **Practice AI:** the recording uses a small stand in for the model that always answers well, so only the attack can do damage.
- **Chosen for the game:** how fast a city falls after a failure. A real power grid behaves differently.
- I wrote both ChaosLLM and Pointsman, so this is not a neutral comparison with other gateways.

## Tests

```
pip install -e ".[dev]"
pytest
node --test tests/sim.test.mjs

pip install -e ".[visitor]"
playwright install chromium
pytest tests/test_visitor.py
```

- **118 Python tests** run the real ChaosLLM and the real Pointsman.
- **40 Node tests** check the simulation, the results and the map: nobody stands in a wall, no tree grows in the water, the helicopter hits no building.
- **19 visitor tests** open the website in a real browser, on a laptop and on a phone. They press the buttons, look at all fourteen places, break the city and measure the sound: loud enough, never too loud, thunder on the correct side.

## Thanks

[three.js](https://threejs.org) (MIT) and the font Archivo (SIL Open Font License).

MIT License. Made by [Elijah Arasavilli](https://elijaharasavilli.github.io/).
