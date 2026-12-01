# Kero

Find your [Kero](https://github.com/egoist/kero) sessions without switching apps. Search by project, branch, or agent, then press **Return** to open a session in Kero.

## Getting Started

Install and open [Kero](https://github.com/egoist/kero/releases), then launch **Search Kero Sessions** in Raycast. Kero is detected automatically—no configuration is normally needed.

Requires macOS and Raycast. This extension works with local Kero sessions only, not remote hosts.

## Search Kero Sessions

Type a project, session name, directory, Git branch, or agent to find the terminal you need. Results are grouped by project, with one result per pane. Select a result and press **↵** to open it in Kero.

Use the status filter to narrow the list to **Working**, **Waiting**, **Error**, **Idle**, or **Exited** panes. **Needs Attention** combines Waiting and Error. Press **⌘⇧F** to switch to Needs Attention, or press it again to return to **All Statuses**, without clearing your search. This action is also available in **⌘K**, even when there are no matches. Status comes from Kero—an **Idle** pane may still contain a running server and does not necessarily mean a task has finished.

The list refreshes automatically while open. Press **⌘K** for more actions, including copying a working directory or session/pane ID, or **⌘R** to refresh manually.

## New Kero Session

Start a shell session without leaving Raycast. Launch **New Kero Session**, or press **⌘N** from the session search.

1. Select an existing Kero project.
2. Optionally choose a different working directory and give the session a name.
3. Choose **Create and Open** to open the new session in Kero.

The session uses Kero's configured shell. For custom commands, browser panes, or worktree creation, use Kero directly.

## Troubleshooting

- **Kero isn't found or isn't reachable:** Make sure Kero is installed and open, then refresh. If detection still fails, choose **Kero → Install Command Line Tool…** in Kero's menu bar. For a custom installation, set **Kero CLI Path** in the extension preferences to an absolute executable path or a path starting with `~/`. Leave it empty for automatic detection; correct or clear an invalid override.
- **No sessions or projects appear:** Clear the search and select **All Statuses**. To create a session, first add a project in Kero, then refresh the project list in Raycast.
- **A new session doesn't open:** If creation succeeded, use **Open Created Session** to retry opening it. If creation could not be confirmed, check **Search Kero Sessions** before trying again—the session may already exist.

## Privacy

The extension uses Kero's local CLI to read project and pane metadata, open panes, and create sessions when requested. It does not read terminal screen contents, send keystrokes, close sessions, or automatically upload session metadata.

Choosing **Report Error** opens a GitHub issue form with error details. Review any paths or identifiers before submitting.

## Credits

For artwork sources and licenses, see [Third-party notices](THIRD_PARTY_NOTICES.md).
