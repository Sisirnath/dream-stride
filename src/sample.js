// Sample goals, cards and meetings, for trying the app without connecting anything. All invented.

import { atClock, addDays, startOfDay } from "./time.js";

export const SAMPLE_GOALS = [
  { id: "g1", area: "side", title: "Launch the travel app beta", period: "quarter", keywords: "roamly" },
  { id: "g2", area: "work", title: "Finish the AI agents course", period: "month", keywords: "course assignment lecture" },
  { id: "g3", area: "health", title: "Run a half marathon in May", period: "quarter", keywords: "run training" },
  { id: "g4", area: "family", title: "Two free evenings a week together", period: "month", keywords: "family" },
];

export function sampleCards(now) {
  const due = (days) => atClock(addDays(startOfDay(now), days), "23:00");
  const rows = [
    ["Submit the course assignment: record video and write README", "Learning", "This week", due(2), "About 6 hours left. The code is done."],
    ["Roamly: write the landing page text", "Side project", "This week", due(6), "One page, three sections."],
    ["Roamly: fix the crash when a trip has no photos", "Side project", "Doing", null, "Happens on the second screen."],
    ["Plan training weeks for January", "Personal", "This week", null, "Four runs a week, one long."],
    ["Roamly: collect 10 beta testers", "Side project", "Backlog", due(20), ""],
    ["Read the product strategy book", "Personal", "Later", null, "Chapters 3 to 5."],
    ["Book the dentist", "Personal", "Inbox", null, "Five minutes."],
    ["Supplier answer about the logo print", "Side project", "Waiting on others", null, ""],
    ["Visit the design museum", "Personal", "Someday", null, ""],
    ["Set up the project repository", "Side project", "Done", null, ""],
  ];
  return rows.map(([name, board, list, d, desc], i) => ({ id: `sample-${i + 1}`, name, board, list, due: d, desc, labels: [], url: "" }));
}

export function sampleEvents(now) {
  const today = startOfDay(now);
  return [1, 2, 3].map((d) => ({ title: ["Family dinner", "Call with Anna", "Concert"][d - 1], start: atClock(addDays(today, d), ["19:00", "20:30", "20:00"][d - 1]), end: atClock(addDays(today, d), ["20:00", "21:00", "22:30"][d - 1]) }));
}
