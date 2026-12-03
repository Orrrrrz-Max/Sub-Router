/**
 * Build-time theme pin.
 *
 * The active theme normally comes from the backend (`theme_template` on
 * /api/dist/site/info). Some hosts keep reporting an older value — wetoken.lol,
 * for example, still reports "market" — and the admin panel can only offer
 * themes its own build knows about. Setting VITE_FORCE_THEME pins the theme at
 * build time so a deployment can ship a theme the backend has not been told
 * about yet.
 *
 * Leave it unset for a normal build: the backend stays in control.
 */
const FORCED_THEME = (import.meta.env.VITE_FORCE_THEME || '').trim();

export const forcedTheme = FORCED_THEME;

export function resolveThemeName(backendTheme) {
  if (FORCED_THEME) return FORCED_THEME;
  return backendTheme || 'starter';
}
