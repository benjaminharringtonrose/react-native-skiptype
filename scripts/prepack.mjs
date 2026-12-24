// Copies the files npm should show or ship into the package before it is packed.
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const file of ['README.md', 'LICENSE']) {
  copyFileSync(`${root}/${file}`, `${root}/packages/react-native-skiptype/${file}`);
}
