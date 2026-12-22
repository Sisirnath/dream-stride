# Example 5: family first

Sample data, clock set to the example's time. Queries to the model: 4. Tools: find_cards, get_free_time, suggest_extra_time (error).

**User goal:** The course assignment is due on Thursday. Find me extra time tomorrow.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `find_cards`

```json
{
  "why": "User needs to find a card for a course assignment due on Thursday",
  "search": "course assignment"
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
      "free_minutes_before_due": 240,
      "notes": "About 3 hours left. The code is done."
    }
  ]
}
```

## Query 2

Sent to the model: the tool list and 4 messages (instructions, goal and everything since).

**Model calls** `get_free_time`

```json
{
  "why": "User needs to find free time for a course assignment due on Thursday",
  "from_date": "2026-12-23",
  "to_date": "2026-12-23"
}
```

**Tool result** from `get_free_time`

```json
{
  "total_minutes": 135,
  "slots": [
    {
      "day": "Wed",
      "start": "2026-12-23T06:00",
      "end": "2026-12-23T07:15",
      "minutes": 75
    },
    {
      "day": "Wed",
      "start": "2026-12-23T20:30",
      "end": "2026-12-23T21:30",
      "minutes": 60
    }
  ]
}
```

## Query 3

Sent to the model: the tool list and 6 messages (instructions, goal and everything since).

**Model calls** `suggest_extra_time`

```json
{
  "why": "User needs extra time for a course assignment due on Thursday",
  "card_id": "c1",
  "start": "2026-12-23T06:00",
  "minutes": 90,
  "idea": "Start work at 05:30 instead of 06:00",
  "reason": "You have only 75 minutes in the morning slot, but the assignment needs about 180 minutes. Starting earlier by 30 minutes would give you enough time."
}
```

**Tool error** from `suggest_extra_time`

```json
{
  "error": "The user has reached their limit: 20.3 of 20 project hours this week, and they said \"Family first\". Don't add time. Tell them what could move or be dropped instead."
}
```

## Query 4

Sent to the model: the tool list and 8 messages (instructions, goal and everything since).

**Final answer**

You have reached your weekly project hour limit of 20.3 out of 20, with a "Family first" principle. To finish the course assignment due Thursday, you would need to either shorten another project's time or drop something else from your schedule.
