import express from 'express';

// Creates the Express server and defines its port
const server = express();
const PORT = 3000;

// Enables the server to receive JSON data from the client
server.use(express.json());

// GET endpoint used to verify client-server communication
server.get('/api/hello', (req, res) => {
    res.json({
        message: 'Welcome to StudyFlow - Your Smart Academic Planner!'
    });
});

// POST endpoint responsible for analysing academic tasks
server.post('/api/analyse', (req, res) => {

    // Extracts task information from the request body
    const {
        title,
        days,
        importance,
        estimatedHours,
        dailyHours,
        completedHours = 0
    } = req.body;

    // Validates the task information received from the client
    if (
        typeof title !== 'string' ||
        title.trim() === '' ||
        !Number.isInteger(days) ||
        days > 365 ||
        ![1, 2, 3].includes(importance) ||
        !Number.isFinite(estimatedHours) ||
        estimatedHours <= 0 ||
        !Number.isFinite(dailyHours) ||
        dailyHours <= 0 ||
        dailyHours > 24 ||
        !Number.isFinite(completedHours) ||
        completedHours < 0
    ) {
        // Returns HTTP 400 when the submitted data is invalid
        return res.status(400).json({
            message: 'Please provide valid task information.'
        });
    }

    // Assigns a deadline score based on task urgency
    let deadlineScore = 1;

    if (days <= 2) {
        deadlineScore = 3;
    } else if (days <= 7) {
        deadlineScore = 2;
    }

    // Combines deadline urgency and task importance
    const score = deadlineScore + importance;

    // Calculates the remaining academic workload
    const remainingHours = Math.max(
        0, estimatedHours - completedHours
    );

    // Prevents overdue deadlines from producing negative study time
    const availableDays = Math.max(0, days);

    // Calculates total available study hours
    const availableHours = availableDays * dailyHours;

    // Identifies the difference between workload and availability
    const missingHours = Math.max(
        0, remainingHours - availableHours
    );

    // Calculates the daily study requirement and avoids division by zero
    const requiredDailyHours = availableDays > 0
        ? remainingHours / availableDays
        : 0;

    // Generates a daily study plan based on the remaining workload
    const studyPlan = [];

    for (let day = 1; day <= availableDays; day++) {
        studyPlan.push({
            day: day,
            studyHours: requiredDailyHours
        });
    }

    // Sets the default deadline status and study alert
    let deadlineStatus = 'On Track';
    let studyAlert =
        'You have enough study time to meet your deadline.';

    // Evaluates task completion, overdue deadlines and workload risks
    if (remainingHours === 0) {
        deadlineStatus = 'Completed';
        studyAlert = 'You have reached your study goal.';
    } else if (days < 0) {
        deadlineStatus = 'Overdue';
        studyAlert = 'Your academic deadline has passed.';
    } else if (days === 0) {
        deadlineStatus = 'At Risk';
        studyAlert = 'Your academic deadline is today.';
    } else if (missingHours > 0) {
        deadlineStatus = 'At Risk';
        studyAlert = `You need ${missingHours} additional study hours to meet your deadline.`;
    }

    // Sets the default priority and recommendation
    let priority = 'Low';
    let recommendation =
        'Complete this task after more urgent tasks.';

    // Determines priority and recommendation using the calculated score
    if (score >= 5) {
        priority = 'High';
        recommendation =
            'Complete this task as soon as possible.';
    } else if (score >= 4) {
        priority = 'Medium';
        recommendation =
            'Schedule time to complete this task.';
    }

    // Returns the calculated analysis to the React client as JSON
    res.json({
        title,
        score,
        priority,
        recommendation,
        completedHours,
        remainingHours,
        availableHours,
        missingHours,
        requiredDailyHours,
        deadlineStatus,
        studyAlert,
        studyPlan
    });
});

// Starts the Express server and confirms that it is running
server.listen(PORT, () => {
    console.log(`Server is listening on port ${PORT}`);
});