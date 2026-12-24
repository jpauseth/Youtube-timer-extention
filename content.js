console.log("Content script initialized", Date.now());

let targetVolume = null;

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

document.addEventListener("loadedmetadata", restoreVolume, true);

document.addEventListener("playing", restoreVolume, true);

document.addEventListener("volumechange", restoreVolume, true);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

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