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

function startFade(endTime) {

    stopFade();

    const fadeDuration = 10 * 1000;

    fadeState = {
        startTime: Math.max(
            Date.now(),
            endTime - fadeDuration
        ),
        endTime: endTime,
        startVolume: null
    };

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

function stopFade(restoreOriginal = false) {

    clearInterval(fadeInterval);
    fadeInterval = null;

    if (fadeState) {

        const originalVolume = fadeState.startVolume;

        fadeState = null;
        targetVolume = null;

        const video = getVideo();

        if (
            restoreOriginal &&
            video &&
            Number.isFinite(originalVolume)
        ) {
            video.volume = originalVolume;
        }
    }
}

document.addEventListener("loadedmetadata", restoreVolume, true);

document.addEventListener("playing", restoreVolume, true);

document.addEventListener("volumechange", restoreVolume, true);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    if (message.action === "stopFade") {

        stopFade(message.restoreOriginal === true);

        sendResponse({ success: true });
        return;
    }


    if (message.action === "finishTimer") {

        const video = getVideo();
        const wasFading = fadeState !== null;

        if (video) {
            video.pause();
        }

        stopFade();

        if (video && wasFading) {
            video.volume = 0;
        }

        sendResponse({
            success: Boolean(video)
        });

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

        case "startFade":

            if (
                !Number.isFinite(message.endTime) ||
                message.endTime <= Date.now()
            ) {
                sendResponse({
                    success: false,
                    error: "Invalid fade duration"
                });
                return;
            }

            startFade(message.endTime);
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