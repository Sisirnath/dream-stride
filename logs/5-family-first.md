# Example 5: family first

Sample data, clock set to the example's time. Queries to the model: 4. Tools: get_free_time, find_cards, suggest_extra_time (error).

**User goal:** The course assignment is due on Thursday. Find me extra time tomorrow.

**Model:** qwen3.5:9b, running locally in Ollama

## Query 1

Sent to the model: the tool list and 2 messages (instructions, goal and everything since).

**Model calls** `get_free_time`

```json
{
  "why": "User needs extra time for a course assignment due Thursday",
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

## Query 2

Sent to the model: the tool list and 4 messages (instructions, goal and everything since).

**Model calls** `find_cards`

```json
{
  "why": "User needs to find a course assignment due Thursday"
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

## Query 3

Sent to the model: the tool list and 6 messages (instructions, goal and everything since).

**Model calls** `suggest_extra_time`

```json
{
  "why": "User needs extra time for a course assignment due Thursday",
  "card_id": "c1",
  "start": "2026-12-23T06:00",
  "minutes": 75,
  "idea": "Start work at 06:00 tomorrow",
  "reason": "The course assignment is due Thursday and you have 75 minutes free starting at 06:00 tomorrow. This will help you finish the remaining 3 hours of work."
}
```

**Tool error** from `suggest_extra_time`

```json
{
  "error": "The user has reached their limit: 20.3 of 20 project hours this week, and they said \"Family first\". Don't add time. Tell them what could move or be dropped instead. Nothing was shown to the user."
}
```

## Query 4

Sent to the model: the tool list and 8 messages (instructions, goal and everything since).

**Final answer**

You've already used 20.3 of your 20 weekly project hours with a "Family first" principle. To finish the course assignment due Thursday, you'd need to either shorten another work block or drop something less urgent this week.
