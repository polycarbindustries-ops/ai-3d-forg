import test from "node:test";
import assert from "node:assert/strict";
// Task 132: mobile-offline-sync-conflict-policy. Draft-only deterministic policy foundation.
export function resolveSyncConflict({localVersion=0,remoteVersion=0,localUpdatedAt=0,remoteUpdatedAt=0}={}){if(localVersion===remoteVersion)return 'in_sync';if(localUpdatedAt===remoteUpdatedAt)return 'manual_review';return localUpdatedAt>remoteUpdatedAt?'keep_local_pending_review':'keep_remote_pending_review'}
test("Task 132 contract",()=>{assert.equal(resolveSyncConflict({localVersion:1,remoteVersion:1}),'in_sync');assert.equal(resolveSyncConflict({localVersion:1,remoteVersion:2,localUpdatedAt:5,remoteUpdatedAt:2}),'keep_local_pending_review');assert.equal(resolveSyncConflict({localVersion:1,remoteVersion:2,localUpdatedAt:1,remoteUpdatedAt:1}),'manual_review');});
