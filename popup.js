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



