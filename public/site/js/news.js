// What the website tells visitors about the game: the news, the pictures in the Media gallery and
// the lands shown on the World page. Pictures live in media/shots/ (name.jpg, and name-s.jpg for cards).
// Newest news first. Never put anything here that the Rulebook keeps private (evolutions, secret
// classes, the Dark Side): this page is public.

export const shot = (name, small = false) => `media/shots/${name}${small ? '-s' : ''}.jpg`;

export const NEWS = [
  {
    id: 'colosseums', date: '2026-12-01', tag: 'World', pic: 'colosseum',
    title: 'A Colosseum rises in every Monster City',
    lede: 'Champions of the monster races now have arenas of their own, with stands, banners and torch-lit gates.',
    body: [
      'Central City has had its great Colosseum for a while, with duels and the Weekly Championship every Saturday. Now each Monster City has one too, built in its own stone and colours.',
      'The champions of the monster races meet there in bouts of their own, while the stands fill with watchers.',
    ],
  },
  {
    id: 'tower-open-floors', date: '2026-12-01', tag: 'Update', pic: 'dawn-mist',
    title: 'The Tower of Ascent opens up',
    lede: 'The Tower\'s floors are becoming wide open lands to explore, starting with Floor 1.',
    body: [
      'The mazes are going. Each floor of the Tower of Ascent becomes a land of its own, with a walled town to rest in, wild regions to cross and a way up to find.',
      'A green gate takes you up and a red one takes you down. Leave the Tower and you come back to the last floor you reached.',
    ],
  },
  {
    id: 'grand-cities', date: '2026-11-30', tag: 'World', pic: 'garden-plaza',
    title: 'Grand cities built on two levels',
    lede: 'The great cities now climb from the market streets up to the noble quarter and the castle gardens.',
    body: [
      'Walk up the ramps from the busy lower city to the garden plazas, manors and royal gardens above. Every house has a door that opens, and every wall is solid.',
      'Homes can be bought or rented at the Real Estate Office, and the guild halls and shops sit along the main roads.',
    ],
  },
  {
    id: 'emperors-castle', date: '2026-11-30', tag: 'World', pic: 'emperors-castle',
    title: 'Inside the Emperor\'s castle',
    lede: 'The castle at the heart of the realm now has grand halls, a crown room and a training ground.',
    body: [
      'Guards open the great doors to the entrance hall. From there, long halls lead to the inner court, the royal training ground and the crown room.',
      'Knights train in the castle yard, and the castle\'s map shows the way through every floor.',
    ],
  },
  {
    id: 'harbours', date: '2026-11-29', tag: 'World', pic: 'harbour',
    title: 'Set sail from the working harbours',
    lede: 'Boats, piers and shipwrights: the coasts are open, and the islands are waiting to be found.',
    body: [
      'Every land has a harbour. Buy, hire or build one of four boats at the Shipwright, from a little Rowboat to a Great Galleon, and head out to sea.',
      'Much of the sea is uncharted. Islands you find are marked on your map for good, and some can even be named.',
    ],
  },
  {
    id: 'codex-opens', date: '2026-11-29', tag: 'Website', pic: 'capital-from-above',
    title: 'The Codex opens its doors',
    lede: 'Search every weapon, skill, race and place in the game, and keep up with your friends from your phone.',
    body: [
      'The Codex reads straight from the game\'s own rules, so what you find here is always what you find in the realm.',
      'Sign in with your game account to see your achievements, chat with friends, sell from your bag, take orders and write to the Support Team.',
    ],
  },
];

// the Media gallery: [picture, caption]
export const GALLERY = [
  ['emperors-castle', 'The Emperor\'s castle, seen from the plaza'],
  ['capital-from-above', 'Central City from above'],
  ['garden-plaza', 'A garden plaza in the upper city'],
  ['city-from-above', 'A grand city\'s ring of streets'],
  ['harbour', 'A working harbour'],
  ['colosseum', 'The Colosseum of Emberfall'],
  ['colosseum-inside', 'Inside the arena'],
  ['emberfall-citadel', 'Emberfall Citadel'],
  ['mirehaven-citadel', 'Mirehaven Citadel'],
  ['sunset', 'Sunset over the forest walls'],
  ['dawn-mist', 'Dawn mist across the wilds'],
  ['night-stars', 'A clear night over the realm'],
];

// the lands on the World page and the front page
export const LANDS = [
  { name: 'Central City', pic: 'capital-from-above', text: 'The great walled capital at the heart of the realm, owned by no one. Every traveller starts here, among the bot shops, the Main Guild Building and the Emperor\'s castle.' },
  { name: 'The Monster Cities', pic: 'emberfall-citadel', text: 'Each monster race rules a city of its own, with a citadel, a Colosseum and villages around it.' },
  { name: 'The Tower of Ascent', pic: 'dawn-mist', text: 'Floor after floor of open land, each harder than the last. Climb as far as you dare.' },
  { name: 'Coasts and isles', pic: 'harbour', text: 'Harbours, shipwrights and a sea scattered with islands waiting to be found.' },
];
