import type { SkiptypeStrings } from 'react-native-skiptype';

// Typed as the whole set, so TypeScript points out anything left in English.
export const french: SkiptypeStrings = {
  prompt: 'Touchez pour parler',
  starting: 'Un instant…',
  listening: 'Je vous écoute…',
  thinking: 'Remplissage…',
  found: (count) => (count > 1 ? `${count} trouvés` : `${count} trouvé`),
  nothingFound: 'Rien ne correspond à ce formulaire. Réessayez.',
  applied: (count) => (count > 1 ? `${count} champs remplis` : `${count} champ rempli`),
  skipped: (labels) => `Non rempli : ${labels}`,
  speak: 'Remplir à la voix',
  stop: 'Arrêter l’écoute',
  undo: 'Annuler le remplissage',
  retry: 'Réessayer',
  cancel: 'Annuler',
  discard: 'Ignorer',
  title: (count) => (count > 1 ? `Vérifiez ${count} réponses` : 'Vérifiez la réponse'),
  apply: (count) => (count > 1 ? `Remplir ${count} champs` : 'Remplir le champ'),
  addMore: 'Compléter ou corriger',
  edit: (label) => `Modifier ${label}`,
  done: 'Terminé',
  yes: 'Oui',
  no: 'Non',
  missing: (labels) => `Il manque : ${labels}`,
  flags: {
    unsure: 'Incertain',
    ungrounded: 'Vous ne l’avez pas dit',
    invalid: 'Non autorisé',
    overwrites: 'Remplace votre réponse',
  },
  error: ({ code }) =>
    code === 'permission-denied'
      ? 'Autorisez le micro dans Réglages, puis réessayez.'
      : 'Une erreur s’est produite. Réessayez.',
};
