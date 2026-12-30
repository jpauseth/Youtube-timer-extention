/** 
 * Handles the extention popup, timer configuration,
 * screen navigation, countdown display, and theme selection.
 * 
 * The popup does not own the timer. Timer execution is
 * managed by the background service worker.
*/

// Stores the currently selected timer mode: minutes or clock time.
let timerMode = null;

// Reference to the interval responsible for the visual countdown.
let countdownInterval = null;

// References to the UI elements used for countdown and feedback.
const timerStatus = document.getElementById("timerStatus");
const feedback = document.getElementById("feedback");


//Confirms target tab/window, and informs background runner
async function sendTimerAction(action, endTime, fade = false) {

    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });

    return chrome.runtime.sendMessage({
        action: action,
        endTime: endTime,
        tabId: tab.id,
        fade: fade
    });
}


//Configures what page/screen of extention is shown and hidden. 
//Logic is mapped in ReadMe.
function showScreen(screenId) {

    const screens = [
        "homeScreen",
        "setupScreen",
        "activeScreen"
    ];

    screens.forEach(id => {
        document.getElementById(id).hidden =
            id !== screenId;
    });

    feedback.textContent = "";
}

/**
 * Configures the timer setup screen based on the selected mode.
 * Displays the appropriate input fields and hides unused controls.
 *
 * @param {string} mode - The selected timer mode ("minutes" or "clock").
 */
function selectMode(mode) {

    timerMode = mode;

    const isClock = mode === "clock";

    document.getElementById("durationContainer").hidden =
        isClock;

    document.getElementById("clockContainer").hidden =
        !isClock;

    showScreen("setupScreen");
}


document.getElementById("countdownBtn")
    .addEventListener("click", () => {
        selectMode("minutes");
    });


document.getElementById("clockBtn")
    .addEventListener("click", () => {
        selectMode("clock");
    });


document.getElementById("backBtn")
    .addEventListener("click", () => {
        showScreen("homeScreen");
    });



/**
 * Converts either a countdown duration or a local clock time
 * into an absolute Unix timestamp in milliseconds.
 * 
 * Clock times that have allready passed are scheduled for
 * the next day. 
 * 
 * @returns {number} - The calculated timers expiration time.
 */
function getTimerEndTime() {

    if (timerMode === "clock") {

        const clock =
            document.getElementById("timerClock").value;

        if (!clock) {
            throw new Error("Invalid clock time");
        }

        const [hours, minutes] =
            clock.split(":").map(Number);

        const endTime = new Date();

        endTime.setHours(hours, minutes, 0, 0);

        if (endTime.getTime() <= Date.now()) {
            endTime.setDate(endTime.getDate() + 1);
        }

        return endTime.getTime();
    }

    const duration = Number(
        document.getElementById("timerDuration").value
    );

    if (
        !Number.isFinite(duration) ||
        duration < 1 ||
        duration > 1440
    ) {
        throw new Error("Invalid duration");
    }

    return Date.now() + duration * 60000;
}


// Countdown display

function formatTime(milliseconds) {

    const totalSeconds = Math.max(
        0, Math.ceil(milliseconds / 1000)
    );

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
        .map(value => String(value).padStart(2, "0"))
        .join(":");
}

//ends the countdown and resets
function stopCountdown() {

    clearInterval(countdownInterval);
    countdownInterval = null;
}


/**
 * Displays the remaining time based on the scheduled
 * expiration timestamp. This interval is only responsible 
 * for the visual countdown.
 * 
 * @param {number} endTime - Timer expiration timestamp.
 */
function startCountdown(endTime) {

    stopCountdown();

    showScreen("activeScreen");

    function updateCountdown() {

        const remainingTime = endTime - Date.now();

        timerStatus.textContent = formatTime(remainingTime);

        if (remainingTime <= 0) {

            stopCountdown();

            showScreen("homeScreen");

            feedback.textContent = "Timer elapsed";
        }
    }

    countdownInterval =
        setInterval(updateCountdown, 250);

    updateCountdown();
}


// Start timer

document.getElementById("startTimerBtn")
    .addEventListener("click", async () => {

        try {

            const endTime = getTimerEndTime();

            const fade =
                document.getElementById("fadeVolume").checked;

            const response = await sendTimerAction(
                "startTimer", endTime, fade
            );

            if (!response?.success) {
                throw new Error(response?.error);
            }

            startCountdown(response.endTime);

        } catch (error) {

            feedback.textContent = error.message;
        }
    });


// Cancel timer

document.getElementById("cancelTimerBtn")
    .addEventListener("click", async () => {

        try {

            const response =
                await sendTimerAction("cancelTimer");

            if (!response?.success) {
                throw new Error(response?.error);
            }

            stopCountdown();

            showScreen("homeScreen");

        } catch (error) {

            feedback.textContent = error.message;
        }
    });


// Restore active timer

async function initializeTimer() {

    try {

        const response = await sendTimerAction("getTimer");

        if (
            response?.success &&
            Number.isFinite(response.endTime) &&
            response.endTime > Date.now()
        ) {

            startCountdown(response.endTime);

        } else {

            showScreen("homeScreen");
        }

    } catch (error) {

        showScreen("homeScreen");

        feedback.textContent = error.message;
    }
}


initializeTimer();

async function initializeTheme() {

    // Fallback to system preference

    let theme = window.matchMedia(
        "(prefers-color-scheme: dark)"
    ).matches ? "dark" : "light";

    try {

        const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });

        const response = await chrome.tabs.sendMessage(
            tab.id,
            { action: "getTheme" }
        );

        if (response?.success) {
            theme = response.theme;
        }

    } catch (error) {

        console.log("Could not retrieve YouTube theme");
    }

    document.documentElement.dataset.theme = theme;
}

initializeTheme();