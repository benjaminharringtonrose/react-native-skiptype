import { join } from 'node:path';
import { compileModsAsync, type ExportedConfigWithProps, withPlugins } from 'expo/config-plugins';
import withSkiptype from '../app.plugin.js';

// Not the example: once it has been built, its own Info.plist would be read too.
const root = join(__dirname, '..');

async function build(options?: object, projectRoot = root) {
  const config = withSkiptype(
    { name: 'app', slug: 'app', _internal: { projectRoot } } as never,
    options as never,
  );
  return (await compileModsAsync(config as ExportedConfigWithProps, {
    projectRoot,
    introspect: true,
    platforms: ['ios', 'android'],
    assertMissingModProviders: false,
  })) as unknown as {
    ios?: { infoPlist?: Record<string, string> };
    android?: { permissions?: string[] };
    _internal: { modResults: { android: { manifest: { manifest: Record<string, unknown> } } } };
  };
}

describe('config plugin', () => {
  it('asks for what speech needs, in your words, and nothing else', async () => {
    const config = await build({ microphonePermission: 'Speak to us' });
    expect(config.ios?.infoPlist).toMatchObject({
      NSMicrophoneUsageDescription: 'Speak to us',
      NSSpeechRecognitionUsageDescription: expect.stringContaining('answers'),
    });
    expect(config.ios?.infoPlist).not.toHaveProperty('NSCameraUsageDescription');
    expect(config.ios?.infoPlist).not.toHaveProperty('NSPhotoLibraryUsageDescription');
  });

  it('keeps your words when expo-speech-recognition is listed first', () => {
    const app = { name: 'app', slug: 'app', _internal: { projectRoot: root } } as never;
    const config = withSkiptype(withPlugins(app, ['expo-speech-recognition']), {
      microphonePermission: 'Speak to us',
      speechRecognitionPermission: 'Turns it into answers',
    });
    expect(config.ios?.infoPlist).toMatchObject({
      NSMicrophoneUsageDescription: 'Speak to us',
      NSSpeechRecognitionUsageDescription: 'Turns it into answers',
    });
  });

  it('asks for the microphone on Android', async () => {
    const config = await build();
    expect(config.android?.permissions).toContain('android.permission.RECORD_AUDIO');
    const { manifest } = config._internal.modResults.android.manifest;
    const audio = (manifest['uses-permission'] as Array<{ $: Record<string, string> }>).filter(
      ({ $ }) => $['android:name'] === 'android.permission.RECORD_AUDIO',
    );
    expect(audio).toHaveLength(1);
    expect(audio[0]?.$['tools:node']).toBeUndefined();
  });

  it('does nothing when no optional module is installed', async () => {
    const config = await build({}, '/');
    expect(config.ios?.infoPlist).not.toHaveProperty('NSMicrophoneUsageDescription');
    await expect(build({ onDevice: true }, '/')).rejects.toThrow('expo-build-properties');
  });
});
