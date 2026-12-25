// Imports React hooks for component state and side effects
import { useState, useEffect } from 'react'
import './App.css'

// Main component containing the application state, logic and interface
function App() {
  // Stores the server message, form inputs and selected analysis
  const [message, setMessage] = useState('Loading...')
  const [title, setTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [importance, setImportance] = useState(2)
  const [result, setResult] = useState(null)
  // Loads saved academic tasks
  const [tasks, setTasks] = useState(() => {
  try {
    const savedTasks = localStorage.getItem('studyflowTasks')
    return savedTasks ? JSON.parse(savedTasks) : []
  } catch {
    return []
  }
})
  // Tracks which existing task is being edited, if any
  const [editingId, setEditingId] = useState(null)
  // Study time and daily availability
  const [estimatedHours, setEstimatedHours] = useState('')
  const [dailyHours, setDailyHours] = useState('')

  // Saves academic tasks when the task list changes
  useEffect(() => {
  localStorage.setItem('studyflowTasks', JSON.stringify(tasks))
}, [tasks])

  // Requests the server welcome message when the component mounts
  useEffect(() => {
    fetch('/api/hello')
      .then(response => {
        if (!response.ok) {
          throw new Error('Server request failed')
        }
        return response.json()
      })
      .then(data => setMessage(data.message))
      .catch(() => setMessage('Unable to connect to the server'))
  }, [])

  // Calculates the number of days until the deadline
function calculateDays(date) {
  const today = new Date()

  // Uses calendar dates in UTC to avoid time-of-day and daylight-saving differences
  const currentDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  )

  // Converts the selected date into a UTC timestamp
  const [year, month, day] = date.split('-').map(Number)

  const deadlineDay = Date.UTC(year, month - 1, day)

  // Converts the timestamp difference from milliseconds to days
  return Math.round(
    (deadlineDay - currentDay) / 86400000
  )
}
  // Sends task information to the server for priority analysis
async function analyseTask(event) {
  // Prevents normal form submission from reloading the page
  event.preventDefault()
  const remainingDays = calculateDays(deadline)

// Rejects invalid or past deadlines and dates beyond one year
if (
  !Number.isInteger(remainingDays) ||
  remainingDays < 0 ||
  remainingDays > 365
) {
  alert('Please select a deadline within the next 365 days')
  return
}

  // Sends the task data as JSON to the Express analysis endpoint
  try {
    const response = await fetch('/api/analyse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: title,
        days: remainingDays,
        importance: importance,
        estimatedHours: Number(estimatedHours),
        dailyHours: Number(dailyHours),
        completedHours: tasks.find(
          task => task.id === editingId
        )?.completedHours ?? 0
      })
    })

    // Checks whether the server successfully processed the request
    if (!response.ok) {
      throw new Error('Analysis failed')
    }

    // Reads the calculated analysis from the server response
    const data = await response.json()

// Creates or updates an academic task
  const task = {
  ...data,
  id: editingId ?? crypto.randomUUID(),
  deadline: deadline,
  days: remainingDays,
  importance: importance,
  estimatedHours: Number(estimatedHours),
  dailyHours: Number(dailyHours),
  completedHours: tasks.find(
    item => item.id === editingId
  )?.completedHours ?? 0
}

// Shows the latest analysis and updates the local task list
setResult(task)

if (editingId !== null) {
  setTasks(previousTasks =>
    previousTasks.map(item =>
      item.id === editingId ? task : item
    )
  )
} else {
  setTasks(previousTasks => [...previousTasks, task])
}

// Clears the form after a successful create or update
resetForm()
  } catch (error) {
    setResult(null)
    alert('Unable to analyse the task')
  }
}

// Resets the task form
function resetForm() {
  setTitle('')
  setDeadline('')  
  setImportance(2)
  setEstimatedHours('')
  setDailyHours('')
  setEditingId(null)
}

// Removes a task
function deleteTask(id) {
  setTasks(previousTasks =>
    previousTasks.filter(task => task.id !== id)
  )

  // Clears the selected analysis if its task has been deleted
  if (result?.id === id) {
    setResult(null)
  }

  // Cancels editing if the task being edited has been deleted
  if (editingId === id) {
    resetForm()
  }
}

// Loads a task into the form for editing
function editTask(task) {
  setEditingId(task.id)
  setTitle(task.title)
  setDeadline(task.deadline ?? '')
  setImportance(task.importance)
  setEstimatedHours(task.estimatedHours)
  setDailyHours(task.dailyHours)
}

