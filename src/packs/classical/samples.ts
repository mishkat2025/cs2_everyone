// Ordinary English texts for the Vigenère attack to work on. They were
// written for this page, so that the default ciphertext is long enough for
// the letter counting to succeed.

export const SAMPLE_CIPHER_HISTORY =
  'The Vigenere cipher was called the unbreakable cipher for three hundred years. It hides the letter counts of the language by using several shifted alphabets in turn. But the key repeats, and that is its weakness. When the same word of the message meets the same part of the key, the same ciphertext appears again. The distance between the two copies is a multiple of the key length. Once the length is known, each column is only a Caesar cipher, and counting letters breaks it.';

export const SAMPLE_FERRY =
  'Every morning the ferry leaves the harbour at seven and crosses the bay in under an hour. The captain keeps a small notebook in which she writes the weather, the tide and the number of passengers. On calm days the water is flat and green, and the gulls follow the boat all the way to the island. On rough days the deck is wet and nobody stands outside. The notebook is nearly full, and she has promised to start another one in the spring.';

export const SAMPLE_SHORT = 'Meet me by the old bridge at noon and bring the map, the lamp and the long rope with you.';
