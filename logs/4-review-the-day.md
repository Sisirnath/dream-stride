# Example 4: review the day

Sample data, clock set to the example's time. Queries to the model: 3. Tools: summarize_time, check_balance.

**User goal:** Review my day. Where did my own time go, by type of work and by goal, and what did I get done? Name one thing to do differently tomorrow, based only on the numbers. Call check_balance too, and if the limit is reached, remind me of my principle. Don't suggest a card.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `summarize_time`

```json
{
  "why": "Reviewing where my time went today to understand my productivity patterns",
  "from_date": "2026-12-22",
  "to_date": "2026-12-22"
}
```

**Tool result** from `summarize_time`

```json
{
  "total_minutes": 110,
  "split": [
    {
      "category": "producing",
      "minutes": 50,
      "percent": 45
    },
    {
      "category": "reading",
      "minutes": 40,
      "percent": 36
    },
    {
      "category": "reasoning",
      "minutes": 20,
      "percent": 18
    }
  ],
  "own_time_in_these_dates_so_far_minutes": 135,
  "by_goal": [
    {
      "goal": "Launch the travel app beta",
      "minutes": 20
    },
    {
      "goal": "Finish the AI agents course",
      "minutes": 90
    },
    {
      "goal": "Run a half marathon in May",
      "minutes": 0
    }
  ],
  "activities": [
    {
      "activity": "Wrote the README",
      "category": "producing",
      "day": "Tue",
      "start": "2026-12-22T06:00",
      "end": "2026-12-22T06:50",
      "minutes": 50
    },
    {
      "activity": "Watched lecture 3",
      "category": "reading",
      "day": "Tue",
      "start": "2026-12-22T20:30",
      "end": "2026-12-22T21:10",
      "minutes": 40
    },
    {
      "activity": "Planned the beta",
      "category": "reasoning",
      "day": "Tue",
      "start": "2026-12-22T21:10",
      "end": "2026-12-22T21:30",
      "minutes": 20
    }
  ]
}
```

## Query 2

Sent to the model: the tool list and 4 messages (instructions, goal and everything since).

**Model calls** `check_balance`

```json
{
  "why": "Checking if I've reached my weekly project hours limit today"
}
```

**Tool result** from `check_balance`

```json
{
  "project_hours_this_week": 1.8,
  "weekly_limit_hours": 20,
  "limit_reached": false,
  "their_principle": "Family first"
}
```

## Query 3

Sent to the model: the tool list and 6 messages (instructions, goal and everything since).

**Final answer**

Today you logged 110 minutes of work: 50 minutes producing, 40 reading, and 20 reasoning. You spent 90 minutes on the AI agents course goal, 20 minutes on the travel app beta, and nothing on the half marathon. One thing to do differently tomorrow is to allocate time to your health goal since you logged zero minutes there. Your weekly project hours are at 1.8 out of a 20-hour limit, so you haven't reached your limit yet.
