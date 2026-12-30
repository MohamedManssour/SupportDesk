import type { NewTicket } from './tickets.js';

// These are exercises, not claims that an incident happened or was resolved.
export const practiceCases = [
  {
    id: 'KB-01',
    title: 'A ticket form rejects an email address',
    environment: 'SupportDesk / local API',
    symptom: 'A fictional employee cannot submit a request because their email address is invalid.',
    steps: [
      'Create a request with the email alex-at-example.com. The browser may reject it before the API is called.',
      'Run npm.cmd run practice:api to test the server directly, independently of browser validation.',
      'Compare the HTTP 400 validation response with the HTTP 201 response for alex@example.com.',
      'Record which layer rejected the input. Retest with the corrected address and confirm exactly one request was created.',
    ],
    escalation:
      'Escalate if a valid address is rejected. Include the endpoint, response code and a fictional reproducible example.',
    userUpdate:
      'The address format prevented submission. I corrected the test address and verified that the request was saved.',
  },
  {
    id: 'KB-02',
    title: 'An older ticket edit returns a conflict',
    environment: 'SupportDesk / two browser tabs',
    symptom: 'A fictional technician sees a conflict after another tab updates the same ticket.',
    steps: [
      'Open the same ticket in two tabs. Do not refresh the second tab yet.',
      'Change the priority in the first tab, then change the status in the second tab.',
      'Inspect the second PATCH request in browser Network tools: expect HTTP 409 VERSION_CONFLICT.',
      'Review the refreshed data before retrying. Confirm that the first change survived. A worksheet draft is retained on a conflict; review the saved worksheet before replacing the draft.',
    ],
    escalation:
      'Escalate if the older edit succeeds and overwrites newer data. Provide both versions and request timestamps.',
    userUpdate:
      'Another update arrived first. I refreshed the ticket and reviewed the current information before applying the next change.',
  },
  {
    id: 'KB-03',
    title: 'The workspace cannot reach its API',
    environment: 'SupportDesk / local processes',
    symptom: 'The workspace is visible, but refreshing requests produces a connection error.',
    steps: [
      'Stop the combined launcher with Ctrl+C. Start npm.cmd run dev:client in one terminal and npm.cmd run dev:server in another.',
      'Open the UI, then stop only the API terminal with Ctrl+C. Click Refresh requests. Capture the error and failed Network request.',
      'Check http://127.0.0.1:3001/api/health directly. A failure here narrows the problem to the API process or its local connection.',
      'Restart npm.cmd run dev:server. Confirm health returns status ok, retry the UI and verify that the previous requests remain.',
    ],
    escalation:
      'If the API will not start, retain the startup error and port information. Do not randomly disable the firewall or delete the database.',
    userUpdate:
      'The local API process had stopped. I restarted it and confirmed both the health check and request list work again.',
  },
  {
    id: 'KB-04',
    title: 'A Windows device may have low disk space',
    environment: 'Windows / read-only observation',
    symptom:
      'A fictional user reports installation failures and possible low disk space. The sample report is simulated.',
    steps: [
      'Import samples/diagnostic-demo.json to learn how to read a warning. It deliberately reports simulated low disk space.',
      'On your own Windows computer, run toolkit/Collect-SupportDiagnostics.ps1 with a fictional device alias.',
      'Compare the system-drive free percentage with Settings or File Explorer. The 15% threshold is a lab heuristic, not proof of a fault.',
      'Record actual values. Do not fill the disk to force an error. Propose a reversible, user-approved action and retest only if a real change was authorized.',
    ],
    escalation:
      'Escalate unexplained rapid disk growth, failed updates, or cleanup affecting business data. A warning alone does not establish root cause.',
    userUpdate:
      'I checked available storage and recorded the result. Any cleanup needs a review of what can safely be removed.',
  },
  {
    id: 'KB-05',
    title: 'A name lookup or HTTPS connection fails',
    environment: 'Windows / DNS and TCP checks',
    symptom: 'A fictional user says a website is unavailable. The cause has not been established.',
    steps: [
      'Run the Windows collector with its default example.com target. Compare the separate DNS and TCP 443 results.',
      'For a controlled failure, use -TargetHost no-such-host.invalid. The .invalid suffix is reserved for names that should not resolve.',
      'Compare against example.com. A DNS failure differs from a resolved name whose TCP connection fails. A successful TCP check still does not prove the application works.',
      'Record the target, time and result. Return to the known-good target and retest. Do not change adapter DNS or firewall settings for this exercise.',
    ],
    escalation:
      'If several devices or sites are affected, include scope, name-resolution evidence, connection result and any proxy/VPN context.',
    userUpdate:
      'I separated the name lookup from the connection test. The evidence narrows the next checks; it does not yet prove a network-wide outage.',
  },
  {
    id: 'KB-06',
    title: 'Printing needs service and event evidence',
    environment: 'Windows / read-only service check',
    symptom:
      'A fictional user cannot print. The collector can check the spooler state, but cannot prove a printer works.',
    steps: [
      'Read the Print Spooler result and recent System-event metadata in the Windows report.',
      'Compare with Get-Service -Name Spooler. A running service does not rule out driver, queue, device or network problems.',
      'Use the simulated fixture to practice an unavailable-event-log case. Do not stop a working service just to manufacture an incident.',
      'Document what is known and what still needs checking. A real fix requires a test print; if you have no printer, leave verification as Not tested.',
    ],
    escalation:
      'Escalate with printer scope, queue state, service status and event time/ID if available. Do not restart shared services without approval.',
    userUpdate:
      'I checked the local service and available event evidence. A test print is still needed before I can confirm resolution.',
  },
] as const;

export function practiceTicket(index: number): NewTicket {
  const item = practiceCases[index];
  return {
    customerName: 'Alex Morgan (fictional)',
    customerEmail: 'alex@example.com',
    subject: `[Practice ${item.id}] ${item.title}`,
    description: `${item.symptom}\n\nPractice scenario only. Investigate and record your own observations before marking it verified.`,
    category: 'technical',
  };
}
