# Open Intelligence UI in Pi

This extension adds an interactive viewer to [Pi](https://github.com/earendil-works/pi). It opens a panel in the editor area and leaves the original messages intact.

## Try it offline

Use Pi 1.10.0 and run these commands at the repository root.

```sh
npm ci
pi --offline --no-session -e ./examples/pi/index.mjs
```

Enter `/oiui demo`. Press → to change the exposure from 15 to 20 minutes. The angle changes from 3.75° to 5.00°. Press Tab and Enter to put a follow-up about the new exposure in the editor. You can edit or discard it. The extension never sends messages.

## Open visuals from a conversation

Start Pi with `-e ./examples/pi/index.mjs` and use `/oiui` in the conversation. For a new chat, you can also pass `--skill ./skills/open-intelligence-ui` to make the authoring guide available to the agent.

The command looks for up to ten closed `dil` blocks in assistant text on the current branch, newest replies first. It skips thinking, tool results, user messages, and unfinished blocks. A single visual opens directly. With multiple visuals, select one from the list. Opening a visual starts a fresh local session.

| Key | Action |
| --- | --- |
| Tab / Shift+Tab or ↓ / ↑ | Move focus |
| ← / → | Adjust a slider or select an option |
| Enter or Space | Activate the focused control |
| Esc | Close the panel |

Pi supplies its own keyboard and screen APIs. OIUI supplies the state, calculations, and terminal rows. Diagrams use their text descriptions in this adapter.
