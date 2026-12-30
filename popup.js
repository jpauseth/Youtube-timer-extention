//fuction to establish connection with current tab and to send action functions
async function sendAction(action, value) {

    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });

    const response = await chrome.tabs.sendMessage(tab.id, {
        action: action,
        value: value
    });

    console.log("Response:", response);
    return response;
}


//same as above, but timer specified
async function sendTimerAction(action, endTime, fade=false) {

    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });

    return await chrome.runtime.sendMessage({
        action: action,
        endTime: endTime,
        tabId: tab.id,
        fade: fade
    });
}


//constant and event listener for changing volume
const volumeSlider = document.getElementById("volumeSlider");

volumeSlider.addEventListener("input", () => {
    const volume = Number(volumeSlider.value) / 100;

    sendAction("setVolume", volume);
});

//make pause button and play button send actions of pause and play (will be removed)
document.getElementById("pauseBtn").addEventListener("click", () => {
    sendAction("pause");
});

document.getElementById("playBtn").addEventListener("click", () => {
    sendAction("play");
});


//sustain timer over video changes
const timerStatus = document.getElementById("timerStatus");
let countdownInterval = null;

function stopCountdown() {

    clearInterval(countdownInterval);
    countdownInterval = null;

}


function startCountdown(endTime) {

    stopCountdown();

    function updateCountdown() {

        const remainingTime = endTime - Date.now();

        timerStatus.textContent = formatTime(remainingTime);

        if (remainingTime <= 0) {
            stopCountdown();
            timerStatus.textContent = "Timer elapsed";
        }
    }

    countdownInterval = setInterval(updateCountdown, 250);

    updateCountdown();
}

document.getElementById("startTimerBtn")
    .addEventListener("click", async () => {

        try {

            const endTime = getTimerEndTime();

            const fade = document.getElementById("fadeVolume").checked;

            const response = await sendTimerAction(
                "startTimer", endTime, fade
            );

            if (response.success) {
                startCountdown(response.endTime);
            } else {
                timerStatus.textContent = response.error;
            }

        } catch (error) {
            timerStatus.textContent = error.message;
        }
    });


document.getElementById("cancelTimerBtn")
    .addEventListener("click", async () => {

        const response = await sendTimerAction("cancelTimer");

        if (response.success) {
            stopCountdown();
            timerStatus.textContent = "Timer cancelled";
        } else {
            timerStatus.textContent = response.error;
        }
    });

async function initializeTimer() {

    try {

        const response = await sendTimerAction("getTimer");

        if (!response?.success) {
            timerStatus.textContent =
                response?.error ?? "Could not retrieve timer";
            return;
        }

        if (Number.isFinite(response.endTime)) {
            startCountdown(response.endTime);
        } else {
            timerStatus.textContent = "No active timer";
        }

    } catch (error) {
        console.error(error);
        timerStatus.textContent = "Could not retrieve timer";
    }
}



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




const timerMode = document.getElementById("timerMode");
const timerDuration = document.getElementById("timerDuration");
const timerClock = document.getElementById("timerClock");

const durationContainer =
    document.getElementById("durationContainer");

const clockContainer =
    document.getElementById("clockContainer");

timerMode.addEventListener("change", () => {

    const isClock = timerMode.value === "clock";

    durationContainer.hidden = isClock;
    clockContainer.hidden = !isClock;

});

function getTimerEndTime() {

    const mode = timerMode.value;

    if (mode === "clock") {

        if (!timerClock.value) {
            throw new Error("Invalid clock time");
        }

        const [hours, minutes] =
            timerClock.value.split(":").map(Number);

        const endTime = new Date();

        endTime.setHours(hours, minutes, 0, 0);

        if (endTime.getTime() <= Date.now()) {
            endTime.setDate(endTime.getDate() + 1);
        }

        return endTime.getTime();
    }

    const duration = Number(timerDuration.value);
    const multiplier = mode === "seconds" ? 1000 : 60000;

    if (
        !Number.isFinite(duration) ||
        duration < 1 ||
        duration * multiplier > 86400000
    ) {
        throw new Error("Invalid duration");
    }

    return Date.now() + duration * multiplier;
}


async function initializePopup() {
    try {
        const state = await sendAction("getState");

        if (state?.success) {
            volumeSlider.value = state.volume * 100;
        }
    } catch (error) {
        console.log("Could not retrieve video state:", error.message);
    }
}


initializePopup();
initializeTimer();
