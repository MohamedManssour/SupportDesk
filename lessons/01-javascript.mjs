// Run: npm run lesson:basics
// This small practice program does not read or change your application's database.

// 1. A variable gives a value a name. A string is text inside quotes.
const projectName = 'SupportDesk';
let completedExercises = 0;
console.log('Project:', projectName);

// 2. An object groups related values. Each value has a property name.
const ticket = {
  subject: 'Can I change my appointment?',
  status: 'open',
  priority: 'normal',
};
console.log('Subject:', ticket.subject);

// 3. A function accepts input and returns a result.
function describeTicket(request) {
  return request.subject + ' — ' + request.status;
}
console.log('Description:', describeTicket(ticket));

// 4. A condition chooses what happens. === compares without changing a value.
if (ticket.status === 'open') {
  console.log('This request still needs attention.');
}

// 5. An array is an ordered collection. filter keeps matching items.
const requests = [
  ticket,
  { subject: 'Please send my receipt', status: 'resolved', priority: 'low' },
  { subject: 'My confirmation link failed', status: 'open', priority: 'high' },
];
const openRequests = requests.filter(function (request) {
  return request.status === 'open';
});
console.log('Open requests:', openRequests.length);

// 6. map makes a new array by transforming each item.
// The arrow function below is a shorter way to write a simple function.
const subjects = openRequests.map((request) => request.subject);
console.log('Open subjects:', subjects);

// 7. JSON is a text representation of data used in our HTTP API.
const json = JSON.stringify(ticket);
console.log('As JSON text:', json);
console.log('Back to an object:', JSON.parse(json));

// 8. A Promise represents a result available later. await waits inside an async function.
// This is a tiny simulation, not a real API call.
async function loadPracticeTicket() {
  const result = await Promise.resolve(ticket);
  return result;
}
console.log('Async result:', await loadPracticeTicket());

completedExercises = completedExercises + 1;
console.log('Practice run complete:', completedExercises);

// TRY THESE YOURSELF:
// A. Change the first subject and predict which output lines will change.
// B. Add a fourth request to the array. Make it open. Predict the open count.
// C. Write isHighPriority(request), returning true or false.
// D. Use filter to make a new array containing only high-priority requests.
// Explain your changes aloud before checking the output.
