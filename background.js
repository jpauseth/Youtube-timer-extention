chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    const alarmName = `sleepTimer:${message.tabId}`;

    switch (message.action) {

        case "startTimer":

            if (
                !Number.isFinite(message.endTime) ||
                message.endTime <= Date.now() ||
                !Number.isInteger(message.tabId)
            ) {
                sendResponse({
                    success: false,
                    error: "Invalid timer parameters"
                });

                return;
            }

            chrome.tabs.sendMessage(message.tabId, {
                action: message.fade ? "startFade" : "stopFade",
                endTime: message.endTime,
                restoreOriginal: true
            })
            .then(response => {

                if (!response?.success) {
                    throw new Error(response?.error ?? "Could not configure fade");
                }

                return chrome.alarms.create(alarmName, {
                    when: message.endTime
                });

            })
            .then(() => {
                sendResponse({
                    success: true,
                    endTime: message.endTime
                });
            })
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

            return true;


            
        case "cancelTimer":

            chrome.alarms.clear(alarmName)
                .then(() => {
                    return chrome.tabs.sendMessage(message.tabId, {
                        action: "stopFade",
                        restoreOriginal: true
                    });
                })
                .then(() => {
                    sendResponse({ success: true });
                })
                .catch(error => {
                    sendResponse({
                        success: false,
                        error: error.message
                    });
                });

            return true;



        case "getTimer":

            chrome.alarms.get(alarmName)
                .then(alarm => {
                    sendResponse({
                        success: true,
                        endTime: alarm?.scheduledTime ?? null
                    });
                })
                .catch(error => {
                    sendResponse({
                        success: false,
                        error: error.message
                    });
                });

            return true;
    }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {

    if (!alarm.name.startsWith("sleepTimer:")) {
        return;
    }

    const tabId = Number(alarm.name.split(":")[1]);

    try {
        const response = await chrome.tabs.sendMessage(tabId, {
            action: "finishTimer"
        });

        console.log("Sleep timer finished:", response);

    } catch (error) {
        console.error("Could not pause video:", error.message);
    }
});