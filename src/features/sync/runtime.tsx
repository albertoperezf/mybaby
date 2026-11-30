"use client";

import { useEffect } from "react";
import { db } from "@/db/schema";
import { deviceId } from "@/db/settings";
import { createSyncEngine } from "./engine";
import { httpTransport } from "./api";

export const sync = createSyncEngine({ db, transport: httpTransport, deviceId });

/** Mounted once inside the app frame; keeps shared babies in sync while the app is open. */
export function SyncRunner() {
  useEffect(() => sync.start(), []);
  return null;
}

export const inviteUrl = (origin: string, secret: string) => `${origin}/join#s=${secret}`;
