const fadeDuration = 10 * 60 * 1000;

chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {

        handleMessage(message, sender)
            .then(sendResponse)
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

        return true;
    }
);


async function handleMessage(message, sender) {

    const tabId = sender.tab?.id ?? message.tabId;
    const alarmName = `sleepTimer:${tabId}`;

    if (!Number.isInteger(tabId)) {
        throw new Error("Invalid tab ID");
    }

    switch (message.action) {

        case "startTimer": {

            if (
                !Number.isFinite(message.endTime) ||
                message.endTime <= Date.now()
            ) {
                throw new Error("Invalid timer parameters");
            }

            const oldData =
                await chrome.storage.session.get(alarmName);

            await chrome.tabs.sendMessage(tabId, {
                action: "stopFade",
                restoreOriginal: true,
                savedState: oldData[alarmName]
            });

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


        case "getTimer": {

            const alarm =
                await chrome.alarms.get(alarmName);

            return {
                success: true,
                endTime: alarm?.scheduledTime ?? null
            };
        }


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

    } finally {

        await chrome.storage.session.remove(alarm.name);
    }
});