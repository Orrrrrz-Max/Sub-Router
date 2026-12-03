/**
 * Regional access switch.
 *
 * The backend reports `dist_site_mainland_china_access_block_enabled` /
 * `mainland_china_access_block_enabled`, and `RegionGuard` renders a
 * "not available in mainland China" screen when either is on and the visitor
 * resolves to CN. The API itself is not blocked, so this is purely a
 * presentation gate.
 *
 * A deployment can opt out at build time with VITE_ALLOW_MAINLAND=1 — useful
 * when the site is meant to serve mainland users but the shared backend
 * profile still carries the block flag. Leave it unset to keep the backend in
 * control.
 */
const ALLOW_MAINLAND = (import.meta.env.VITE_ALLOW_MAINLAND || '').trim() === '1';

export const allowMainlandAccess = ALLOW_MAINLAND;
