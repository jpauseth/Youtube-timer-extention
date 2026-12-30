console.log("Content script initialized", Date.now());

let targetVolume = null;
let fadeInterval = null;
let fadeState = null;

function getVideo() {
    const videos = document.querySelectorAll("video.html5-main-video");

    return Array.from(videos).find(video =>
        video.clientWidth > 0 &&
        video.clientHeight > 0
    );
}

function restoreVolume(event) {
    const video = event.target;

    if (
        targetVolume !== null &&
        video instanceof HTMLVideoElement &&
        video.matches("video.html5-main-video") &&
        video.clientWidth > 0 &&
        video.clientHeight > 0
    ) {
        if (Math.abs(video.volume - targetVolume) > 0.001) {

            console.log("Restoring volume:", {
                event: event.type,
                actual: video.volume,
                target: targetVolume
            });

            video.volume = targetVolume;
        }
    }
}

function startFade(state) {

    if (fadeState?.endTime === state.endTime) {
        return;
    }

    stopFade();

    fadeState = { ...state };

    function updateFade() {

        const now = Date.now();

        if (now < fadeState.startTime) {
            return;
        }

        const currentVideo = getVideo();

        if (fadeState.startVolume === null) {

            if (!currentVideo) {
                return;
            }

            fadeState.startVolume = currentVideo.volume;
            fadeState.startMuted = currentVideo.muted;

            chrome.runtime.sendMessage({
                action: "saveFadeVolume",
                endTime: fadeState.endTime,
                startVolume: fadeState.startVolume,
                startMuted: fadeState.startMuted
            }).catch(error => {
                console.error(error.message);
            });
        }

        const totalTime =
            fadeState.endTime - fadeState.startTime;

        const remainingTime =
            fadeState.endTime - now;

        const ratio = Math.max(
            0, Math.min(1, remainingTime / totalTime)
        );

        targetVolume = fadeState.startVolume * ratio;

        if (currentVideo) {
            currentVideo.volume = targetVolume;
        }
    }

    fadeInterval = setInterval(updateFade, 250);

    updateFade();
}

function stopFade(
    restoreOriginal = false,
    savedState = null
) {

    clearInterval(fadeInterval);
    fadeInterval = null;

    const state = Number.isFinite(fadeState?.startVolume)
        ? fadeState
        : (savedState ?? fadeState);

    if (state) {

        fadeState = null;
        targetVolume = null;

        const video = getVideo();

        if (
            restoreOriginal &&
            video &&
            Number.isFinite(state.startVolume)
        ) {

            video.volume = state.startVolume;

            if (typeof state.startMuted === "boolean") {
                video.muted = state.startMuted;
            }
        }
    }
}

document.addEventListener("loadedmetadata", restoreVolume, true);

document.addEventListener("playing", restoreVolume, true);

document.addEventListener("volumechange", restoreVolume, true);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    if (message.action === "getTheme") {

        const isDark =
            document.documentElement.hasAttribute("dark");

        sendResponse({
            success: true,
            theme: isDark ? "dark" : "light"
        });

        return;
    }

    if (message.action === "stopFade") {

        stopFade(
            message.restoreOriginal === true,
            message.savedState
        );

        sendResponse({ success: true });
        return;
    }


    if (message.action === "finishTimer") {

        const video = getVideo();

        if (video) {
            video.pause();
        }

        stopFade(true, message.savedState);

        sendResponse({
            success: Boolean(video)
        });

        return;
    }


    if (message.action === "startFade") {

        const state = message.fadeState;

        if (
            !state ||
            !Number.isFinite(state.startTime) ||
            !Number.isFinite(state.endTime) ||
            state.endTime <= Date.now()
        ) {

            sendResponse({
                success: false,
                error: "Invalid fade state"
            });

            return;
        }

        startFade(state);

        sendResponse({ success: true });

        return;
    }

    const video = getVideo();

    if (!video) {
        console.log("No video found");
        sendResponse({ success: false, error: "No video found" });
        return;
    }

    console.log("Received action:", message.action);

    switch (message.action) {

        case "getState":
            break;

        case "pause":
            video.pause();
            break;

        case "play":
            video.play()
                .then(() => {
                    sendResponse({ success: true, paused: video.paused });
                })
                .catch(error => {
                    sendResponse({ success: false, error: error.message });
                });

            return true;

        case "setVolume":
            if (Number.isFinite(message.value)) {
                targetVolume = Math.max(0, Math.min(1, message.value));
                video.volume = targetVolume;
            }
            break;

        default:
            sendResponse({ success: false, error: "Unknown action" });
            return;
    }

    sendResponse({
        success: true,
        paused: video.paused,
        muted: video.muted,
        volume: video.volume
    });

});

async function restoreFade() {

    try {

        const response = await chrome.runtime.sendMessage({
            action: "getFadeState"
        });

        if (
            response?.success &&
            response.fadeState &&
            !fadeState
        ) {

            startFade(response.fadeState);

            console.log("Fade state restored");
        }

    } catch (error) {

        console.error(
            "Could not restore fade:",
            error.message
        );
    }
}

restoreFade();