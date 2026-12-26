import { Capacitor, registerPlugin, SystemBars } from '@capacitor/core';
import { App } from '@capacitor/app';
import { MediaSession } from '@capgo/capacitor-media-session';

// Plugin nativo (SAF) para pastas de música do aparelho.
// Definido em android/app/src/main/java/com/vynl/mobile/LocalMusicPlugin.java.
const LocalMusic = registerPlugin('LocalMusic');

export { Capacitor, MediaSession, SystemBars, App, LocalMusic };
export { registerPlugin };