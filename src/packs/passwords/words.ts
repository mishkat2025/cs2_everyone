// The word lists the password strength page checks against. No React here.
//
// A real checker uses lists of millions of leaked passwords and words in many
// languages. These short lists are enough to show the idea.

/**
 * Passwords that top the published lists of leaked passwords, most common
 * first. A word's place in the list is roughly how many guesses an attacker
 * needs to reach it.
 */
export const COMMON_PASSWORDS = [
  '123456',
  'password',
  '123456789',
  '12345678',
  '12345',
  'qwerty',
  '1234567',
  '111111',
  '123123',
  'abc123',
  '1234567890',
  'password1',
  'iloveyou',
  '000000',
  'qwerty123',
  'dragon',
  'sunshine',
  'princess',
  'letmein',
  'monkey',
  'football',
  '654321',
  'superman',
  '1qaz2wsx',
  'baseball',
  'welcome',
  'shadow',
  'master',
  'admin',
  'trustno1',
  'michael',
  'charlie',
  'jennifer',
  'hunter',
  'freedom',
  'whatever',
  'starwars',
  'pokemon',
  'computer',
  'secret',
  'login',
  'qwertyuiop',
  'asdfghjkl',
  'zaq12wsx',
  'passw0rd',
  'hello',
  'cheese',
  'ninja',
  'mustang',
  'liverpool',
];

/** How many words the attacker's list of ordinary words is assumed to hold. */
export const WORD_LIST_SIZE = 10_000;

/** Ordinary English words that turn up in passwords. */
export const WORDS = [
  // Seasons, months and days.
  'summer', 'winter', 'spring', 'autumn', 'january', 'february', 'march', 'april', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'monday', 'tuesday', 'friday', 'sunday', 'weekend', 'holiday',
  // Colours.
  'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'black', 'white', 'silver', 'golden', 'pink', 'brown',
  // Animals.
  'cat', 'dog', 'kitten', 'puppy', 'horse', 'tiger', 'lion', 'bear', 'eagle', 'falcon', 'wolf', 'fox', 'rabbit',
  'turtle', 'dolphin', 'shark', 'panda', 'monkey', 'donkey', 'spider', 'snake', 'dragon', 'unicorn', 'butterfly',
  'penguin', 'zebra', 'mouse', 'bird', 'fish', 'cow', 'pig', 'chicken', 'duck', 'owl', 'bunny',
  // Food and drink.
  'apple', 'banana', 'cherry', 'lemon', 'mango', 'peach', 'cookie', 'cheese', 'pizza', 'pepper', 'ginger',
  'honey', 'sugar', 'coffee', 'chocolate', 'butter', 'bread', 'candy', 'cake', 'muffin', 'pumpkin', 'potato',
  'tomato', 'cupcake', 'biscuit', 'toast', 'water', 'tea',
  // People and family.
  'love', 'lover', 'baby', 'angel', 'princess', 'prince', 'king', 'queen', 'mother', 'father', 'mum', 'dad',
  'sister', 'brother', 'family', 'friend', 'friends', 'buddy', 'boss', 'master', 'doctor', 'teacher', 'student',
  // Sport and games.
  'football', 'soccer', 'baseball', 'hockey', 'tennis', 'golf', 'rugby', 'cricket', 'chess', 'game', 'games',
  'player', 'winner', 'champion', 'team', 'goal', 'ball',
  // Places and nature.
  'london', 'paris', 'berlin', 'tokyo', 'sydney', 'home', 'house', 'garden', 'flower', 'forest', 'river',
  'ocean', 'beach', 'island', 'mountain', 'sky', 'star', 'stars', 'moon', 'sun', 'sunshine', 'rain', 'snow',
  'storm', 'thunder', 'fire', 'earth', 'world', 'planet', 'space', 'rose', 'lily', 'daisy', 'tree',
  // Everyday words.
  'password', 'secret', 'welcome', 'hello', 'letmein', 'admin', 'login', 'user', 'guest', 'test', 'access',
  'computer', 'internet', 'phone', 'music', 'guitar', 'piano', 'magic', 'happy', 'lucky', 'crazy', 'cool',
  'super', 'power', 'money', 'school', 'college', 'office', 'work', 'shadow', 'freedom', 'peace', 'hope',
  'faith', 'dream', 'heart', 'life', 'light', 'dark', 'night', 'morning', 'thunder', 'killer', 'hunter',
  'ranger', 'pirate', 'ninja', 'robot', 'rocket', 'monster', 'zombie', 'wizard', 'knight', 'hero', 'legend',
  'diamond', 'crystal', 'pearl', 'treasure', 'trouble', 'jordan', 'michael', 'charlie', 'thomas', 'jessica',
  'daniel', 'matthew', 'andrew', 'joshua', 'ashley', 'amanda', 'hannah', 'sophie', 'oliver', 'emma',
  // The words of the famous passphrase example, and a few more for passphrases.
  'correct', 'battery', 'staple', 'purple', 'elephant', 'window', 'bottle', 'carpet', 'pencil', 'ladder',
  'kettle', 'button', 'basket', 'candle', 'mirror', 'wallet', 'blanket', 'bicycle', 'umbrella', 'violin',
];
