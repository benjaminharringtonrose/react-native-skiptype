import { join } from 'node:path';
import { compileModsAsync, type ExportedConfigWithProps } from 'expo/config-plugins';
import withSkiptype from '../app.plugin.js';

const example = join(__dirname, '../../../example');

async function build(options?: object, projectRoot = example) {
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
  it('asks for everything speech and photos need, in your words', async () => {
    const config = await build({ cameraPermission: 'Show us the label' });
    expect(config.ios?.infoPlist).toMatchObject({
      NSMicrophoneUsageDescription: expect.stringContaining('microphone'),
      NSSpeechRecognitionUsageDescription: expect.stringContaining('answers'),
      NSCameraUsageDescription: 'Show us the label',
      NSPhotoLibraryUsageDescription: expect.any(String),
    });
  });

  it('never blocks the microphone on Android while speech is installed', async () => {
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
