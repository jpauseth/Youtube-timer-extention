/**
 * Background service worker responsible for timer scheduling,
 * session storage and communication with content scripts.
 *
 * Each timer is associated with a browser tab, allowing
 * multiple YouTube tabs to have independent sleep timers.
 */

//Duration of final volume reduction in milliseconds
//Lasts for a maximum of 10minutes
const fadeDuration = 10 * 60 * 1000;

// Listen for incoming messages from the popup and content scripts.
// Forward requests to the message handler and return the result asynchronously.
chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {

        //Handles timer and fade-state requests from the popup and content scripts
        handleMessage(message, sender)
            .then(sendResponse)
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

        // Keep the message channel open until the asynchronous response is ready.
        return true;
    }
);

/**
 * Processes incoming extension messages and routes them
 * to the appropriate timer or fade-state operation.
 *
 * @param {Object} message - The requested action and its parameters.
 * @param {Object} sender - Information about the message sender.
 * @returns {Promise<Object>} The result of the requested operation.
 */
async function handleMessage(message, sender) {

    // Content scripts provide their tab ID through the sender object,
    // while the popup includes it in the message.
    const tabId = sender.tab?.id ?? message.tabId;
    //Use the tab ID to keep timers isolated between browser tabs
    const alarmName = `sleepTimer:${tabId}`;

    if (!Number.isInteger(tabId)) {
        throw new Error("Invalid tab ID");
    }

    switch (message.action) {

        //Replace any existing timer and configure option for volume fade
        case "startTimer": {

            if (
                !Number.isFinite(message.endTime) ||
                message.endTime <= Date.now()
            ) {
                throw new Error("Invalid timer parameters");
            }

            // Retrieve any existing fade state and restore the original volume
            // before replacing the previous timer.
            const oldData =
                await chrome.storage.session.get(alarmName);

            await chrome.tabs.sendMessage(tabId, {
                action: "stopFade",
                restoreOriginal: true,
                savedState: oldData[alarmName]
            });

            // Clear the previous alarm and its stored state to prevent
            // overlapping timers within the same browser tab.
            await chrome.alarms.clear(alarmName);
            await chrome.storage.session.remove(alarmName);

            try {

                if (message.fade) {

                    const fadeState = {
                        startTime: Math.max(
                            Date.now(),
                            message.endTime - fadeDuration
                        ),
                        endTime: message.endTime,
                        startVolume: null,
                        startMuted: null
                    };

                    //Preserve fade state across page reloads and service worker restarts
                    await chrome.storage.session.set({
                        [alarmName]: fadeState
                    });

                    const response =
                        await chrome.tabs.sendMessage(tabId, {
                            action: "startFade",
                            fadeState: fadeState
                        });

                    if (!response?.success) {
                        throw new Error("Could not start fade");
                    }
                }

                await chrome.alarms.create(alarmName, {
                    when: message.endTime
                });

            //roll back the timer if initialization fails    
            } catch (error) {

                await chrome.alarms.clear(alarmName);
                await chrome.storage.session.remove(alarmName);

                await chrome.tabs.sendMessage(tabId, {
                    action: "stopFade",
                    restoreOriginal: true
                }).catch(() => {});

                throw error;
            }

            return {
                success: true,
                endTime: message.endTime
            };
        }


        //Remove the alarm and restore original volume
        case "cancelTimer": {

            const data =
                await chrome.storage.session.get(alarmName);

            await chrome.alarms.clear(alarmName);
            await chrome.storage.session.remove(alarmName);

            await chrome.tabs.sendMessage(tabId, {
                action: "stopFade",
                restoreOriginal: true,
                savedState: data[alarmName]
            });

            return { success: true };
        }


        //Retrive the active alarm when popup is reopened
        case "getTimer": {

            const alarm =
                await chrome.alarms.get(alarmName);

            return {
                success: true,
                endTime: alarm?.scheduledTime ?? null
            };
        }


        //Retrieve saved fade state after a page reload or change
        case "getFadeState": {

            const data =
                await chrome.storage.session.get(alarmName);

            const state = data[alarmName];

            return {
                success: true,
                fadeState: state?.endTime > Date.now()
                    ? state
                    : null
            };
        }


        //Save the original volume when fade begins
        case "saveFadeVolume": {

            const data =
                await chrome.storage.session.get(alarmName);

            const state = data[alarmName];

            if (
                state &&
                state.endTime === message.endTime
            ) {

                state.startVolume = message.startVolume;
                state.startMuted = message.startMuted;

                await chrome.storage.session.set({
                    [alarmName]: state
                });
            }

            return { success: true };
        }


        default:
            throw new Error("Unknown action");
    }
}


//Stop playback when the scheduled sleep timer expires
chrome.alarms.onAlarm.addListener(async (alarm) => {

    if (!alarm.name.startsWith("sleepTimer:")) {
        return;
    }

    const tabId = Number(alarm.name.split(":")[1]);

    try {

        const data =
            await chrome.storage.session.get(alarm.name);

        await chrome.tabs.sendMessage(tabId, {
            action: "finishTimer",
            savedState: data[alarm.name]
        });

        console.log("Sleep timer finished");

    } catch (error) {

        console.error(error.message);

    //Remove stored fade state even if communication fails    
    } finally {

        await chrome.storage.session.remove(alarm.name);
    }
});