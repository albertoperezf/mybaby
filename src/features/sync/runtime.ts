import { db } from "@/db/schema";
import { deviceId } from "@/db/settings";
import { createSyncEngine } from "./engine";
import { httpTransport } from "./api";

/** The engine pulls in zod and the crypto helpers, so load this module only when sharing is in use. */
export const sync = createSyncEngine({ db, transport: httpTransport, deviceId });

export const inviteUrl = (origin: string, secret: string) => `${origin}/join#s=${secret}`;
