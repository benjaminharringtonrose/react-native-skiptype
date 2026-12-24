import { SkiptypeProvider } from 'react-native-skiptype';
import { expoVoice } from 'react-native-skiptype/expo';
import { engine } from './engine';
import { ProfileScreen } from './profile-screen';

const voice = expoVoice();

export default function App() {
  return (
    <SkiptypeProvider engine={engine} voice={voice} locale="en-GB" theme={{ accent: '#0B6B4F' }}>
      <ProfileScreen onSave={async (profile) => console.log('Saved', profile)} />
    </SkiptypeProvider>
  );
}
