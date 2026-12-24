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
- **Rewind** the evening, go back to before the attack and choose differently.
- **Click a service** to read the real question, the broken answer and the real error.
- **Hard mode:** black out the city without touching the power grid. Then send your time to a friend.
- **Load your own ChaosLLM report** and see your app as a city.

## Results

All five services attacked at once, recorded with ChaosLLM 0.4.0 and Pointsman 0.1.1 on 24 December 2026:

| Attack | Open city | Guarded city |
|---|---|---|
| Silence, the AI never answers | 0 of 5 work | 5 of 5 work |
| Overload, error 503 | 0 of 5 | 5 of 5 |
| Blank page | 0 of 5 | 5 of 5 |
| Cut in half, broken JSON | 0 of 5 | 5 of 5 |
| Rogue order, a tool nobody offered | 0 of 5 | 5 of 5 |
| Nonsense number, minus 900 megawatts | 0 of 5 | 5 of 5 |
| **Confident lie**, wrong but believable | 0 of 5 | **0 of 5** |
| **Total outage**, the second model is down too | 0 of 5 | **0 of 5** |

The last two are the honest part. A gateway checks the shape of an answer, it can't know the truth. A believable lie has to be stopped by a rule in the app itself.

You can check the table on your computer with `blackout test`. It takes about a minute and needs no key.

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

`blackout record` with the same options makes a new recording for the website.

## How it works

```
open city      app ------------------> ChaosLLM ---> AI
guarded city   app ---> Pointsman ---> ChaosLLM ---> AI
                            \--------------------> second AI
```

| Part | What it does |
|---|---|
| `src/blackout/agent.py` | The AI app. Ten lines, no protection. There is one copy for both cities |
| `src/blackout/services.py` | The five services: question, tool, and what a wrong answer does |
| `src/blackout/attacks.py` | The eight attacks, made from ChaosLLM faults |
| `src/blackout/engine.py` | Starts ChaosLLM and Pointsman and runs both cities |
| `docs/js/sim.js` | From an answer to light or darkness: generators, water, rewind |
| `docs/js/city.js`, `glsl.js`, `layout.js` | The 3D city. Plain three.js, no build step and no 3D model files |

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
```

99 Python tests run the real ChaosLLM and the real Pointsman. 15 Node tests check the simulation and the map.

## Thanks

[three.js](https://threejs.org) (MIT) and the font Archivo (SIL Open Font License).

MIT License. Made by [Elijah Arasavilli](https://elijaharasavilli.github.io/).
