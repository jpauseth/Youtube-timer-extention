/**
 * Content script responsible for interacting with YouTube's
 * HTML video player, applying volume fades, restoring playback
 * settings and detecting YouTube's current color theme.
 */

console.log("Content script initialized", Date.now());

//The current volume enforced by the extention
let targetVolume = null;
//Reference to the interval that updates the fade
let fadeInterval = null;
//Current fade configuration and original playback settings
let fadeState = null;


/**
 * Finds the visible YouTube video element.
 *
 * I found that YouTube may contain multiple video elements, including
 * hidden players. Hidden elements are therefore excluded.
 *
 * @returns {HTMLVideoElement|undefined} The visible video, and bypases
 * the hidden "empty" ones.
 */
function getVideo() {
    const videos = document.querySelectorAll("video.html5-main-video");

    return Array.from(videos).find(video =>
        video.clientWidth > 0 &&
        video.clientHeight > 0
    );
}

/**
 * Reapplies the target volume when YouTube changes playback
 * state or resets the player's volume during navigation.
 *
 * @param {Event} event - The media event being handled.
 */
function restoreVolume(event) {
    const video = event.target;

    if (
        targetVolume !== null &&
        video instanceof HTMLVideoElement &&
        video.matches("video.html5-main-video") &&
        video.clientWidth > 0 &&
        video.clientHeight > 0
    ) {
        //avoid unnecessary alignments for negligible differences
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

/*
 * Starts and/or resumes a scheduled volume fade
 * 
 * Volume is reduced linearly during the configured fade period.
 * Absolute timestamps are used to avoid accumulating timing
 * errors when interval callbacks are delayed.
 * 
 * @param {Object} state - Saved or newly created state
 */
function startFade(state) {

    if (fadeState?.endTime === state.endTime) {
        return;
    }

    stopFade();

    // Create a shallow copy so the local fade state can be modified
    // without changing the supplied state object.
    fadeState = { ...state };

    /**
     * Calculates and applies the current target volume based
     * on the remaining time in the scheduled fade period.
     *
     * The original playback settings are captured only when
     * the fade begins, rather than when the timer is created.
     */
    function updateFade() {

        const now = Date.now();

        // Do not modify the volume before the scheduled fade period.
        if (now < fadeState.startTime) {
            return;
        }

        const currentVideo = getVideo();

        if (fadeState.startVolume === null) {

            if (!currentVideo) {
                return;
            }

            // Capture the playback settings at the beginning of the fade
            // so they can be restored when the timer ends.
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

        // Calculate the remaining proportion of the original volume.
        // Clamp the ratio between 0 and 1 to maintain valid volume values.
        const ratio = Math.max(
            0, Math.min(1, remainingTime / totalTime)
        );

        targetVolume = fadeState.startVolume * ratio;

        if (currentVideo) {
            currentVideo.volume = targetVolume;
        }
    }

    // Schedule volume updates every 250 milliseconds.
    fadeInterval = setInterval(updateFade, 250);

    // Apply the initial update immediately instead of waiting
    // for the first interval callback.
    updateFade();
}

/**
 * 
 * Stops the active fade and clears its internal state.
 * 
 * Optionally restores the original volume and muted state.
 * Saved state can be supplied when the page has been reloaded.
 * 
 * @param {boolean} restoreOriginal - Restore playback settings.
 * @param {Object|null} savedState - Previously store play state.
 */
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

// Listen during the capture phase to detect media events,
// including events that do not bubble through the DOM.
document.addEventListener("loadedmetadata", restoreVolume, true);

document.addEventListener("playing", restoreVolume, true);

document.addEventListener("volumechange", restoreVolume, true);

/**
 * Receives commands from the popup and background service worker.
 *
 * Timer and theme operations are handled independently of video
 * availability, allowing the extension to manage its state even
 * while YouTube is loading or replacing the video element.
 */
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

    // Handle direct playback commands that require an available video element.
    // These actions were primarily used during development and testing.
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

/**
 * Retrieves pending state from the background service worker
 * when the content script is initialized.
 */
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