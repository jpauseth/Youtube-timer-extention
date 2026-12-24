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

async function sendTimerAction(action, minutes) {

    const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
    });

    return await chrome.runtime.sendMessage({
        action: action,
        minutes: minutes,
        tabId: tab.id
    });
}

const volumeSlider = document.getElementById("volumeSlider");

volumeSlider.addEventListener("input", () => {
    const volume = Number(volumeSlider.value) / 100;

    sendAction("setVolume", volume);
});


document.getElementById("pauseBtn").addEventListener("click", () => {
    sendAction("pause");
});

document.getElementById("playBtn").addEventListener("click", () => {
    sendAction("play");
});

const timerStatus = document.getElementById("timerStatus");

document.getElementById("startTimerBtn")
    .addEventListener("click", async () => {

        const minutes = Number(
            document.getElementById("timerMinutes").value
        );

        if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
            timerStatus.textContent = "Invalid duration";
            return;
        }

        const response = await sendTimerAction(
            "startTimer", minutes
        );

        timerStatus.textContent = response.success
            ? `Timer set for ${minutes} minutes`
            : response.error;
    });


document.getElementById("cancelTimerBtn")
    .addEventListener("click", async () => {

        const response = await sendTimerAction("cancelTimer");

        timerStatus.textContent = response.success
            ? "Timer cancelled"
            : response.error;
    });

    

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


