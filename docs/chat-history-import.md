# Read imported conversations on this device

Octos can open an extracted ChatGPT conversations JSON file as a read-only
collection in the sidebar’s session search. Search covers the title and visible
messages, including older replies. Opening a result shows its transcript in a
reader. It does not open an Octos session, start a turn, grant tools, or add
anything to a model’s context.

## Sources and scope

The first reader accepts the ChatGPT conversation array with a mapping of nodes,
parent links and a current node. Choose the JSON file inside the export, not the
ZIP or HTML viewer. Follow the current node back to the root, then read the
active branch in order. Show visible user and assistant text only. Omit
alternate branches, system, developer and tool messages, hidden messages,
reasoning and tool invocations. Show a placeholder for attachment or image parts
without fetching or rendering them. Unknown or incomplete conversation
structures are skipped and reported. Repeated conversation IDs appear once. A
new selection replaces the open collection.
[OpenAI export instructions](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)

Claude also exports conversations. Its archive requires a separate reader for
its conversation and content-block schema. This release handles the ChatGPT
format only and rejects other file structures. Original uploaded files are
outside the scope of the text reader.
[Claude export instructions](https://support.claude.com/en/articles/9450526-export-your-claude-data)

## Storage and permissions

The user’s export remains the source. A browser worker reads the chosen file
locally. The search index and rendered messages live in memory. Links, embedded
markup and file references are inert text. No import bytes, archive IDs or
selected messages go to Core, a model, analytics or a remote service.

When the browser supports saving a read-only file handle, IndexedDB stores only
that selection under the current endpoint and authenticated profile. On
reopening search, read the current file if permission still exists or offer to
reopen it. Clearing the selection forgets the handle without changing the file.
Browsers supporting only the standard file picker require selection again after
a reload. The UI explains this at selection time. An invalid replacement leaves
the current collection available. The reader accepts one file up to 64 MiB,
including a single numbered JSON part with the same shape.
[Browser file-handle permissions and persistence](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)

This keeps Octos session history and its authority in Core. Supporting resumable
imported conversations or syncing them across devices would require a separate
protocol and an explicit change to the local-only product contract.
