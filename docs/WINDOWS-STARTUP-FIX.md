# Fix: spawn cmd.exe ENOENT

The original development launcher ran both server commands through a shell. On the reported Windows setup, that shell could not be found, so neither server started.

Version 0.1.1 launches the installed Node executable directly, with separate argument lists and no shell. It also resolves paths from the launcher file, so spaces in folder names do not need manual quoting inside the code.

## Apply the one-file fix to an existing installation

1. Stop the existing terminal command with **Ctrl+C**.
2. Replace `scripts/dev.mjs` in your existing SupportDesk folder with the supplied replacement. Keep the name exactly `dev.mjs`.
3. From the project folder in VS Code's PowerShell terminal, run:

```powershell
node .\scripts\dev.mjs
```

4. Wait for the Vite and SupportDesk API startup messages, then open http://127.0.0.1:5173.

The replacement uses the dependencies you already installed. Copying this one file does not require reinstalling them, replacing other source files, or changing your database. The direct Node command also avoids npm's outer script shell. The usual `npm.cmd run dev` remains available when npm can locate its shell.

If you are starting from the updated complete ZIP instead, extract it into a new folder, run `npm.cmd ci`, then start with the direct Node command above. Existing requests stay in the `data` folder of the old installation; the one-file approach preserves them in place.

## Understand the error and the fix

- **spawn** means start another program as a child process.
- **cmd.exe** is the Windows command interpreter the old launcher tried to start.
- **ENOENT** indicates that a required executable or path could not be found. The reported error names `cmd.exe`; it does not establish whether PATH, ComSpec, or another machine setting caused the lookup failure.
- **process.execPath** gives the full path to the currently running Node executable.
- **shell: false** tells Node to start that executable directly and pass the supplied arguments to it.

The launcher starts an API process and a Vite process. If one stops, it stops the other. On Windows, cleanup uses the absolute path to the system `taskkill.exe` utility to include the API watcher's child process.

Regression checks use real child processes with nonexistent PATH/shell values and a project folder containing spaces. These checks are run on Linux here; native Windows confirmation is still needed. The workflow configuration now includes Windows for future GitHub Actions runs.

Reference: [Node.js 24 child-process documentation](https://r2.nodejs.org/docs/latest-v24.x/api/child_process.html).
