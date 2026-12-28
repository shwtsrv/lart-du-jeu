(() => {
  'use strict';
  const waves = [
    {
      name: 'Le Gardien Cinétique', tribute: 'FURI', year: 2016, maxHp: 100,
      hint: 'Écartez-vous du faisceau annoncé et traversez les orbes cyan d’un Éclair pour les renvoyer vers le noyau.',
      neon: '#38BDF8', accent: '#F43F5E', floor: '#14274a',
      volley: 1.15, orbCount: 12, orbSpeed: 240, parryDamage: 14, gold: false, drones: 0,
      beam: 4.25, beamDelay: 3.05, beamSpeed: 1.2, beamRays: 1
    },
    {
      name: 'La Ruche Cellulaire', tribute: 'DEAD CELLS', year: 2018, maxHp: 100,
      hint: 'Esquivez le double faisceau et tranchez les drones pour recharger aussitôt l’Éclair.',
      neon: '#34D399', accent: '#F59E0B', floor: '#12313e',
      volley: .95, orbCount: 10, orbSpeed: 265, parryDamage: 14, gold: false, drones: 6,
      beam: 3.8, beamDelay: 2.15, beamSpeed: 1.42, beamRays: 2
    },
    {
      name: 'Le Monolithe Clair-Obscur', tribute: 'CLAIR OBSCUR', year: 2025, maxHp: 100,
      hint: 'Esquivez les faisceaux d’ombre et renvoyez les orbes d’or pur pour briser le Monolithe !',
      neon: '#FACC15', accent: '#A855F7', floor: '#292044',
      volley: .82, orbCount: 9, orbSpeed: 285, parryDamage: 18, gold: true, drones: 4,
      beam: 3.5, beamDelay: 1.48, beamSpeed: 1.65, beamRays: 2
    }
  ];
  const ranks = [
    { maxHits: 1, title: 'Légende de la French Touch !', en: 'Legend of the French Touch!' },
    { maxHits: 4, title: 'Maître de l’Arène Néon', en: 'Neon Arena Master' },
    { maxHits: Infinity, title: 'Apprenti du Sabre Clair-Obscur', en: 'Clair-Obscur Blade Apprentice' }
  ];
  const rankFor = hits => ranks.find(rank => hits <= rank.maxHits);
  window.EclipseNeon = window.FrenchTouchQuiz = { waves, ranks, rankFor };
})();
