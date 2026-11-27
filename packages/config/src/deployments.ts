// Written by the deploy script. Any address shown in docs or UI must come from here.
import deployments from "./deployments.json";

export type Deployments = { chainId: number; contracts: Record<string, `0x${string}`> };

export const current = deployments as Deployments;
