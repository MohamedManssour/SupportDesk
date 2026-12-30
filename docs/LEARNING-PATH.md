# Current starting point

Start with [the version 0.2 build and interview guide](BUILD-AND-INTERVIEW-GUIDE.md). The foundation lessons below remain useful for learning the original application.

# Build and understand SupportDesk

The product can have working features before you understand every implementation detail. Study one layer at a time and make your own changes. Advance when you can explain a step and debug a small mistake in it, rather than memorising interview answers.

| Learning step                     | Concepts                                                             | Work in the project                                              | Check your understanding                                       |
| --------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| 1. JavaScript basics              | Variables, strings, booleans, objects, arrays, functions, conditions | Run and modify `lessons/01-javascript.mjs`                       | Predict the output of a new function before running it         |
| 2. Async code and JSON            | Promises, async/await, try/catch, JSON, imports/exports              | Read `src/api.ts` and inspect a browser Network request          | Explain why await does not freeze the whole browser            |
| 3. React and TypeScript           | Components, JSX, props, state, events, types                         | Change a heading, then study the intake form                     | Explain why state updates cause the view to change             |
| 4. HTTP and Express               | Routes, methods, status codes, runtime validation                    | Read `server/app.ts` and `server/validation.ts`                  | Explain 201, 400, 404, and 409 using actual examples           |
| 5. SQL and data integrity         | Tables, keys, constraints, indexes, parameters, transactions         | Follow `createTicket`; inspect the rollback test                 | Explain why request and activity writes must succeed together  |
| 6. Testing and debugging          | Integration tests, test isolation, errors, reproducibility           | Run tests; make a small deliberate validation change             | Describe the failing check and how you fixed it                |
| 7. Authentication and permissions | Sessions, identity, authorisation, customer-private data             | Implement the next product milestone using established libraries | Show a test that rejects access to another customer's request  |
| 8. AI integration                 | Model APIs, retrieval, source references, review, evaluation         | Build the planned reply assistant                                | Demonstrate an unsupported question that is flagged for review |
| 9. Deployment and operations      | Environment variables, hosted database, logs, CI, backups            | Deploy after the access boundary and database migration work     | Explain what differs between local development and production  |
| 10. Portfolio and interviews      | Requirements, design choices, evidence, trade-offs                   | Record a short demo and a case study                             | Walk through a feature while pointing to code and tests        |

## Your first session

1. Follow the Windows setup and open the app.
2. Create a fictional request and inspect it in the Network panel.
3. Run the JavaScript practice script and do exercises A and B.
4. Change the main heading in `src/App.tsx`.
5. Explain frontend, API, and database in your own words.

## Keep a learning log

For every feature or fix, write four short notes:

- What I changed.
- Why I changed it.
- How I checked it.
- What I can now explain without help.

Use this log to prepare interview stories. Record AI assistance honestly and focus on the code you can inspect, modify, and verify yourself.

## Suggested practice changes, in order

1. Change visible text in the dashboard.
2. Add and filter a practice ticket in the standalone JavaScript lesson.
3. Change an error message and explain where it appears.
4. Add a frontend character counter to the description field.
5. Propose a new category and list every layer that must change: shared values, validation, SQL constraint, UI, and tests.
6. Add a meaningful test for a new business rule.

Do not make a schema change by editing only the frontend. Coordinating a feature across layers is part of the learning goal.
