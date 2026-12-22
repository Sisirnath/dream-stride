# Privacy

Dream Stride runs on your computer. There is no Dream Stride server, no account and no tracking.

- **The AI runs locally.** Your cards, goals, time log and voice are processed by Ollama and whisper.cpp on your computer.
- **Voice recordings** are written to a temporary file, turned into text, and deleted straight away.
- **Google Calendar** (optional): Dream Stride reads when you are busy, not titles or guests. If you leave that option on, it adds the work you accept to a calendar called "Dream Stride".
- **Trello** (optional): Dream Stride reads your open boards and cards. It adds a comment or finishes a card only when you press a button.
- **Computer use** (can be turned off): Dream Stride notes the start and end of the time you are at the computer, for two days. It never looks at apps, windows, websites or keys.
- **Storage:** your goals, plans and time log are in a file in your user folder. Trello and Google keys are encrypted with a key from the system keychain.

To remove everything, disconnect Trello and Google in Settings, delete the app and its data folder (on a Mac: `~/Library/Application Support/Dream Stride`), and revoke access in your Google and Trello accounts.
