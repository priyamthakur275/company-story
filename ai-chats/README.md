# AI chats

- [`claude-chat-company-story.md`](claude-chat-company-story.md): the Claude chat that built this project, up to 5:37 pm on 31 December 2026.
- [`pasted-attachments/`](pasted-attachments/): the text files pasted into that chat, unchanged. Files 1b, 2 and 3 were written with another AI.

## How the chat file was made

It is the text shown on the chat page, not a browser-extension export and not a summary. Claude read the text from the page and copied it here, and the copy was checked line by line against checksums taken from the page. Wording is unchanged. Icon symbols and spaces at line ends were dropped.

The page does not show everything, so these are missing from the chat file:

- What is inside collapsed steps (tool calls and their output).
- The text of pasted files, which is why they are in the folder above. Messages that were only a pasted file appear as "Pasted text.txt", with no "You said" line.
- `filings.json`, which is in `public/data/`, and one screenshot sent on 31 December.
