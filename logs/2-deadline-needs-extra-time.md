# Example 2: deadline needs extra time

Sample data, clock set to the example's time. Queries to the model: 9. Tools: find_cards, get_free_time, list_goals, suggest_card, suggest_extra_time (error), suggest_extra_time (error), suggest_extra_time.

**User goal:** Look at my cards that are due in the next 7 days and at my free time before each deadline. Suggest the most important card for my next free slot. If the time is too short for what's due, also propose extra time.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `find_cards`

```json
{
  "why": "User wants to see cards due in the next 7 days and their free time before each deadline"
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
      "notes": "About 6 hours left. The code is done."
    },
    {
      "card_id": "c2",
      "name": "Roamly: write the landing page text",
      "board": "Side project",
      "list": "This week",
      "due": "2026-12-28",
      "days_left": 6,
      "free_minutes_before_due": 990,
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
      "free_minutes_before_due": 3420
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

## Query 2

Sent to the model: the tool list and 4 messages (instructions, goal and everything since).

**Model calls** `get_free_time`

```json
{
  "why": "User wants to see free time before each card deadline in the next 7 days",
  "from_date": "2026-12-23",
  "to_date": "2026-12-30"
}
```

**Tool result** from `get_free_time`

```json
{
  "total_minutes": 1260,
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
    },
    {
      "day": "Thu",
      "start": "2026-12-24T06:00",
      "end": "2026-12-24T07:15",
      "minutes": 75
    },
    {
      "day": "Thu",
      "start": "2026-12-24T21:00",
      "end": "2026-12-24T21:30",
      "minutes": 30
    },
    {
      "day": "Fri",
      "start": "2026-12-25T06:00",
      "end": "2026-12-25T07:15",
      "minutes": 75
    },
    {
      "day": "Sat",
      "start": "2026-12-26T06:00",
      "end": "2026-12-26T10:30",
      "minutes": 270
    },
    {
      "day": "Sun",
      "start": "2026-12-27T06:00",
      "end": "2026-12-27T10:30",
      "minutes": 270
    },
    {
      "day": "Mon",
      "start": "2026-12-28T06:00",
      "end": "2026-12-28T07:15",
      "minutes": 75
    },
    {
      "day": "Mon",
      "start": "2026-12-28T20:30",
      "end": "2026-12-28T21:30",
      "minutes": 60
    },
    {
      "day": "Tue",
      "start": "2026-12-29T06:00",
      "end": "2026-12-29T07:15",
      "minutes": 75
    },
    {
      "day": "Tue",
      "start": "2026-12-29T20:30",
      "end": "2026-12-29T21:30",
      "minutes": 60
    },
    {
      "day": "Wed",
      "start": "2026-12-30T06:00",
      "end": "2026-12-30T07:15",
      "minutes": 75
    },
    {
      "day": "Wed",
      "start": "2026-12-30T20:30",
      "end": "2026-12-30T21:30",
      "minutes": 60
    }
  ]
}
```

## Query 3

Sent to the model: the tool list and 6 messages (instructions, goal and everything since).

**Model calls** `list_goals`

```json
{
  "why": "User wants to see their goals to match cards with the right goal"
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

**Model calls** `suggest_card`

```json
{
  "why": "User wants to work on the most important card due soon",
  "card_id": "c1",
  "start": "2026-12-23T06:00",
  "minutes": 75,
  "work_left_minutes": 360,
  "goal_id": "g2",
  "reason": "This card is due in 2 days and you have only 75 minutes before the deadline, but it needs about 6 hours of work."
}
```

**Tool result** from `suggest_card`

```json
{
  "shown_to_user": true,
  "card": "Submit the course assignment: record video and write README",
  "start": "2026-12-23T06:00",
  "end": "2026-12-23T07:15",
  "time_is_short": "About 6 h of work is left, and you have 4 h free before the deadline. Call suggest_extra_time now."
}
```

## Query 5

Sent to the model: the tool list and 10 messages (instructions, goal and everything since).

**Model calls** `suggest_extra_time`

```json
{
  "why": "User needs extra time for a card due in 2 days",
  "card_id": "c1",
  "start": "2026-12-23T06:00",
  "minutes": 90,
  "idea": "Shorter lunch on Wednesday morning",
  "reason": "This card needs about 6 hours of work and you have only 4 hours free before the deadline."
}
```

**Tool error** from `suggest_extra_time`

```json
{
  "error": "2026-12-23T06:00 is already in the user's own time, so it isn't extra. Pick a time outside it, such as 12:00 on a workday for a shorter lunch, or right after an evening slot. Nothing was shown to the user."
}
```

## Query 6

Sent to the model: the tool list and 12 messages (instructions, goal and everything since).

**Dream Stride reminds the model:** The time before that deadline is too short, and no extra time is on my screen yet. Call suggest_extra_time with one idea outside my own time, such as a shorter lunch.

## Query 7

Sent to the model: the tool list and 14 messages (instructions, goal and everything since).

**Model calls** `suggest_extra_time`

```json
{
  "why": "User needs extra time for a card due in 2 days",
  "card_id": "c1",
  "start": "2026-12-23T12:00",
  "minutes": 90,
  "idea": "Shorter lunch on Wednesday morning",
  "reason": "This card needs about 6 hours of work and you have only 4 hours free before the deadline."
}
```

**Tool error** from `suggest_extra_time`

```json
{
  "error": "That is during the user's job (08:00 to 16:30). Only lunch can be used there: at most 30 minutes, between 11:30 and 13:30. Try again with minutes set to 30. Nothing was shown to the user."
}
```

## Query 8

Sent to the model: the tool list and 16 messages (instructions, goal and everything since).

**Model calls** `suggest_extra_time`

```json
{
  "why": "User needs extra time for a card due in 2 days",
  "card_id": "c1",
  "start": "2026-12-23T12:00",
  "minutes": 30,
  "idea": "Shorter lunch on Wednesday morning",
  "reason": "This card needs about 6 hours of work and you have only 4 hours free before the deadline."
}
```

**Tool result** from `suggest_extra_time`

```json
{
  "shown_to_user": true,
  "idea": "Shorter lunch on Wednesday morning",
  "start": "2026-12-23T12:00",
  "end": "2026-12-23T12:30",
  "reason_shown": "About 6 h of work is left, and you have 4 h free before the deadline. This adds 30 min."
}
```

## Query 9

Sent to the model: the tool list and 18 messages (instructions, goal and everything since).

**Final answer**

I suggested working on "Submit the course assignment: record video and write README" starting at 06:00 on Wednesday for 75 minutes. The time is too short since this card needs about 6 hours of work but you only have 4 hours free before the deadline. I also proposed taking a shorter lunch on Wednesday morning from 12:00 to 12:30 to add 30 minutes, which was shown to you.
