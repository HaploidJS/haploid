import type { OneVoteVetoController } from '../utils/OneVoteVeto';
import type { CounterController } from '../utils/Counter';

import type { RouterNavigation } from './types';

export type RerouteConsumer = {
    accept(descriptor: RerouteDescriptor): Promise<unknown>;
};

/**
 * Everything a consumer needs to inspect or influence one reroute.
 */
export class RerouteDescriptor {
    public navigation: RouterNavigation;
    public cancelOneVoteVeto: OneVoteVetoController<string>;
    public domReadyCounter: CounterController;

    constructor(
        navigation: RouterNavigation,
        cancelOneVoteVeto: OneVoteVetoController<string>,
        domReadyCounter: CounterController
    ) {
        this.navigation = navigation;
        this.cancelOneVoteVeto = cancelOneVoteVeto;
        this.domReadyCounter = domReadyCounter;
    }

    public toString(): string {
        return `router(${this.navigation.newUrl})`;
    }
}
