

function getVideo() {
    const videos = document.querySelectorAll("video.html5-main-video");

    return Array.from(videos).find(video =>
        video.clientWidth > 0 &&
        video.clientHeight > 0
    );
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    const video = getVideo();

    if (!video) {
        console.log("No video found");
        sendResponse({ success: false, error: "No video found" });
        return;
    }

    console.log("Received action:", message.action);

    switch (message.action) {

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
            video.volume = message.value;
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