// Recalculates the study plan when progress changes
async function updateProgress(id, hours) {
  const task = tasks.find(item => item.id === id)

  if (!task) return

  // Updates completed study time without allowing a negative total
  const completedHours = Math.max(
    0,
    (task.completedHours ?? 0) + hours
  )

  // Requests a new risk assessment and study plan from the backend
  try {
    const response = await fetch('/api/analyse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: task.title,
        days: task.deadline
        ? calculateDays(task.deadline)
        : task.days,
        importance: task.importance,
        estimatedHours: task.estimatedHours,
        dailyHours: task.dailyHours,
        completedHours: completedHours
      })
    })

    if (!response.ok) {
      throw new Error('Progress update failed')
    }

    const data = await response.json()

    // Combines the original task details with the new server analysis
    const updatedTask = {
      ...task,
      ...data
    }

    // Replaces only the task whose progress has changed
    setTasks(previousTasks =>
      previousTasks.map(item =>
        item.id === id ? updatedTask : item
      )
    )

    // Refreshes the visible analysis if it belongs to the updated task
    setResult(previousResult =>
      previousResult?.id === id
        ? updatedTask
        : previousResult
    )

  } catch (error) {
    alert('Unable to update study progress')
  }
}

// Calculates the task completion percentage
function calculateProgress(task) {
  // Caps the displayed progress at 100 percent
  return Math.min(
    100,
    Math.round(
      ((task.completedHours ?? 0) / task.estimatedHours) * 100
    )
  )
}

// Calculates academic dashboard statistics
const totalTasks = tasks.length

// Counts both at-risk and overdue tasks in the risk dashboard
const atRiskTasks = tasks.filter(
  task =>
    task.deadlineStatus === 'At Risk' ||
    task.deadlineStatus === 'Overdue'
).length

const onTrackTasks = tasks.filter(
  task => task.deadlineStatus === 'On Track'
).length

