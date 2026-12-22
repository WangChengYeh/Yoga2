// 裝置・相機和麥克風的「人要的」與「系統給的」(#1667: it was two loose files in src/devices/): the person's wish kept
// apart from what the system has given and what the program needs (wish.js), and the way back to the settings when the
// system refused (permission-help.js).
export { mediaActions, mediaWishStore, deviceLook, soundActions, MIC_KEY, SOUND_KEY } from './wish.js?v=0.19.134';
export { whereToAllow, openSettings, canOpenSettings } from './permission-help.js?v=0.19.134';
