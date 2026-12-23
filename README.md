# Dream Stride

**Finish, don't just plan.** Dream Stride is a small desktop agent for busy professionals. It matches the spare time around your job with your Trello cards and your goals, asks what you got done, and keeps an honest log of your day. The AI runs on your own computer.

**[Watch the 2.5 minute demo](https://youtu.be/w6I7Z-KOf6w)**, with sample data.

<p><img src="assets/suggestion.png" width="260" alt="Dream Stride suggests a card for the free hour, below the user's goals"> <img src="assets/agent-steps.png" width="260" alt="Every tool call and result of the agent"> <img src="assets/family-first.png" width="260" alt="Dream Stride asks if computer time should count, and reminds the user of family first"></p>

## What it does

- Your work, side gig, family and health goals stay on top, with the hours you've put into each.
- When a free window opens, it suggests one Trello card and says why. You can change the time, ask for another, or say what you'd rather do.
- When time is up, you say or type what you did. Your words become a comment on the card, and **Finished** moves it to Done.
- When a deadline doesn't fit, it proposes extra time, such as a shorter lunch. Nothing changes until you accept.
- If you're at the computer outside your own time, it asks whether to count it. At your weekly limit it reminds you what comes first.

A language model alone can't do this: it doesn't know your calendar, your cards, the time, or where your hours went.

## How the agent works

`src/agent.js` calls the model in a loop. Each query carries the whole conversation so far: instructions, request, every tool call and every result. The loop ends when the model answers without calling a tool. The **Agent** tab shows each step live, and **Copy log** copies it.

The tools are in `src/tools.js`. Each has a name, a described schema and errors that tell the model what to do next.

| Tool | What it does |
| --- | --- |
| `get_free_time` | Own-time windows minus calendar events |
| `list_goals` | Goals with the hours spent on each |
| `find_cards` | Best open cards by deadline, list and goals |
| `check_balance` | Project hours this week against your limit |
| `suggest_card` | Shows one card for a free slot, only if it fits |
| `suggest_extra_time` | Proposes extra time, never at night, over the limit or in job hours (except up to 30 minutes of lunch) |
| `log_work` | Saves what you did, without overlaps |
| `summarize_time` | Adds up time by type of work and goal |

The model can only suggest. Changes to Trello and Google Calendar happen when you press a button.

## Examples and logs

Real runs of `qwen3.5:9b` on a Mac with an M4 Pro, using invented sample data.

| Request and full log | Queries | Tools used, in order |
| --- | --- | --- |
| [What should I work on in this free hour?](logs/1-free-slot.md) | 7 | `list_goals`, `find_cards`, `suggest_card`, `suggest_extra_time` (error, then handled), `suggest_extra_time` |
| [Check my deadlines](logs/2-deadline-needs-extra-time.md) | 9 | `find_cards`, `get_free_time`, `list_goals`, `suggest_card`, `suggest_extra_time` (error, then handled), `suggest_extra_time` (error, then handled), `suggest_extra_time` |
| [Log what I said I did](logs/3-log-my-words.md) | 4 | `list_goals`, `log_work`, `log_work` |
| [Review my day](logs/4-review-the-day.md) | 3 | `summarize_time`, `check_balance` |
| [Find me extra time (but the weekly limit is reached)](logs/5-family-first.md) | 4 | `find_cards`, `get_free_time`, `suggest_extra_time` (error, then handled) |
| [I want to work on my running plan tonight](logs/6-my-own-idea.md) | 6 | `find_cards` (error, then handled), `find_cards`, `list_goals`, `get_free_time`, `suggest_card` |

`npm run examples` runs them again. A small local model varies, so the steps can differ.

## Run it

Tested on macOS with Apple silicon. Windows isn't tested yet, and voice looks for whisper.cpp only in Mac locations.

1. Install [Node.js](https://nodejs.org), then the local AI: `brew install ollama whisper-cpp`
2. Get the model (6.6 GB): `ollama serve`, then in a second terminal `ollama pull qwen3.5:9b`
3. For voice, download [ggml-small.bin](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin) (0.5 GB) to `~/.dream-stride/models/`
4. In this folder: `npm install`, then `npm start`. If Electron is missing, run `node node_modules/electron/install.js` once.

It starts with sample cards. Connect your own in **Settings**:

- **Trello:** an app from [trello.com/apps/admin](https://trello.com/apps/admin) with a public [OAuth 2.0 client](https://developer.atlassian.com/cloud/trello/guides/rest-api/oauth-2-client-configuration/), the callback URL `http://localhost:47615/trello`, and the scopes Read boards, Write boards and Read members. An API key and token also work, but they open your whole account.
- **Google Calendar:** a Google Cloud project with the Calendar API on and an OAuth client of type **Desktop app**.

For a demo at any hour, run `npm run demo`. It uses invented goals and cards at 20:31 on a Tuesday, and never loads your own data.

`npm test` runs the tests. See [PRIVACY.md](PRIVACY.md) for what is stored and sent. MIT licence.
