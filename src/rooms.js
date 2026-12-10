// Exhibition content. One stop = one room = one medium, read through something you do.
// Each reading note is unlocked by the room's interaction (hint = what to do).
// Facts: Bill Osgerby, "The Ton-Ups", Museum of Youth Culture (Subcultures Network), unless stated.

export const MOYC = 'https://www.museumofyouthculture.com/wp-content/uploads';
export const SOURCE = 'https://www.museumofyouthculture.com/the-ton-ups/';

export const rooms = [
  {
    id: 'cafe',
    title: 'The Café',
    medium: 'Place',
    question: 'What is a café for, when you are seventeen and own a motorbike?',
    reading: [
      { hint: 'Turn the clock to 8 pm', title: 'A room of their own', text: 'Transport cafés on the new arterial roads were cheap, warm and open late. Away from home and from the pub, young riders made them their territory.' },
      { hint: 'Turn the clock to 10 pm', title: 'A thousand bikes', text: 'Open twenty-four hours a day, the Ace could see up to a thousand bikes come and go on a busy evening. The crowd, not the building, made the place.' },
      { hint: 'Turn the clock past midnight', title: 'The starting line', text: 'Record-racing: put a record on the jukebox, leap onto your bike and finish a set course before the song ends. A favourite route from the Ace covered 3½ miles.' },
      { hint: 'Turn the clock to dawn', title: 'One café among many', text: 'The Ace was one stop in a network: the Busy Bee on the Watford bypass, the Salt Box near Biggin Hill, the tea stall at Chelsea Bridge. You ride to all of them.' },
    ],
  },
  {
    id: 'jukebox',
    title: 'The Jukebox',
    medium: 'Recorded music',
    question: 'How does a two-minute single become a stopwatch?',
    tracks: [
      { song: 'Rock Around the Clock', artist: 'Bill Haley & His Comets', year: 1955, secs: 128, yt: 'hzYBEJgKjv0', label: '#c8201e', note: 'The beat that started it. A dance record many adults heard as a threat.' },
      { song: 'Be-Bop-A-Lula', artist: 'Gene Vincent', year: 1956, secs: 155, yt: 'KDCSG97anKU', label: '#1e4b8f', note: 'Vincent later performed in head-to-toe black leather: a singer dressed like the riders who played him.' },
      { song: 'Jailhouse Rock', artist: 'Elvis Presley', year: 1957, secs: 146, yt: 'PpsUOOfb-vE', label: '#d9a23a', note: 'The quiff on screen, copied in every café.' },
      { song: 'Summertime Blues', artist: 'Eddie Cochran', year: 1958, secs: 119, yt: '1C38Zevwyx4', label: '#e9e2cf', note: 'A teenager stuck between his boss, his parents and the law, in under two minutes.' },
    ],
    reading: [
      { hint: 'Play a record', title: 'Imported sound', text: 'American rock ’n’ roll reached Britain on records, on the radio and on café jukeboxes. To many adults it was noise. To the riders it was theirs.' },
      { hint: 'Time a record race', title: 'A single is a stopwatch', text: 'Record-racing: a set course, about 3½ miles from the Ace, finished before the last chord. The shorter the song, the faster you had to ride.' },
      { hint: 'Play two different records', title: 'Shared with the Teds', text: 'Like the Teddy Boys before them, the rockers stayed loyal to 1950s American rock ’n’ roll: Elvis Presley, Eddie Cochran, Gene Vincent.' },
    ],
  },
  {
    id: 'jacket',
    title: 'The Jacket',
    medium: 'Clothing',
    question: 'How does a jacket made in a factory become a biography?',
    reading: [
      { hint: 'Find a club badge', title: 'Who you ride with', text: 'A club badge says which group you belong to. Worn on the back, it is read by everyone riding behind you.' },
      { hint: 'Find a place or a run', title: 'Where you have been', text: 'Seaside towns, rallies, race meetings: the back keeps a list of journeys, added one by one like stamps in a passport.' },
      { hint: 'Find a painted slogan', title: 'Words on leather', text: 'A shop such as Lewis Leathers, on Great Portland Street, sold the jacket plain. Paint turned it into a sign: a name, a joke, a warning, a reply.' },
      { hint: 'Find a clue to the date', title: 'A life story', text: 'A minister, a film, a model of motorcycle: the marks date a jacket like rings in a tree. Made in a factory, it becomes its owner’s biography.' },
    ],
  },
  {
    id: 'photo',
    title: 'The Photograph',
    medium: 'Documentary photography',
    question: 'Who holds the camera, and what does it change?',
    reading: [
      { hint: 'Develop the print', title: 'The pose', text: 'Riders stand with their machines like owners beside a trophy. The motorcycle is part of the portrait, not the background.' },
      { hint: 'Pick a frame on the contact sheet', title: 'The uniform', text: 'Jeans, black leather, greased-back hair. Each rider looks a little different, yet the silhouette is shared: you can see who belongs.' },
      { hint: 'Look closer with the loupe', title: 'Seen from inside', text: 'These prints come from the 59 Club’s own archive. Keep them in mind at Clacton, stop 7: there, the press frames the same young people.' },
    ],
  },
  {
    id: 'machine',
    title: 'The Machine',
    medium: 'Customised object',
    question: 'Why take a motorbike apart and build another one?',
    reading: [
      { hint: 'Fit the engine in the frame', title: 'Two makers, one machine', text: 'A Triumph twin engine in a Norton Featherbed frame: power from one maker, handling from the other. So common it became a bike in its own right, the Triton.' },
      { hint: 'Fit the café-racer parts', title: 'The café racer', text: 'Extras stripped off, clip-on bars, a long racing tank and seat, swept-back pipes: a road bike made to look and ride like a racer.' },
      { hint: 'Kick it into life', title: 'Doing the ton', text: '100 mph, “the ton”, gave the Ton-Up Boys their name. For a while the BSA Gold Star, “the Goldie”, was the ride of choice; some bought new machines on hire purchase.' },
    ],
  },
  {
    id: 'memory',
    title: 'The Memory',
    medium: 'Oral history',
    question: 'What does memory keep, and what does it lose?',
    quote: 'leaving the club on a Saturday to race to Chelsea bridge',
    who: 'Dick Bennett, 59 Club member',
    reading: [
      { hint: 'Play the tape', title: 'In his own words', text: 'Decades later, Dick Bennett remembers the club’s heyday in the 1960s: everyone racing everywhere on big motorcycles, and the freedom and camaraderie of people with the same outlook.' },
      { hint: 'Bring the photograph back', title: 'Places, not dates', text: 'Memory holds on to places and rides: the club, the bridge, a trip to the TT races. Dates and details fade; the feeling stays.' },
      { hint: 'Play the tape to the end', title: 'After the ton-ups', text: 'By the late 1960s the scene changed: longer hair, heavier rock, “chopper” bikes. Clubs inspired by American gangs multiplied, and in 1969 Hells Angels charters reached London.' },
    ],
  },
  {
    id: 'press',
    title: 'The Press',
    medium: 'Newspapers & newsreel',
    question: 'Who tells the story?',
    reading: [
      { hint: 'Set a headline', title: 'Words that judge', text: 'Same facts, other words: “youngsters” or “wild ones”, “scuffles” or “riot”. Whoever names a group decides how it is seen.' },
      { hint: 'Push the headline to panic', title: 'Mods versus rockers', text: 'Press coverage of a fracas at Clacton in March 1964, the Easter weekend, was especially febrile. Papers staged a war between scooter-riding mods and leather-clad rockers.' },
      { hint: 'Run the newsreel', title: 'Folk devils', text: 'The sociologist Stanley Cohen called this a “moral panic” (Folk Devils and Moral Panics, 1972): young people turned into symbols of what society feared.' },
    ],
  },
  {
    id: 'cinema',
    title: 'The Screen',
    medium: 'Cinema & legacy',
    question: 'Myth or reality: what did the screen keep?',
    films: [
      { title: 'The Wild One', year: 1953, yt: 'eDDP5A_n-Ww', who: 'László Benedek · Hollywood', can: '#8e1512', note: 'Marlon Brando leads a motorcycle gang into a small American town.' },
      { title: 'The Leather Boys', year: 1964, yt: '5xcLhy3YVlk', who: 'Sidney J. Furie · Britain', can: '#1e4b8f', note: 'A British drama of work, marriage and friendship, shot partly at the Ace Cafe.' },
    ],
    timeline: [
      [1953, 'The Wild One', 'Hollywood’s biker myth. Refused a British certificate, it reached fans through stills and magazines.'],
      [1959, 'The 59 Club', 'A church youth club opens in Hackney Wick.'],
      [1962, 'Ton-up boys welcome', 'Father Bill Shergold opens the 59 Club to motorcyclists.'],
      [1964, 'Clacton · The Leather Boys', 'The press invents “mods versus rockers”; British cinema films the riders next door.'],
      [1968, 'The ban lifts', 'The Wild One is finally shown in British cinemas.'],
      [1969, 'Last orders', 'The Ace Cafe closes.'],
      [1994, 'The reunion', 'Riders return to the old site for a reunion.'],
      [1997, 'Doors open', 'The Ace reopens in part.'],
      [2001, 'Still riding', 'The Ace reopens fully. The café racer has become a global style.'],
    ],
    reading: [
      { hint: 'Screen The Wild One', title: 'The myth', text: 'Hollywood sold the outlaw biker. Banned in Britain until 1968, The Wild One was known from pictures, and the ban made it more desirable.' },
      { hint: 'Screen The Leather Boys', title: 'The riders next door', text: 'The Leather Boys, from Gillian Freeman’s 1961 novel, uses real places and ordinary problems. Neither film simply shows the Ton-Ups: ask what each wants you to feel.' },
      { hint: 'Run the reel of years', title: 'Still riding', text: 'The Ace closed in 1969. A reunion in 1994 led to a partial reopening in 1997 and a full one in 2001. The rebel biker is still one of Britain’s favourite anti-heroes.' },
    ],
  },
];

export const sources = [
  'Bill Osgerby, “The Ton-Ups”, Museum of Youth Culture, curated by the Subcultures Network.',
  'Photographs: 59 Club Archive and Dick Bennett collection, Museum of Youth Culture.',
  'Stanley Cohen, Folk Devils and Moral Panics (1972).',
  'Newsreel: “Ton-Up Boys Service”, British Movietone, 1962 (AP Archive).',
  'Films: The Wild One (László Benedek, 1953); The Leather Boys (Sidney J. Furie, 1964).',
];
