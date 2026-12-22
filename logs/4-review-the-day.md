# Example 4: review the day

Sample data, clock set to the example's time. Queries to the model: 2. Tools: summarize_time, check_balance.

**User goal:** Review my day. Where did my own time go, by type of work and by goal, and what did I get done? Name one thing to do differently tomorrow, based only on the numbers. Call check_balance too, and if the limit is reached, remind me of my principle. Don't suggest a card.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `summarize_time`

```json
{
  "why": "Reviewing where my own time went today to understand my work patterns and what I accomplished",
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

**Model calls** `check_balance`

```json
{
  "why": "Checking if I've reached my weekly project hours limit today to see if I need to remind myself of my principle"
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

## Query 2

Sent to the model: the tool list and 5 messages (instructions, goal and everything since).

**Final answer**

Today you logged 110 minutes of your own time: 50 minutes producing (writing the README), 40 minutes reading (lecture 3), and 20 minutes reasoning (planning the beta). You spent 20 minutes on Launch the travel app beta, 90 minutes on Finish the AI agents course, and 0 minutes on Run a half marathon in May. Your weekly project hours are at 1.8 out of your 20-hour limit, so you haven't reached it yet. One thing to do differently tomorrow is to start earlier or take a shorter break to make room for more producing time, since that was only 45% of your logged work.
