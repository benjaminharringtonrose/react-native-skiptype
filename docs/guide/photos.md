# Photos

```tsx
import { expoPhotos } from 'react-native-skiptype/expo';

const photos = expoPhotos();
```

The camera button lets people take a photo or choose one. To skip that question:

```tsx
<Skiptype controller={skiptype} camera="camera" />; // or "library", or false to hide it
```

<Shots :shots="[
  { src: '/shots/photo.png', alt: 'The review sheet after a photo, with a thumbnail next to each answer', caption: 'Values read from a photo show the photo beside the printed text.' },
  { src: '/shots/dark.png', alt: 'The review sheet in dark mode', caption: 'Dark mode follows the system.' },
]" />

## Which engines can read them

You need [your server](/guide/server), or a phone whose own model supports images. The keyword engine can't read photos.

## Size

Photos are shrunk on the phone before they are sent. This makes the upload and the model faster.

```tsx
expoPhotos({ maxSize: 1600, quality: 0.8 }); // defaults: 1280 pixels and 0.7
```

Raise `maxSize` if you need very small print. Saving the photo again also removes its location data.

## A photo you already have

```tsx
await skiptype.addPhoto({ uri, base64, mimeType: 'image/jpeg' });
```

## Photos can't be checked like speech

Skiptype can search a transcript for the quoted words. It can't do that with a picture. Values from photos show the printed text and the photo instead, so that the person can compare them.

## Bring your own camera

```ts
import type { PhotoSource } from 'react-native-skiptype';

export const myPhotos: PhotoSource = {
  async capture(from) {
    const photo = await openMyCamera(from); // 'camera' or 'library'
    return photo ? { uri: photo.uri, base64: photo.base64, mimeType: 'image/jpeg' } : null;
  },
};
```

Return `null` when someone backs out.
