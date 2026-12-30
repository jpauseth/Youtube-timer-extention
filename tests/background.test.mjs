import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Set up a simulated browser environment.

function setup() {

    const alarms = new Map();
    const storage = {};
    const messages = [];

    const now = 1000000;

    let onMessage;
    let onAlarm;

    const chrome = {

        runtime: {
            onMessage: {
                addListener: fn => {
                    onMessage = fn;
                }
            }
        },

        alarms: {

            create: async (name, options) => {
                alarms.set(name, {
                    name,
                    scheduledTime: options.when
                });
            },

            clear: async name => alarms.delete(name),

            get: async name => alarms.get(name),

            onAlarm: {
                addListener: fn => {
                    onAlarm = fn;
                }
            }
        },

        storage: {
            session: {

                get: async key => ({
                    [key]: structuredClone(storage[key])
                }),

                set: async data => {
                    Object.assign(
                        storage,
                        structuredClone(data)
                    );
                },

                remove: async key => {
                    delete storage[key];
                }
            }
        },

        tabs: {

            sendMessage: async (tabId, message) => {

                messages.push({
                    tabId,
                    ...message
                });

                return { success: true };
            }
        }
    };

    // Load the actual production code.

    const source = readFileSync(
        new URL("../background.js", import.meta.url),
        "utf8"
    );

    vm.runInNewContext(source, {
        chrome,
        Date: { now: () => now },
        console
    });

    // Simulate an incoming extension message.

    const send = message => new Promise(resolve => {

        onMessage(
            { tabId: 1, ...message },
            {},
            resolve
        );
    });

    return {
        now,
        alarms,
        storage,
        messages,
        send,
        onAlarm
    };
}

//Test creation of timer
test("Countdown creates an alarm", async () => {
    const app = setup();

    const endTime = app.now + 1800000;

    const result = await app.send({
        action: "startTimer",
        endTime
    });

    assert.equal(result.success, true);

    assert.equal(
        app.alarms.get("sleepTimer:1").scheduledTime,
        endTime
    );
});

//test fade starting at correct time
test("Fade begins ten minutes before finnish", async() => {
    const app = setup();

    const endTime = app.now + 1800000;

    await app.send({
        action: "startTimer",
        endTime,
        fade: true
    });

    assert.equal(
        app.storage["sleepTimer:1"].startTime,
        endTime - 600000
    );
});

//test short timer with fade
test("Short timers fade immediately", async () => {

    const app = setup();

    await app.send({
        action: "startTimer",
        endTime: app.now + 60000,
        fade: true
    });

    assert.equal(
        app.storage["sleepTimer:1"].startTime,
        app.now
    );
});

//test cancel timer
test("Cancel clears alarm and fade state", async () => {

    const app = setup();

    await app.send({
        action: "startTimer",
        endTime: app.now + 60000,
        fade: true
    });

    const result = await app.send({
        action: "cancelTimer"
    });

    assert.equal(result.success, true);

    assert.equal(
        app.alarms.has("sleepTimer:1"),
        false
    );

    assert.equal(
        app.storage["sleepTimer:1"],
        undefined
    );

    assert.equal(
        app.messages.at(-1).action,
        "stopFade"
    );

    assert.equal(
        app.messages.at(-1).restoreOriginal,
        true
    );
});

//test expired timer
test("Expired timer requests video pause and cleanup", async () => {

    const app = setup();

    await app.send({
        action: "startTimer",
        endTime: app.now + 60000,
        fade: true
    });

    await app.onAlarm(
        app.alarms.get("sleepTimer:1")
    );

    assert.equal(
        app.messages.at(-1).action,
        "finishTimer"
    );

    assert.equal(
        app.storage["sleepTimer:1"],
        undefined
    );
});