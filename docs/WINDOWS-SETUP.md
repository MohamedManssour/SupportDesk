# Windows setup, one step at a time

## 1. Install the tools

Install Node.js **24 LTS**, the version family used to verify this release, from [the official download page](https://nodejs.org/en/download). Select the Windows installer for your computer. The installer includes npm, the package manager.

Install [Visual Studio Code](https://code.visualstudio.com/), an editor. Node executes JavaScript; VS Code lets you edit it. They have different jobs.

Close and reopen VS Code after installing Node so the terminal can find the new program.

## 2. Open the correct folder

Right-click the ZIP, choose **Extract All**, and open the extracted `supportdesk` folder in VS Code. You should see `package.json`, `src`, `server`, `shared`, and `docs` together.

Use a normal folder such as `C:\Projects\supportdesk` if convenient. Avoid opening files directly inside the ZIP.

## 3. Check Node and install dependencies

Choose **Terminal → New Terminal** in VS Code. Run:

```powershell
node --version
npm.cmd --version
npm.cmd ci
```

The Node version should start with `v24.`. `npm ci` reads the lockfile and installs the recorded dependency versions in `node_modules`. An internet connection is needed for this first installation. Do not manually edit `node_modules`.

## 4. Start the application

```powershell
npm.cmd run dev
```

Keep the terminal open and visit http://127.0.0.1:5173 in your browser. This address refers to the computer running the command; it is not a shareable portfolio link.

The startup command runs two processes:

- React/Vite on **5173**: serves the interface and updates it when you edit UI files.
- Express on **3001**: handles the API and database.

Vite forwards requests beginning with `/api` to Express. See `vite.config.ts`.

## 5. Try the complete workflow

1. Click **New request**.
2. Use a fictional name and an `example.com` email address.
3. Enter a subject and a message of at least ten characters.
4. Submit the form and find its `SD-` reference.
5. Change its status to **In progress** and add an internal note.
6. Refresh the browser. Your changes should still be there.
7. Stop the terminal using **Ctrl+C**, start again, and check the request again.

The request survives because it lives in the database files, not just in React's memory.

## 6. Run the JavaScript lesson

Open a second VS Code terminal, leaving the app running in the first:

```powershell
npm.cmd run lesson:basics
```

Open `lessons/01-javascript.mjs`, read the comments, and try the four exercises at the bottom. It works independently of the web app.

## Common problems

If startup reports `spawn cmd.exe ENOENT`, use the [one-file startup fix](WINDOWS-STARTUP-FIX.md). With the updated launcher, you can start directly using `node .\scripts\dev.mjs`.

| Symptom                              | What to do                                                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `node` is not recognised             | Finish the Node installer, then reopen VS Code and its terminal.                                                           |
| PowerShell says `npm.ps1` cannot run | Use `npm.cmd` as shown above. No execution-policy change is needed.                                                        |
| `package.json` cannot be found       | Open the extracted `supportdesk` folder; the terminal must be in that folder.                                              |
| Port 3001 or 5173 is already in use  | Stop the previous SupportDesk terminal with Ctrl+C, then retry. Run only one copy of this project against its data folder. |
| Browser cannot reach the page        | Keep the dev command running and use the exact 127.0.0.1:5173 address.                                                     |
| Interface loads but API fails        | Check the terminal lines beginning with `api`; both server processes must remain running.                                  |
| Install fails                        | Keep the exact error text. Check your connection and Node version before changing package versions.                        |

The files under `data/supportdesk` are your local database. Do not edit them manually. For a deliberate reset, stop the app and rename `data` to a backup folder first; the next start creates fresh demo data. No automatic reset command is included.

## Optional: try the built version

Stop the development command first, then run:

```powershell
npm.cmd run build
npm.cmd start
```

Visit http://127.0.0.1:3001. Express now serves both the compiled interface and API. This still runs only on your computer.

## Version 0.2 support exercises

After startup, open the Practice library and follow the [build and interview guide](BUILD-AND-INTERVIEW-GUIDE.md). It covers the evidence worksheet, diagnostic imports, collector and three reproducible API/application cases.
