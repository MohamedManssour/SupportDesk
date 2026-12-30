# SupportDesk — Lesson 1: understand one complete request

**Your starting point:** Windows, new to JavaScript.  
**Current milestone:** a working local customer-request application.  
**Your goal today:** run it, make one small code change, and explain where a submitted request goes.

You do not need to understand every file today. The project is organised so we can study one layer at a time. Authentication, AI, and public deployment are future milestones; this release does not claim to implement them.

## 1. Get it running

Install Node.js **24 LTS** from [the official Node download page](https://nodejs.org/en/download) and [Visual Studio Code](https://code.visualstudio.com/). Extract the project ZIP. In VS Code, open the `supportdesk` folder that contains `package.json`.

Open **Terminal → New Terminal** and run each command separately:

```powershell
node --version
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:5173. Keep the terminal running. `127.0.0.1` means your own computer; it is not a public portfolio address. `npm.cmd` is the Windows command form, so you do not need to change PowerShell's script policy.

Create a fictional request, change its status, and add a note. Refresh the browser. Stop the app with Ctrl+C, start it again, and confirm the request remains.

## 2. Understand the three layers

| Layer       | What it does here                                              | Main files                                                      |
| ----------- | -------------------------------------------------------------- | --------------------------------------------------------------- |
| Frontend    | Displays the form and dashboard; responds to clicks and typing | `src/App.tsx`, `src/NewTicketDialog.tsx`, `src/TicketPanel.tsx` |
| Backend/API | Receives HTTP requests, validates input, and coordinates work  | `server/app.ts`, `server/validation.ts`, `server/tickets.ts`    |
| Database    | Stores the actual requests and activity records                | `server/schema.sql`, with startup in `server/database.ts`       |

React is the interface library. Node runs JavaScript outside the browser. Express is the backend library that maps HTTP requests to functions. PostgreSQL stores structured records.

This first version uses **PGlite**, an embedded PostgreSQL engine running inside Node and saving to `data/supportdesk`. This keeps the Windows setup small. A separately hosted PostgreSQL server is planned before deployment for business use.

## 3. Learn the smallest useful JavaScript vocabulary

Open `lessons/01-javascript.mjs` and run:

```powershell
npm.cmd run lesson:basics
```

Start with this example:

```javascript
const ticket = {
  subject: 'Can I change my appointment?',
  status: 'open',
};

function describeTicket(request) {
  return request.subject + ' — ' + request.status;
}

console.log(describeTicket(ticket));
```

Read it like this:

- `const` creates a named binding that cannot be reassigned. The object it refers to can still have changeable properties; `const` does not freeze an object.
- `ticket` is our chosen variable name.
- `{ ... }` creates an **object**, grouping values under property names.
- `subject` and `status` are properties. Text inside quotes is a **string**.
- `ticket.subject` reads one property.
- A **function** is a reusable operation. `request` is the input parameter; `return` gives back the result.
- `describeTicket(ticket)` calls the function using our ticket as its input.
- `console.log` prints the result. It does not save anything to the database.

An **array** holds multiple items. We use `map` to turn requests into interface elements and `filter` to keep matching items in the practice lesson. The application's actual search runs in SQL on the server.

TypeScript adds checks about expected data shapes to JavaScript. A `Ticket` interface tells the editor and compiler which properties a ticket should have. Those types disappear when the code runs, which is why the server also validates real incoming data.

## 4. Follow one submission through the actual code

Open these files in the order shown. Search for the function name rather than trying to read the entire file.

### A. The form collects values

In `src/NewTicketDialog.tsx`, find `submit`:

```typescript
event.preventDefault();
const form = new FormData(event.currentTarget);
```

`event` describes the form submission. `preventDefault()` prevents the browser's ordinary full-page form navigation. `FormData` reads the named inputs in our form. We collect the values into an object and call `api.create(...)`.

### B. The browser sends an HTTP request

In `src/api.ts`, find `create`:

```typescript
return request<TicketDetail>('/api/tickets', {
  method: 'POST',
  body: JSON.stringify(input),
});
```

- `POST` means we are asking the server to create something.
- `/api/tickets` is the route, or address, for this operation.
- `JSON.stringify(input)` converts the JavaScript object into JSON text for transport.
- `request<TicketDetail>` says what response shape our TypeScript code expects. It does not prove the response is correct at runtime.
- Inside the helper, `fetch` performs the network request.
- `await` pauses that async function while the result is pending. It does not freeze the entire browser.

During development, Vite forwards `/api` requests from port 5173 to Express on port 3001. This is configured in `vite.config.ts`.

### C. The server checks what arrived

In `server/app.ts`, find `app.post('/api/tickets', ...)`:

```typescript
const input = newTicketSchema.parse(req.body);
const detail = await createTicket(db, input);
res.status(201).location(`/api/tickets/${detail.ticket.id}`).json(detail);
```

`req` is the request received by Express. `res` builds the response. Validation happens before saving. A successful creation returns HTTP **201** and the saved request as JSON. Invalid input returns **400**.

In `server/validation.ts`, inspect the name, email, subject, and description rules. Browser form validation helps the user, but someone can call an API without using the form. The backend therefore checks the data again.

### D. The database saves two related records

In `server/tickets.ts`, find `createTicket`. It uses a transaction to:

1. Insert the request into `tickets`.
2. Insert its initial activity into `ticket_events`.

If the second write fails, the first is rolled back. This is **atomicity**: the related writes succeed together or fail together. The tests deliberately cause the second write to fail and verify that no partial ticket remains.

SQL placeholders such as `$1` and `$2` keep input values separate from SQL instructions. The API does not build SQL by inserting customer text directly into a query string.

### E. The browser updates its display

Back in `src/App.tsx`, find `created`. It closes the form, selects the saved request, and refreshes the list.

React **state** holds the current interface values. Calling a setter such as `setSelectedId(...)` tells React to render using the new value. The database remains the persistent source of truth. State and database storage are different things.

## 5. See the network request yourself

In Chrome or Edge, open developer tools with **F12** or **Ctrl+Shift+I**, then choose **Network** and the Fetch/XHR filter. Submit a fictional request and select the `POST /api/tickets` entry.

Look for:

- **Request payload:** the JSON sent by the browser.
- **Status code:** 201 when creation succeeds.
- **Response:** the saved ticket, reference number, version, and initial activity.

This is a useful debugging skill: it shows whether the browser sent the right values and what the server actually returned.

## 6. Make one small change yourself

In `src/App.tsx`, find:

```tsx
<h1>Every request, in view.</h1>
```

Change the words to something you choose and save. The browser should update automatically. Explain why this changes the interface without changing the database.

Next, try exercises A and B in `lessons/01-javascript.mjs`. Predict the output before running the script again. Keep notes on what you expected and what happened.

## 7. Explain it in your own words

Try answering these before reading the interview-practice document:

1. What does the frontend do, and what does the backend do?
2. Why is server validation needed when the form already checks fields?
3. Why does a request survive a browser refresh?
4. What does the server do if saving the activity record fails?
5. What is the difference between TypeScript checking code and Zod checking input?

A starter explanation is:

> The React interface sends customer details as JSON to an Express API. The API validates the input, saves the request and its activity in a PostgreSQL transaction, and returns the result. React then updates the dashboard. The data survives a refresh because it is stored in the database rather than only in the browser's state.

Practise explaining that while pointing to the relevant functions. Understanding and demonstrating it is more useful than memorising the paragraph.

## What comes next

The next learning step is JavaScript objects, functions, arrays, and async code, using the included practice file. Then we will study React state and the form in more detail. The next product milestone adds authentication and customer/staff permissions. AI reply drafting follows once that access boundary works.

You can describe this on your portfolio as **SupportDesk — in development**. At this stage, describe the full-stack ticket workflow, validation, persistence, and tests. AI, authentication, public hosting, customer adoption, and business impact remain unimplemented or unmeasured.

## References

- [React: Quick Start](https://react.dev/learn)
- [MDN: JavaScript guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide)
- [MDN: Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
- [Express: error handling](https://expressjs.com/en/guide/error-handling/)
- [PGlite: getting started](https://pglite.dev/docs/)
