import type { Quest } from "../../../shared/quest";
import type { SaveState } from "../../../shared/protocol";
import type { LandmarkId } from "./landmarks";

export type GuildId = "sysadmin" | "networking" | "docker" | "aws" | "iac" | "kubernetes";

export interface Guild {
  id: GuildId;
  name: string;
  topics: string;
  /** Exterior building in the home town. */
  tower: LandmarkId;
  colour: string;
}

export const GUILDS: Guild[] = [
  { id: "sysadmin", name: "System Administration", topics: "Linux, text processing, Bash", tower: "town-hall", colour: "#e8b85a" },
  { id: "networking", name: "Networking", topics: "Linux networking, namespaces", tower: "watchtower", colour: "#7aa7e0" },
  { id: "docker", name: "Docker", topics: "Containers, images, compose", tower: "keymakers-guild", colour: "#4fb3c9" },
  { id: "aws", name: "AWS", topics: "EC2, VPC, Lambda", tower: "archives", colour: "#f0a24a" },
  { id: "iac", name: "Infrastructure as Code", topics: "Terraform, Pulumi", tower: "power-station", colour: "#9b8cd9" },
  { id: "kubernetes", name: "Kubernetes", topics: "Pods, services, deployments", tower: "welcome-inn", colour: "#5fb37f" },
];

export const guildById = (id: string): Guild | undefined => GUILDS.find((g) => g.id === id);

export function guildProgress(quests: Quest[], save: SaveState, guild: string): { done: number; total: number; ratio: number } {
  const own = quests.filter((q) => q.guild === guild);
  const done = own.filter((q) => save.quests[q.id]?.status === "done").length;
  return { done, total: own.length, ratio: own.length ? done / own.length : 0 };
}

/** Why a guild is closed, or null if it is open. */
export function lockReason(quests: Quest[], save: SaveState, guild: string): string | null {
  const i = GUILDS.findIndex((g) => g.id === guild);
  if (i === 0) return null;
  const prev = GUILDS[i - 1];
  const prevProgress = guildProgress(quests, save, prev.id);
  if (prevProgress.total === 0 || prevProgress.done < prevProgress.total) return `Opens after ${prev.name}`;
  return guildProgress(quests, save, guild).total === 0 ? "Coming soon" : null;
}

export const isUnlocked = (quests: Quest[], save: SaveState, guild: string): boolean => lockReason(quests, save, guild) === null;