const completedTasks = tasks.filter(
  task => task.deadlineStatus === 'Completed'
).length
  return (
    <main>
    {/* Application header */}
    <header className="app-header">
      <span className="app-label">ACADEMIC PRODUCTIVITY</span>
      <h1>StudyFlow</h1>
      <p>{message}</p>
      </header>
      {/* Displays the academic dashboard statistics */}
<section className="dashboard">
  <h2>Academic Overview</h2>

  <div className="dashboard-stats">
    <div className="stat-card">
      <h3>Total Tasks</h3>
      <p>{totalTasks}</p>
    </div>

    <div className="stat-card">
      <h3>At Risk</h3>
      <p>{atRiskTasks}</p>
    </div>

    <div className="stat-card">
      <h3>On Track</h3>
      <p>{onTrackTasks}</p>
    </div>

    <div className="stat-card">
      <h3>Completed</h3>
      <p>{completedTasks}</p>
    </div>
  </div>
</section>
      {/* Task form for creating or editing an academic task */}
      <form onSubmit={analyseTask}>
  <h2>{editingId !== null ? 'Edit Task' : 'Add a New Task'}</h2>

  <div>
    <label htmlFor="title">Task Name</label>
    <input
      id="title"
      type="text"
      value={title}
      onChange={e => setTitle(e.target.value)}
      placeholder="Enter your task"
      required
    />
  </div>

  <div>
  <label htmlFor="deadline">Deadline Date</label>
  <input
    id="deadline"
    type="date"
    value={deadline}
    onChange={e => setDeadline(e.target.value)}
    required
  />
</div>

  <div>
    <label htmlFor="importance">Importance</label>
    <select
      id="importance"
      value={importance}
      onChange={e => setImportance(Number(e.target.value))}
    >
      <option value={1}>Low</option>
      <option value={2}>Medium</option>
      <option value={3}>High</option>
    </select>
  </div>

  <div>
  <label htmlFor="estimatedHours">Estimated Study Hours</label>
  <input
    id="estimatedHours"
    type="number"
    min="0.5"
    step="0.5"
    value={estimatedHours}
    onChange={e => setEstimatedHours(e.target.value)}
    required
  />
</div>

<div>
  <label htmlFor="dailyHours">Available Hours Per Day</label>
  <input
    id="dailyHours"
    type="number"
    min="0.5"
    max="24"
    step="0.5"
    value={dailyHours}
    onChange={e => setDailyHours(e.target.value)}
    required
  />
</div>

  {/* Changes the submit label depending on whether a task is being edited */}
  <button type="submit">
  {editingId !== null ? 'Update Task' : 'Analyse Task'}
</button>

{/* Shows a cancellation option only in edit mode */}
{editingId !== null && (
  <button type="button" onClick={resetForm}>
    Cancel Edit
  </button>
)}
  </form>

  {/* Displays the study analysis returned by the server */}
{result && (
  <section className="analysis-result">
    <h2>Study Analysis</h2>
    <h3>{result.title}</h3>

    <p>Priority: {result.priority}</p>
    <p>Priority Score: {result.score}/6</p>
    <p>Available Hours: {result.availableHours}h</p>
    <p>Missing Hours: {result.missingHours}h</p>
    <p>
      Required Daily Hours: {
        result.studyPlan.length === 0
        ? 'Not applicable'
        : `${result.requiredDailyHours.toFixed(2)}h`
  }
</p>
    <p>Deadline Status: {result.deadlineStatus}</p>

    <h3>Smart Alert</h3>
    <p>{result.studyAlert}</p>

    <h3>Recommendation</h3>
    <p>{result.recommendation}</p>
    <h3>Recommended Study Plan</h3>

{/* Renders each daily study session returned by the server */}
<ul>
    {result.studyPlan.map((session) => (
        <li key={session.day}>
            Day {session.day}: {session.studyHours.toFixed(2)} hours
        </li>
    ))}
</ul>
  </section>
)}

{/* Displays all academic tasks */}
<section className="task-list">
  <h2>My Academic Tasks</h2>
  <p>Total Tasks: {tasks.length}</p>

  {/* Creates a task card for every item in the task list */}
  {tasks.map(task => (
    <article key={task.id} className="task-card">
      <h3>{task.title}</h3>
      <p>Deadline: {task.deadline ?? 'Not set'}</p>

<p>
  Days Remaining: {
    task.deadline
      ? Math.max(0, calculateDays(task.deadline))
      : task.days
  }
</p>
      <p>
  Priority: <span className={`priority-badge ${task.priority.toLowerCase()}`}>
    {task.priority}
  </span>
</p>

<p>
  Deadline Status: <span className={`status-badge ${task.deadlineStatus.toLowerCase().replaceAll(' ', '-')}`}>
    {task.deadlineStatus}
  </span>
</p>
      <p>Estimated Study Hours: {task.estimatedHours}h</p>
      {/* Displays completed study hours and a progress bar */}
      <div className="task-progress">
  <p>
    Completed Hours: {task.completedHours ?? 0}h
    / {task.estimatedHours}h
  </p>

  {/* Provides a labelled native progress element for accessibility */}
  <progress
    value={calculateProgress(task)}
    max="100"
    aria-label={`Study progress for ${task.title}`}
  />

  <p>Progress: {calculateProgress(task)}%</p>

  {/* Controls for adding or removing completed study time */}
  <button
    type="button"
    onClick={() => updateProgress(task.id, 0.5)}
  >
    + 30 min
  </button>

  <button
    type="button"
    onClick={() => updateProgress(task.id, 1)}
  >
    + 1 hour
  </button>

  <button
    type="button"
    onClick={() => updateProgress(task.id, -0.5)}
  >
    - 30 min
  </button>
</div>
      {/* Task actions: view analysis, edit details or remove the task */}
      <div className="task-actions">
      <button type="button" onClick={() => setResult(task)}>
      View Plan
      </button>

      <button type="button" onClick={() => editTask(task)}>
      Edit
      </button>

      <button type="button" onClick={() => deleteTask(task.id)}>
      Delete
      </button>
</div>
    </article>
  ))}
</section>
{/* Displays academic deadlines in chronological order */}
<section className="academic-calendar">
  <h2>Academic Calendar</h2>

  {tasks.filter(task => task.deadline).length === 0 && (
    <p>No academic deadlines scheduled yet.</p>
  )}

  {/* Filters dated tasks and displays them in chronological order */}
  {tasks
    .filter(task => task.deadline)
    .sort((a, b) =>
      a.deadline.localeCompare(b.deadline)
    )
    .map(task => (
      <article
        key={task.id}
        className="calendar-event"
      >
        <h3>{task.title}</h3>
        <p>Deadline: {task.deadline}</p>
        <p>Priority: {task.priority}</p>
        <p>Status: {task.deadlineStatus}</p>

        <button
          type="button"
          onClick={() => setResult(task)}
        >
          View Study Plan
        </button>
      </article>
    ))}
</section>
    </main>
  )
}

export default App