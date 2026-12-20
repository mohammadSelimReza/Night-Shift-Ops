import type { TeachBeat } from "../../../../shared/quest";
import { FieldLine, type Field } from "./FieldLine";

const PASSWD: Field[] = [
  { value: "aria", label: "Username", detail: "the login name" },
  { value: "x", label: "Password", detail: "just a placeholder; the hash lives in /etc/shadow" },
  { value: "1001", label: "UID", detail: "the user's number; the kernel only knows numbers" },
  { value: "1001", label: "GID", detail: "the primary group; new files get this group" },
  { value: "Aria Stone", label: "GECOS", detail: "full name and contact info (useradd -c)" },
  { value: "/home/aria", label: "Home", detail: "the home folder (created only with useradd -m)" },
  { value: "/bin/bash", label: "Shell", detail: "the program run at login (useradd -s)" },
];

const GROUP: Field[] = [
  { value: "devs", label: "Group name", detail: "the group's name" },
  { value: "x", label: "Password", detail: "group passwords are almost never used" },
  { value: "1002", label: "GID", detail: "the group's number (groupadd -g)" },
  { value: "aria,bram", label: "Members", detail: "users who have this as an EXTRA group (useradd -G / usermod -aG)" },
];

export function TeachVisual({ visual }: { visual: TeachBeat["visual"] }) {
  if (visual === "passwd-line") return <FieldLine fields={PASSWD} />;
  if (visual === "group-line") return <FieldLine fields={GROUP} />;
  return null;
}
