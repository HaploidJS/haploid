/**
 * A message that one app sent to the others.
 */
export type HubMessage<P = unknown> = {
    /**
     * The name of the app that sent it.
     */
    readonly from: string;
    /**
     * What it sent.
     */
    readonly payload: P;
};

/**
 * The view of the hub that one app gets.
 *
 * It can send and receive; it knows who sent what; and it stops listening
 * when the app goes away.
 */
export type HubChannel = {
    /**
     * Send a message to the other apps.
     */
    send: (channel: string, payload: unknown) => void;
    /**
     * Listen to a channel.
     *
     * @returns a function that stops listening.
     */
    on: <P = unknown>(channel: string, listener: (message: HubMessage<P>) => void) => () => void;
    /**
     * Stop listening to a channel.
     */
    off: <P = unknown>(channel: string, listener: (message: HubMessage<P>) => void) => void;
};

/**
 * The hub the apps of a container talk through.
 */
export type Hub = {
    /**
     * The view of one app: sending as it, and unsubscribing with it.
     */
    as: (appName: string) => HubChannel;
    /**
     * Let an app go: it stops sending and stops receiving.
     */
    release: (appName: string) => void;
};

/**
 * A hub: the one place the apps of a host meet.
 *
 * The hub is the host's, not the framework's - but the framework provides it
 * because two things are easy to get wrong and hard to see:
 *
 * - a message should say who sent it;
 * - an app that is gone should stop receiving.
 */
export function createHub(): Hub {
    // app name -> channel -> listeners
    const listeners = new Map<string, Map<string, Set<(message: HubMessage) => void>>>();
    const views = new Map<string, HubChannel>();

    const send = (from: string, channel: string, payload: unknown): void => {
        const message: HubMessage = { from, payload };

        for (const [name, channels] of listeners) {
            if (name === from) {
                // The sender knows what it sent.
                continue;
            }

            const channelListeners = channels.get(channel);

            if (!channelListeners) {
                continue;
            }

            for (const listener of [...channelListeners]) {
                try {
                    listener(message);
                } catch {
                    // A listener that throws must not break the others.
                }
            }
        }
    };

    const as = (appName: string): HubChannel => {
        const existing = views.get(appName);

        if (existing) {
            return existing;
        }

        const view: HubChannel = {
            send: (channel: string, payload: unknown): void => {
                send(appName, channel, payload);
            },
            on: <P = unknown>(channel: string, listener: (message: HubMessage<P>) => void): (() => void) => {
                const channels = listeners.get(appName) ?? new Map<string, Set<(message: HubMessage) => void>>();
                listeners.set(appName, channels);

                const channelListeners = channels.get(channel) ?? new Set<(message: HubMessage) => void>();
                channels.set(channel, channelListeners);
                channelListeners.add(listener as (message: HubMessage) => void);

                return (): void => {
                    view.off(channel, listener);
                };
            },
            off: <P = unknown>(channel: string, listener: (message: HubMessage<P>) => void): void => {
                listeners
                    .get(appName)
                    ?.get(channel)
                    ?.delete(listener as (message: HubMessage) => void);
            },
        };

        views.set(appName, view);

        return view;
    };

    return {
        as,
        release: (appName: string): void => {
            views.delete(appName);
            listeners.delete(appName);
        },
    };
}
