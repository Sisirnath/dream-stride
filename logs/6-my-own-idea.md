# Example 6: my own idea

Sample data, clock set to the example's time. Queries to the model: 6. Tools: find_cards (error), find_cards, list_goals, get_free_time, suggest_card.

**User goal:** I want to work on my running plan tonight. Find the card and suggest it for my current free time.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `find_cards`

```json
{
  "why": "User wants to work on their running plan tonight",
  "search": "running"
}
```

**Tool error** from `find_cards`

```json
{
  "error": "No open card contains \"running\". Try one shorter word, or leave search empty."
}
```

## Query 2

Sent to the model: the tool list and 4 messages (instructions, goal and everything since).

**Model calls** `find_cards`

```json
{
  "why": "User wants to work on their running plan tonight"
}
```

**Tool result** from `find_cards`

```json
{
  "cards": [
    {
      "card_id": "c1",
      "name": "Submit the course assignment: record video and write README",
      "board": "Learning",
      "list": "This week",
      "due": "2026-12-24",
      "days_left": 2,
      "free_minutes_before_due": 300,
      "notes": "About 3 hours left. The code is done."
    },
    {
      "card_id": "c2",
      "name": "Roamly: write the landing page text",
      "board": "Side project",
      "list": "This week",
      "due": "2026-12-28",
      "days_left": 6,
      "free_minutes_before_due": 1050,
      "notes": "One page, three sections."
    },
    {
      "card_id": "c3",
      "name": "Roamly: fix the crash when a trip has no photos",
      "board": "Side project",
      "list": "Doing",
      "notes": "Happens on the second screen."
    },
    {
      "card_id": "c4",
      "name": "Plan training weeks for January",
      "board": "Personal",
      "list": "This week",
      "notes": "Four runs a week, one long."
    },
    {
      "card_id": "c5",
      "name": "Roamly: collect 10 beta testers",
      "board": "Side project",
      "list": "Backlog",
      "due": "2027-01-11",
      "days_left": 20,
      "free_minutes_before_due": 3480
    },
    {
      "card_id": "c7",
      "name": "Book the dentist",
      "board": "Personal",
      "list": "Inbox",
      "notes": "Five minutes."
    },
    {
      "card_id": "c6",
      "name": "Read the product strategy book",
      "board": "Personal",
      "list": "Later",
      "notes": "Chapters 3 to 5."
    },
    {
      "card_id": "c9",
      "name": "Visit the design museum",
      "board": "Personal",
      "list": "Someday"
    }
  ]
}
```

## Query 3

Sent to the model: the tool list and 6 messages (instructions, goal and everything since).

**Model calls** `list_goals`

```json
{
  "why": "User wants to work on their running plan tonight"
}
```

**Tool result** from `list_goals`

```json
{
  "goals": [
    {
      "goal_id": "g1",
      "area": "side",
      "goal": "Launch the travel app beta",
      "period": "quarter",
      "hours_spent": 0
    },
    {
      "goal_id": "g2",
      "area": "work",
      "goal": "Finish the AI agents course",
      "period": "month",
      "hours_spent": 0
    },
    {
      "goal_id": "g3",
      "area": "health",
      "goal": "Run a half marathon in May",
      "period": "quarter",
      "hours_spent": 0
    }
  ]
}
```

## Query 4

Sent to the model: the tool list and 8 messages (instructions, goal and everything since).

**Model calls** `get_free_time`

```json
{
  "why": "User wants to work on their running plan tonight",
  "from_date": "2026-12-22",
  "to_date": "2026-12-22"
}
```

**Tool result** from `get_free_time`

```json
{
  "total_minutes": 60,
  "slots": [
    {
      "day": "Tue",
      "start": "2026-12-22T20:30",
      "end": "2026-12-22T21:30",
      "minutes": 60
    }
  ]
}
```

## Query 5

Sent to the model: the tool list and 10 messages (instructions, goal and everything since).

**Model calls** `suggest_card`

```json
{
  "why": "User wants to work on their running plan tonight",
  "card_id": "c4",
  "start": "2026-12-22T20:30",
  "minutes": 60,
  "work_left_minutes": 0,
  "goal_id": "g3",
  "reason": "This card helps you plan your January training for the half marathon goal. You have 60 minutes free now."
}
```

**Tool result** from `suggest_card`

```json
{
  "shown_to_user": true,
  "card": "Plan training weeks for January",
  "start": "2026-12-22T20:30",
  "end": "2026-12-22T21:30"
}
```

## Query 6

Sent to the model: the tool list and 12 messages (instructions, goal and everything since).

**Final answer**

I suggested "Plan training weeks for January" for your 20:30 to 21:30 slot tonight. This card helps you prepare your January running schedule for the half marathon goal. You can accept or decline this suggestion.
