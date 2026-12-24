chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    const alarmName = `sleepTimer:${message.tabId}`;

    switch (message.action) {

        case "startTimer":

                    if (
            !Number.isFinite(message.minutes) ||
            message.minutes < 1 ||
            message.minutes > 1440 ||
            !Number.isInteger(message.tabId)
        ) {
            sendResponse({
                success: false,
                error: "Invalid timer parameters"
            });
            return;
        }

            chrome.alarms.create(alarmName, {
                delayInMinutes: message.minutes
            })
            .then(() => {
                sendResponse({ success: true });
            })
            .catch(error => {
                sendResponse({ success: false, error: error.message });
            });

            return true;


        case "cancelTimer":

            chrome.alarms.clear(alarmName)
                .then(() => {
                    sendResponse({ success: true });
                })
                .catch(error => {
                    sendResponse({ success: false, error: error.message });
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
            action: "pause"
        });

        console.log("Sleep timer finished:", response);

    } catch (error) {
        console.error("Could not pause video:", error.message);
    }
});