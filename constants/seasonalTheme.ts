/**
 * Seasonal theme helper — automatically activates in December (month index 11)
 * and reverts to normal EduHome branding on January 1.
 */
export function isDecemberSeason(now: Date = new Date()): boolean {
  return now.getMonth() === 11;
}

const DEFAULT_LOGO = require('../assets/eduhome.png');
const DECEMBER_LOGO = require('../assets/eduhome-december.png');

const DEFAULT_SPLASH = require('../assets/splash.json');
const DECEMBER_SPLASH = require('../assets/splash-december.json');

export function getAppLogoSource(now: Date = new Date()) {
  return isDecemberSeason(now) ? DECEMBER_LOGO : DEFAULT_LOGO;
}

export function getSplashLottieSource(now: Date = new Date()) {
  return isDecemberSeason(now) ? DECEMBER_SPLASH : DEFAULT_SPLASH;
}
